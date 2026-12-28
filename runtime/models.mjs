import { download } from './adapters/huggingface.mjs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat, link, rm, open } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
export { hardware } from './adapters/hardware.mjs';

export const catalog = [
  {
    id: 'sdxl', name: 'sd_xl_base_1.0.safetensors', repo: 'stabilityai/stable-diffusion-xl-base-1.0',
    revision: '462165984030d82259a11f4367a4eed129e94a7b',
    size: 6938078334, sha: '31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b',
    license: 'CreativeML Open RAIL++-M', minVRAM: 8, minUnified: 24, pixels: 1024
  },
  {
    id: 'sd15', name: 'v1-5-pruned-emaonly.safetensors', repo: 'stable-diffusion-v1-5/stable-diffusion-v1-5',
    revision: '451f4fe16113bff5a5d2269ed5ad43b0592e9a14',
    size: 4265146304, sha: '6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa',
    license: 'CreativeML Open RAIL-M', minVRAM: 4, minUnified: 16, pixels: 512
  }
];

export async function checkpointDir() {
  const homes = process.env.COMFYUI_DIR ? [process.env.COMFYUI_DIR] : [
    join(homedir(), 'ComfyUI'), join(homedir(), 'Documents', 'ComfyUI'), join(process.cwd(), 'ComfyUI'),
    fileURLToPath(new URL('./.local/ComfyUI', import.meta.url))
  ];
  for (const home of homes) {
    const path = join(home, 'models', 'checkpoints');
    if (await stat(path).then(s => s.isDirectory(), () => false)) return path;
  }
  return null;
}

export function recommend(hw, models) {
  const { unified, memoryGB, vramGB, diskGB } = hw;
  const fits = catalog.filter(m => unified ? memoryGB >= m.minUnified : vramGB >= m.minVRAM && memoryGB >= 8);
  const ready = fits.find(m => models.includes(m.name));
  const candidate = ready || fits.find(m => diskGB === null || diskGB >= Math.ceil(m.size / 1e9) + 1);
  if (!candidate) return { recommendation: null, reason: fits.length
    ? 'Insufficient free space for a compatible download plus 1 GB of headroom.'
    : 'No automatic fit. Start GPU-enabled ComfyUI, choose your own checkpoint or use a provider.' };
  const { id, name, size, license, repo } = candidate;
  const device = unified ? memoryGB + ' GB unified memory' : vramGB + ' GB VRAM';
  return {
    recommendation: { id, name, gb: Math.ceil(size / 1e8) / 10, license, url: 'https://huggingface.co/' + repo, installed: !!ready },
    reason: (ready ? 'Already available. ' : '') + device + ' · try ' + candidate.pixels + 'px, batch 1.' +
      (diskGB === null && !ready ? ' Set COMFYUI_DIR to your ComfyUI folder and restart the runner to install.' : '')
  };
}

export { download };

// Publish only verified files. A hard link fails safely if another install won the race.
export async function install(model, directory, report, source = download) {
  const destination = join(directory, model.name);
  const partial = join(directory, '.' + randomUUID() + '.part');
  const hash = createHash('sha256');
  let bytes = 0;
  try {
    if (await stat(destination).then(() => true, () => false)) throw Error('File already exists. Check your ComfyUI folder and refresh ComfyUI.');
    const stream = await source(model);
    const file = await open(partial, "wx", 0o600);
    await pipeline(stream, async function* (chunks) {
      for await (const chunk of chunks) {
        bytes += chunk.length;
        if (bytes > model.size) throw Error('Download larger than expected.');
        hash.update(chunk);
        report(Math.min(99, Math.floor(bytes * 100 / model.size)));
        yield chunk;
      }
    }, file.createWriteStream());
    if (bytes !== model.size || hash.digest('hex') !== model.sha) throw Error('Download failed size or SHA-256 verification.');
    await link(partial, destination);
    report(100);
  } finally { await rm(partial, { force: true }); }
}
