# Replacing a studio tool

[Built-in tools](../src/tools/index.js) register by hash route. Each declares an implementation version and a separate contract major. The [registry](../src/tools/registry.js) checks compatibility before rendering and resolves unknown routes to Home. All modules ship in the Vite build.

## Try a replacement

Add a `tools` property to the existing `shell` call in `src/main.js`. This example replaces only Edit with an asset viewer. Restore the built-in editor by removing the override and rebuilding.

```js
const viewer = {
  contract: 1,
  version: '1.0.0',
  acceptsAsset: true,
  mount({ screen, src, assets, openAsset }) {
    const pick = document.createElement('button')
    pick.textContent = 'Choose a picture'
    pick.onclick = () => assets(source => openAsset('edit', source))
    screen.replaceChildren(pick)
    if (src) {
      const image = new Image()
      image.src = src
      image.alt = 'Selected picture'
      screen.append(image)
    }
  },
}

shell({ $, save, toast, flatten, place, resize, runner: notifyEdit, tools: { edit: viewer } })
```

Replacements inherit the original label, Lucide icon and badge color unless they supply their own. New routes need all three values and a lowercase route ID. They appear in More and Search. Home shortcuts and the compact rail are curated separately.

## Contract 1

- `mount(context)` can be synchronous or async. The shell provides the `screen` element, route `id`, optional asset `src`, per-route `state` for the current tab, fragment query parameters in `params` (a `URLSearchParams` instance) and an abort `signal`. For example, `#nodes?tab=examples` mounts Nodes with `params.get('tab')` set to `examples`. Check the signal after async work and release animation frames, streams and listeners on abort. A remount also aborts the previous instance.
- Use `go(id)` or `openAsset(id, src)` for navigation. `openTool(id, routeData)` transfers transient project data to the next tool. `openVideo(blob)` opens an existing clip in Video Editor. Select an image with `assets(callback)` or `upload(callback)`. Await `filesReady` before taking an initial snapshot of stored images with `listFiles()`. Save to Files with `keep(src, title, kind, recipe)`, or download with `save(blob, filename)`.
- Canvas tools can use `flatten()`, `place(src)` and `resize()`. The shell also exposes the runner, storage handle, toast and shared display helpers. Only register trusted code.
- Use `runner.local({ prompt, image, mask, width, height, quality, strength, seed, signal })` only after a user action. It accepts a text-only job or an image data URL and resolves to a decoded image. A PNG mask must match the reference dimensions. White selects areas to redraw and black preserves them. The call requires an active ComfyUI model and has no fallback to paid providers. For a full 768 × 768 Z-Image Turbo image, pass `width: 768`, `height: 768` and `quality: 'full'`. The default Z-Image Turbo draft limits the longer side to 512 pixels.
- `runner.localSize()` gives the default edge budget. `runner.checkpoint()` identifies the selected model for image cache invalidation. `runner.pair(provider, checkpoint)` opens the setup dialog and selects the requested model when installed. Listen for `enginechange` with the route signal to refresh controls.
- `runner.videoRequest(input, signal)` sends a [local video action](runner-modules.md) using the Wan model ID. Pass `null` for the input to check runner status during installation.
- Use `runner.hostedReady(provider)` to check the paired runner’s reported provider IDs. It cannot verify balances or key validity. After an explicit Run action, `runner.hosted({ provider, prompt, id, index, count, signal })` reviews one paid image request and returns a decoded image after approval. Supply the node ID, the 1-based request number, the uncached request count and the route signal. The runner adapter already saves the original via the shell’s `new-image` event. The [model list](../src/tools/hosted-images.js) and [graph validator](../src/tools/pipeline.js) restrict saved nodes to text prompts and supported provider IDs. Avoid invoking this method from previews or imports.
- Flags are explicit per implementation. `acceptsAsset` routes dropped images to this tool. `tracksFiles` remounts after storage loads or a generation arrives. `live` selects the persistent Realtime canvas. `projectMenu` selects the workflow sidebar.

Run `node --test tests/tool-modules.unit.mjs` for the registry checks, then `npm test` for the browser suite with the default tools.

## Motion Studio

The `motion-studio` tool uses contract 1 and loads [its editor](../src/tools/motion-studio.js) on demand. Override this registry key independently from the quick `motion` tool. The mount context can supply an image via `src` or the quick editor’s `routeData` with image, headline, tagline, color and seconds. Use `keep` for stills and `openVideo(blob)` for a clip. Stop preview frames and rendering on route abort.

The [timeline engine](../src/tools/motion-engine.js) isolates [Tween.js 25.0.0](https://github.com/tweenjs/tween.js) behind `sample(keys, t)`. It samples each interval independently on a 0–1,000 scale. The preview, PNGs and video render the same values even when the playhead jumps backward. An alternative interpolator can replace that function while preserving `parseMotion`, the layer transforms and the `openkrea-motion/1` file schema. The [shared encoder](../src/tools/shot-render.js) takes a draw callback in seconds. Existing camera sequences still use their own drawing code.

The npm dependency is pinned. The [distributed notices](../public/third-party-notices.txt) include its MIT license. Run `node --test tests/tool-modules.unit.mjs` to check interpolation, input bounds and identifiers. Run `npm test` for project import, drag, layer order, rendering, cancellation and editing handoffs.

The [audio lane](../src/tools/motion-audio.js) uses WaveSurfer.js, MediaRecorder and Web Audio. Its [mixer and validator](../src/tools/motion-audio-model.js) allow one embedded PCM recording in the optional `audio` field. Older projects have no audio field. The same 48 kHz mix goes to preview, WAV and the video encoder. An unavailable audio codec stops movie export until the user changes format or explicitly requests a silent file. The [Audio tool](../src/tools/audio.js) passes its edited WAV through `openTool('motion-studio', { audio })`.

## Image model selection

The [model selection helpers](../src/tools/model-choice.js) only select a runner-recommended Z-Image Turbo installation that matches the [runner thresholds](../runtime/models.mjs). Keep the file names and memory estimates synchronized. An active service is required. The [setup dialog](../src/tools/model-guide.js) delegates status checks and explicit model activation to [the runner client](../src/runner.js). Automatic mode cannot choose a hosted adapter. Choosing a provider in the private launcher prompt preselects that provider for its own session via `preferredProvider`. Paid requests still require approval. The manual list uses the runner’s `manualOptions` for restricted downloads. Advanced allows custom checkpoints and manual pairing. Use `runner.localDimensions(aspect)` for image-to-image inputs so the crop matches the model alignment.

When opened by [the launcher](../runtime/launch.mjs), the studio reads and removes the bootstrap value on startup. The client accepts this session only on an HTTP page at `127.0.0.1` and with an exact HTTP runner origin at the same loopback address and a valid port. The token stays in memory for the page session. Startup checks status without generating or installing anything. [Browser tests](../tests/model-setup.spec.js) use a simulated local service and verify the dynamic port, token handling and explicit review steps.

## Video containers

[media-export.js](../src/tools/media-export.js) accepts a canvas, frame callback, duration, optional AudioBuffer, abort signal and progress callback. Browser WebCodecs encodes VP9 with Opus or H.264 with AAC. The pinned [webm-muxer 5.1.4](https://github.com/Vanilagy/webm-muxer) and [mp4-muxer 5.2.2](https://github.com/Vanilagy/mp4-muxer) adapters write the containers under MIT licenses. Both upstream packages are deprecated. Replacements should accept the same encoded chunks, preserve timing, handle cancellation and keep their license notices.

[movie-reader.js](../src/tools/movie-reader.js) uses an isolated video element for decoding and frame seeks. It reads duration even for MediaRecorder files without a duration header. The file remains on the device. Unmuted export requires a browser-readable audio track when sound is present.

Mediabunny remains an independent packet inspector in the Node tests under its [original terms](../tests/tool-notices.txt). It is a development dependency. The [production dependency check](../tests/browser-licenses.mjs) verifies the application dependency licenses and checks for accidental imports of the inspector. The [audio checks](../tests/motion-audio.spec.js) cover actual exports, decoded waveform timing, cancellation and Video Editor trim with sound or mute.

## English writing

The [writer adapter](../src/local/writer/draft.js) limits context for the [local worker](../src/local/writer/worker.js). Its five model files are pinned in [model.js](../src/local/writer/model.js). The launcher and browser share the existing massless download verifier. The worker loads the project’s ONNX Runtime Web assets through Vite and does not require a CDN.

Vite imports the browser entry of the pinned npm package `@huggingface/transformers@4.3.2`. It includes Jinja and tokenizers and shares the installed ONNX Runtime Web version. Package overrides substitute [empty-module](https://github.com/Calvein/empty-module) for the unused Node-only image processor and native inference runtime. The browser app does not need server binaries. [License notices](../public/third-party-notices.txt) cover the packages and their embedded libraries. Verify both distributed browser files and test a corrupt download with `npx playwright test tests/local-writer.spec.js`.
