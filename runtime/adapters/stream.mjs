import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdir, readdir, readFile, stat, statfs, writeFile } from 'node:fs/promises'
import { homedir, totalmem } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkpointDir } from '../models.mjs'

const windows = process.platform === 'win32'
const mac = process.platform === 'darwin'
const bridge = fileURLToPath(new URL('./stream.py', import.meta.url))
const requirements = fileURLToPath(new URL('./stream-requirements.txt', import.meta.url))
const root = join(homedir(), '.openkrea', 'streamdiffusion', 'b623251d-v1')
const venv = join(root, 'env')
const python = join(venv, windows ? 'Scripts/python.exe' : 'bin/python')
const marker = join(root, 'ready.json')
const flags = ['-I', '-B', '-u', '-X', 'utf8']
const diskGB = mac ? 9 : 16
const memoryGB = Math.round(totalmem() / 2 ** 30)

async function installed() {
  try {
    const { folder, files } = JSON.parse(await readFile(marker, 'utf8'))
    if (!files?.['model_index.json'] || !files['unet/diffusion_pytorch_model.safetensors']) return
    await stat(python)
    await stat(join(root, 'src/streamdiffusion/pipeline.py'))
    for (const [name, size] of Object.entries(files))
      if ((await stat(join(folder, name))).size !== size) return
    return folder
  } catch { /* Setup can resume an incomplete install. */ }
}

function frameInput({ prompt, width, height, seed, strength, image }) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000)
    throw Error('Write a prompt of up to 2,000 characters.')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw Error('Choose a seed between 0 and 2147483647.')
  if (![width, height].every(n => Number.isInteger(n) && n >= 256 && n <= 512 && n % 8 === 0))
    throw Error('Choose the 512 pixel preview size.')
  if (image !== undefined && (typeof image !== 'string' || !image.startsWith('data:image/png;base64,') ||
      image.length > 2_000_000 || !Number.isFinite(strength) || strength < 0.05 || strength > 1))
    throw Error('Choose a canvas or live frame and a redraw amount from 5% to 100%.')
  return { prompt: prompt.trim(), width, height, seed, image, strength }
}

export function createStream(env = process.env) {
  let child, job, owner, stage, partial, idle
  const childEnv = {
    HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1',
    HF_HUB_DOWNLOAD_TIMEOUT: '90', TOKENIZERS_PARALLELISM: 'false',
    PYTORCH_ENABLE_MPS_FALLBACK: '1',
  }
  // Never forward studio credentials or provider keys to the installer or the model.
  for (const name of ['PATH', 'Path', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'SystemRoot',
    'TEMP', 'TMP', 'TMPDIR', 'LANG', 'CUDA_VISIBLE_DEVICES', 'LD_LIBRARY_PATH', 'SSL_CERT_FILE'])
    if (env[name]) childEnv[name] = env[name]

  function start(command, args, { offline = false, receive, progress } = {}) {
    const proc = spawn(command, args, {
      windowsHide: true, stdio: 'pipe',
      env: offline ? { ...childEnv, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' } : childEnv,
    })
    const state = child = { proc, receive }
    proc.stdin?.on('error', () => proc.kill())
    proc.once('error', () => { /* close below reports failed launches, including missing Python. */ })
    state.done = new Promise(resolve => proc.once('close', code => {
      if (child === state) child = null
      state.reject?.(Error('Local redraw stopped. Close other model apps and try again.'))
      resolve(code === 0)
    }))
    if (proc.stdout) createInterface({ input: proc.stdout }).on('line', line => {
      if (progress) return progress(line)
      if (!state.receive) return
      let event
      try { event = JSON.parse(line) } catch { return }
      if (event.stage) {
        stage = event.stage
        partial = event.partial
      } else state.receive(event)
    })
    // Drain diagnostics without retaining prompts, paths or signed download URLs.
    proc.stderr?.resume()
    return state
  }

  async function close() {
    clearTimeout(idle)
    job?.abort()
    const current = child
    if (current) {
      current.proc.kill()
      await current.done
    }
  }

  async function install(signal) {
    const shared = await checkpointDir()
    const folder = join(shared ? join(shared, '..', 'diffusers') : root, 'openkrea-lcm-a85df6a8')
    await mkdir(folder, { recursive: true })
    await mkdir(root, { recursive: true })
    const [storage, modelStorage, home, models] = await Promise.all([
      statfs(root), statfs(folder), stat(root), stat(folder),
    ])
    // A failed space check also leaves an empty folder. Only credit weights
    // already present in this revision's download folder on retries.
    let modelSpace = 6e9
    for (const file of await readdir(folder, { recursive: true })) {
      if (/\.(safetensors|incomplete)$/.test(file))
        modelSpace -= (await stat(join(folder, file))).size
    }
    modelSpace = Math.max(0, modelSpace)
    const toolSpace = (diskGB - 6) * 1e9 + (home.dev === models.dev ? modelSpace : 0)
    if (storage.bavail * storage.bsize < toolSpace || modelStorage.bavail * modelStorage.bsize < modelSpace)
      throw Error('Free space for the drawing model and its tools, then try again.')
    stage = 'Looking for Python…'
    const versions = ['3.12', '3.11', '3.10']
    const candidates = env.OPENKREA_PYTHON ? [[env.OPENKREA_PYTHON]] : windows
      ? [...versions.map(v => ['py', '-' + v]), ['python']]
      : [...versions.map(v => ['python' + v]), ['python3']]
    let found
    for (const [exe, ...args] of candidates) {
      signal.throwIfAborted()
      if (await start(exe, [...args, '-I', '-c',
        'import sys,venv;sys.exit(0 if (3,10)<=sys.version_info[:2]<(3,13) else 1)']).done) {
        found = [exe, ...args]
        break
      }
    }
    if (!found) throw Error('Install Python 3.10, 3.11 or 3.12 with venv, then try again.')
    signal.throwIfAborted()
    stage = 'Preparing a separate environment…'
    if (!await start(found[0], [...found.slice(1), '-I', '-m', 'venv', venv]).done)
      throw Error('Python could not create an environment. Check free space and install Python with venv.')
    signal.throwIfAborted()
    stage = 'Downloading StreamDiffusion…'
    const installer = fileURLToPath(new URL('./install-source.py', import.meta.url))
    if (!await start(python, [...flags, installer, 'StreamDiffusion', root]).done)
      throw Error('Could not download or verify StreamDiffusion. Check your connection and retry setup.')
    signal.throwIfAborted()
    stage = 'Installing the drawing tools…'
    const torch = windows && env.OPENKREA_CUDA === '1'
      ? ['--extra-index-url', 'https://download.pytorch.org/whl/cu124', 'torch==2.6.0+cu124']
      : [mac && process.arch === 'x64' ? 'torch==2.2.2' : 'torch==2.6.0']
    const pip = start(python, [...flags, '-m', 'pip', '--isolated', '--disable-pip-version-check', 'install',
      '--no-cache-dir', '--only-binary=:all:', ...torch, '-r', requirements], {
      progress(line) {
        const pkg = /^Collecting ([\w-]+)/.exec(line)
        if (pkg) stage = 'Installing drawing tools · ' + pkg[1]
      },
    })
    if (!await pip.done)
      throw Error('Drawing tools could not install. Check free space, Python and internet access, then retry.')
    signal.throwIfAborted()
    let result
    stage = 'Connecting to the model library…'
    const loader = start(python, [...flags, bridge, 'install', folder], { receive(event) { result = event } })
    if (!await loader.done || !result?.files)
      throw Error(result?.error || 'The model download stopped. Try again to resume.')
    signal.throwIfAborted()
    await writeFile(marker, JSON.stringify({ folder, files: result.files }), { mode: 0o600 })
    return { ready: true }
  }

  async function frame(data, signal) {
    clearTimeout(idle)
    if (!child) {
      const folder = await installed()
      if (!folder) throw Error('Open Local redraw and install the drawing model first.')
      signal.throwIfAborted()
      start(python, [...flags, bridge, 'serve', folder, root], { offline: true })
    }
    stage = 'Preparing your frame…'
    const worker = child
    const result = await new Promise((resolve, reject) => {
      worker.reject = reject
      worker.receive = resolve
      worker.proc.stdin.write(JSON.stringify(data) + '\n')
    })
    worker.reject = worker.receive = null
    signal.throwIfAborted()
    idle = setTimeout(() => void close(), 60_000)
    idle.unref()
    if (!result.image) throw Error(result.error || 'The model did not return an image. Try again.')
    return result
  }

  async function handle(input, signal) {
    if (input.action === 'status') {
      const path = partial
      const size = path && await stat(path).then(file => file.size, () => null)
      const progress = size && partial === path ? stage + ' · ' + Math.floor(size / 1e6) + ' MB' : stage
      return { ready: Boolean(await installed()), stage: progress, memoryGB, diskGB,
        platform: mac ? 'mac' : windows ? 'windows' : 'linux' }
    }
    if (input.action === 'close') {
      if (input.client === owner) await close()
      return { closed: true }
    }
    if (!['install', 'frame'].includes(input.action) || typeof input.client !== 'string' ||
        !input.client || input.client.length > 64) throw Error('Reopen Local redraw and try again.')
    if (job) throw Error('Wait for the current redraw to finish.')
    if (input.action === 'install' && input.approved !== true)
      throw Error('Review the size and confirm the local model install first.')
    signal.throwIfAborted()
    if (child && (input.client !== owner || input.action === 'install')) await close()
    signal.throwIfAborted()
    owner = input.client
    job = new AbortController()
    const abort = () => void close()
    signal.addEventListener('abort', abort, { once: true })
    try {
      return input.action === 'install'
        ? await install(job.signal)
        : await frame(frameInput(input), job.signal)
    } finally {
      signal.removeEventListener('abort', abort)
      partial = stage = job = null
    }
  }
  return { handle, close }
}
