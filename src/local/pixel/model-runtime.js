// Adapted from Chuck Crawley's massless (MIT) via OpenHiggsfield browser-studio.
// Use the app's own WASM runtime and avoid hosting a second copy of local files.
import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

const CACHE_NAME = 'mini-pixel-art-v1';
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
    else if (reply?.status !== 404) throw new Error('Could not get this tool ready. Reopen the local app and try again.');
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


let session;
export async function withModel(model, fn, progress) {
  if (!session) {
    const file = model.files.wasm;
    const bytes = await fetchVerified(file, model.name, progress);
    progress(1, 'Preparing the model…');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = { wasm:new URL(wasm,self.location.href).href, mjs:new URL(mjs,self.location.href).href };
    session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders:['wasm'], graphOptimizationLevel:'all' });
  }
  return fn({ort,session,backend:'wasm'});
}
