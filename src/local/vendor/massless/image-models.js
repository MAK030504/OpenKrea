// OpenKrea bundles both assets with Vite so a launcher with local speech files works offline.
// Keep the release hashes with the @1.30.0 dependency and verify the bytes before importing it.
import lib from 'onnxruntime-web/webgpu?url'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'

export const RUNTIME = {
  name: 'ONNX Runtime Web 1.30.0',
  license: 'MIT',
  lib: { url: lib, sha256: '0730816731ce2cdfb06f273da065d4a1c7091eb9d1756a83b2916c8a89d015e2', size: 117732 },
  wasm: { url: wasm, sha256: '39f9f0894d478800487ed9f7dbe92618498db320cf55c8e3d89adff8dce658da', size: 26781914 },
}

export const CACHE_NAME = 'openkrea-voice-v1'
export const mb = (bytes) => `${bytes >= 1e7 ? Math.round(bytes / 1e6) : (bytes / 1e6).toFixed(1)} MB`
