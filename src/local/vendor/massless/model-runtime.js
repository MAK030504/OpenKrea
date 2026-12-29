// Shared by the image and voice workers. Each worker runs one job at a time.
import { RUNTIME, CACHE_NAME, mb } from './image-models.js';

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(buf) {
  return hex(await crypto.subtle.digest('SHA-256', buf));
}

/** Download (or read from the Cache API) one pinned file and check its SHA-256. */
export async function fetchVerified(file, label, progress) {
  const url = new URL(file.url, self.location.origin).href;
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    /* no Cache API (private mode): download every time */
  }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        progress(0, `Checking ${label}`);
        const buf = await hit.arrayBuffer();
        if (buf.byteLength === file.size && (await sha256(buf)) === file.sha256) return buf;
        await cache.delete(url);
      }
    } catch {
      /* fall through to a fresh download */
    }
  }
  // Reuse launcher files in place. Never cache a second local copy or trust unchecked bytes.
  let local;
  if (file.localPath?.startsWith('/__models/') && /^http:\/\/127\.0\.0\.1:\d+$/.test(self.location.origin)) {
    progress(0, `Checking ${label}`);
    const reply = await fetch(self.location.origin + file.localPath, {
      credentials: 'omit', redirect: 'error', cache: 'no-store'
    }).catch(() => undefined);
    if (reply?.ok && !reply.headers.get('content-type')?.includes('text/html')) local = reply;
  }
  const action = local ? 'Reading' : 'Downloading';
  progress(0, `${action} ${label}`);
  let res;
  try {
    res = local ?? await fetch(url, { credentials: 'omit' });
  } catch {
    throw new Error('Could not get this tool ready. Check your connection and try again.');
  }
  if (!res.ok || !res.body) throw new Error('Could not get this tool ready. Try again in a moment.');
  const buf = new Uint8Array(file.size);
  const reader = res.body.getReader();
  let got = 0;
  let last = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new Error('Could not get this tool ready. Check your connection and try again.');
    });
    if (done) break;
    if (got + value.length > file.size) {
      await reader.cancel();
      throw new Error('Could not verify the download. Try again.');
    }
    buf.set(value, got);
    got += value.length;
    if (got - last > 1 << 20 || got === file.size) {
      last = got;
      progress(got / file.size, `${action} ${label}`);
    }
  }
  if (got !== file.size || (await sha256(buf.buffer)) !== file.sha256) {
    throw new Error('Could not verify the download. Try again.');
  }
  if (cache && !local) {
    try {
      await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } }));
    } catch {
      /* storage full: it still runs now, it just downloads again next time */
    }
  }
  return buf.buffer;
}

let ortPromise = null;
export function loadRuntime(progress) {
  ortPromise ||= (async () => {
    const lib = await fetchVerified(RUNTIME.lib, 'the AI runtime', progress);
    const wasm = await fetchVerified(RUNTIME.wasm, 'the AI runtime', progress);
    const url = URL.createObjectURL(new Blob([lib], { type: 'text/javascript' }));
    let ort;
    try {
      ort = await import(/* @vite-ignore */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
    ort.env.wasm.wasmBinary = wasm; // the checked bytes; the runtime never fetches its own
    ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, which this site does not set
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
    return ort;
  })();
  ortPromise.catch(() => (ortPromise = null));
  return ortPromise;
}

let gpuPromise = null;
const hasWebGPU = () =>
  (gpuPromise ||= (async () => {
    try {
      return !!(self.navigator?.gpu && (await navigator.gpu.requestAdapter()));
    } catch {
      return false;
    }
  })());

const sessions = new Map();
const gpuFailed = new Set();

export async function releaseModels() {
  for (const [k, s] of sessions) {
    sessions.delete(k);
    try {
      await s.session.release();
    } catch {
      /* already gone */
    }
  }
}

/** One model in memory at a time: the big ones need most of what a tab can hold. */
async function session(m, progress) {
  const id = m.name;
  if (sessions.has(id)) return sessions.get(id);
  await releaseModels();
  const ort = await loadRuntime(progress);
  const backends = m.files.webgpu && !gpuFailed.has(id) && (await hasWebGPU()) ? ['webgpu', 'wasm'] : ['wasm'];
  let lastErr;
  for (const backend of backends) {
    try {
      const file = m.files[backend];
      const bytes = await fetchVerified(file, `${m.name} (${mb(file.size)})`, progress);
      progress(1, 'Getting ready…');
      const s = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: [backend], graphOptimizationLevel: 'all' });
      const entry = { session: s, backend, ort };
      sessions.set(id, entry);
      return entry;
    } catch (e) {
      lastErr = e;
      if (backend === 'webgpu') gpuFailed.add(id);
    }
  }
  throw lastErr || new Error('This tool could not start on this device.');
}

/** Run fn(session entry); if WebGPU fails mid-run, retry once on WebAssembly. */
export async function withModel(model, fn, progress) {
  const id = model.name;
  const entry = await session(model, progress);
  try {
    return await fn(entry);
  } catch (e) {
    if (entry.backend !== 'webgpu') throw e;
    gpuFailed.add(id);
    sessions.delete(id);
    try {
      await entry.session.release();
    } catch {
      /* ignore */
    }
    return fn(await session(model, progress));
  }
}
