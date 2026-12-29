# Static build screen check

29 December 2026 · 38 screen states across 31 tools · [Public comparison inventory](public-screen-inventory.md) · [Screen map](screen-map.md)

Chrome loaded the production build from a project subdirectory on a loopback server. The images show the first viewport at the listed CSS widths. The 390 px profile uses mobile layout and touch emulation. Each profile opens the page at its target width, so a phone link to a Nodes tab displays the selected collection. The check flags empty pages, uncaught JavaScript exceptions and horizontal document overflow. It uses an empty browser profile without pairing or provider accounts. Empty, permission and setup states are expected. The captures do not verify all interactions, paid services, account-only screens or visual equivalence.

## Search the screenshots

Open [guide.html](screens/guide.html) from a local checkout. Search by tool name or route and use the arrow keys to switch screens. For instance, **Workflows** lists the library and four tabs. **Starters** and `#nodes?tab=templates` both find the same tab. **Copy route** gives you the fragment to append to a studio URL. The guide reads its images from this folder and works offline.

The Pages workflow also includes the guide under `screen-guide/`, with a button to open each route. To prepare a site manually, build the production app first and then run `node docs/build-screen-guide.mjs --site` from the repository root. After changing the screenshot table or tool names, run `node docs/build-screen-guide.mjs` to refresh the routes and titles from the [tool registry](../src/tools/index.js).

## Workflow checks and limits

121 checks passed across 81 browser cases, 20 runner tests, 17 module tests and three notebook checks. The original five [setup tests](../tests/model-setup.spec.js) checked local app pairing, compatible model selection, fallback, consent and mobile navigation with simulated runner responses. Six [Motion audio tests](../tests/motion-audio.spec.js) checked decoded AAC and Opus tracks, waveform and playback controls, project persistence, microphone cleanup and the silent export option. Seven [Motion Studio tests](../tests/motion-studio.spec.js) checked real video tracks, PNG and JSON exports, mobile controls, cancellation and editor handoffs. Five [navigation cases](../tests/node-navigation.spec.js) checked both editors, history, project search, example sources and Agent templates. Seven [hosted workflow cases](../tests/hosted-nodes.spec.js) used simulated runner responses to check payment review, caching, app reuse and recovery. Live camera and screen inputs used synthetic media. One full-size local render is recorded below. [See evidence and remaining differences](browser-review.md).

### Hardware recommendation

The production build connected to the shared image runner at `127.0.0.1:8789` in Chrome. One status check on an Apple Silicon Mac with 24 GB of unified memory returned SDXL Base, a 1024 px target and batch size 1. The test confirmed that the pairing token stayed out of local storage and session storage. It made no install or generation request. The [current connected setup](runs/setup/setup-390.png) shows the new Z-Image Turbo recommendation on the same Mac. The [web-only phone setup](screens/preview/image-setup-auto-390.jpg) shows an unpaired browser. The [earlier hardware example](screens/model-picker.png) used a sample status response with illustrative free disk space.

### Full-size local image

On 29 December, the production launcher opened a fresh browser session on an Apple Silicon Mac with 24 GB of unified memory. From Home, **Use the best model for my computer** selected Z-Image Turbo. One text-only request at **Full · 768 px**, seed 735104, produced a [native PNG](runs/image/output.png) in 58.966 seconds. The [Image history](runs/image/screen.png) and the download from Files after a reload matched the original response byte for byte. The teapot is white despite the cobalt prompt. The [receipt](runs/image/receipt.json) records dimensions, timing, sampled color count and SHA-256.

Run `node tests/local-image.mjs` to verify the saved result offline. To replace it with one new run, build the studio and start the local ComfyUI service with the Z-Image Turbo files installed. Run `node tests/local-image.mjs --capture`. The test blocks external requests and additional submissions. Reference redraw and 1024 px output need separate model tests.

## Repeat the screen check

Build the production files in `dist` as described in the [README](../README.md). The [screen checker](check-screens.mjs) reads the table below, serves the build beneath a local project path and saves new captures in a temporary directory. It leaves the reviewed images unchanged. Use Node.js 22, Chrome and playwright-core. If playwright-core is missing, install it in a separate tools directory and set NODE_PATH to that directory’s node_modules. Run either command from this repository’s root.

```sh
node docs/check-screens.mjs
node docs/check-screens.mjs '#realtime'
```

## Desktop and phone captures

| Route | Desktop | Mobile | Check |
|---|---|---|---|
| `#` | [1440](screens/preview/landing-1440.jpg) | [390](screens/preview/landing-390.jpg) | Rendered |
| `#home` | [1440](screens/preview/home-1440.jpg) | [390](screens/preview/home-390.jpg) | Rendered |
| `#image` | [1440](screens/preview/image-1440.jpg) | [390](screens/preview/image-390.jpg) | Rendered |
| `#image?setup=auto` | [1440](screens/preview/image-setup-auto-1440.jpg) | [390](screens/preview/image-setup-auto-390.jpg) | Rendered |
| `#image?setup=manual` | [1440](screens/preview/image-setup-manual-1440.jpg) | [390](screens/preview/image-setup-manual-390.jpg) | Rendered |
| `#video` | [1440](screens/preview/video-1440.jpg) | [390](screens/preview/video-390.jpg) | Rendered |
| `#enhancer` | [1440](screens/preview/enhancer-1440.jpg) | [390](screens/preview/enhancer-390.jpg) | Rendered |
| `#ads` | [1440](screens/preview/ads-1440.jpg) | [390](screens/preview/ads-390.jpg) | Rendered |
| `#edit` | [1440](screens/preview/edit-1440.jpg) | [390](screens/preview/edit-390.jpg) | Rendered |
| `#motion` | [1440](screens/preview/motion-1440.jpg) | [390](screens/preview/motion-390.jpg) | Rendered |
| `#motion-studio` | [1440](screens/preview/motion-studio-1440.jpg) | [390](screens/preview/motion-studio-390.jpg) | Rendered |
| `#realtime` | [1440](screens/preview/realtime-1440.jpg) | [390](screens/preview/realtime-390.jpg) | Rendered |
| `#nodes` | [1440](screens/preview/nodes-1440.jpg) | [390](screens/preview/nodes-390.jpg) | Rendered |
| `#nodes?tab=apps` | [1440](screens/preview/nodes-tab-apps-1440.jpg) | [390](screens/preview/nodes-tab-apps-390.jpg) | Rendered |
| `#nodes?tab=examples` | [1440](screens/preview/nodes-tab-examples-1440.jpg) | [390](screens/preview/nodes-tab-examples-390.jpg) | Rendered |
| `#nodes?tab=templates` | [1440](screens/preview/nodes-tab-templates-1440.jpg) | [390](screens/preview/nodes-tab-templates-390.jpg) | Rendered |
| `#nodes?tab=filters` | [1440](screens/preview/nodes-tab-filters-1440.jpg) | [390](screens/preview/nodes-tab-filters-390.jpg) | Rendered |
| `#files` | [1440](screens/preview/files-1440.jpg) | [390](screens/preview/files-390.jpg) | Rendered |
| `#retouch` | [1440](screens/preview/retouch-1440.jpg) | [390](screens/preview/retouch-390.jpg) | Rendered |
| `#moodboards` | [1440](screens/preview/moodboards-1440.jpg) | [390](screens/preview/moodboards-390.jpg) | Rendered |
| `#ad-studio` | [1440](screens/preview/ad-studio-1440.jpg) | [390](screens/preview/ad-studio-390.jpg) | Rendered |
| `#apps` | [1440](screens/preview/apps-1440.jpg) | [390](screens/preview/apps-390.jpg) | Rendered |
| `#graph` | [1440](screens/preview/graph-1440.jpg) | [390](screens/preview/graph-390.jpg) | Rendered |
| `#3d` | [1440](screens/preview/3d-1440.jpg) | [390](screens/preview/3d-390.jpg) | Rendered |
| `#vectorize` | [1440](screens/preview/vectorize-1440.jpg) | [390](screens/preview/vectorize-390.jpg) | Rendered |
| `#audio` | [1440](screens/preview/audio-1440.jpg) | [390](screens/preview/audio-390.jpg) | Rendered |
| `#video-editor` | [1440](screens/preview/video-editor-1440.jpg) | [390](screens/preview/video-editor-390.jpg) | Rendered |
| `#video-enhancer` | [1440](screens/preview/video-enhancer-1440.jpg) | [390](screens/preview/video-enhancer-390.jpg) | Rendered |
| `#lipsync` | [1440](screens/preview/lipsync-1440.jpg) | [390](screens/preview/lipsync-390.jpg) | Rendered |
| `#recast` | [1440](screens/preview/recast-1440.jpg) | [390](screens/preview/recast-390.jpg) | Rendered |
| `#film` | [1440](screens/preview/film-1440.jpg) | [390](screens/preview/film-390.jpg) | Rendered |
| `#animate` | [1440](screens/preview/animate-1440.jpg) | [390](screens/preview/animate-390.jpg) | Rendered |
| `#speech` | [1440](screens/preview/speech-1440.jpg) | [390](screens/preview/speech-390.jpg) | Rendered |
| `#mesh` | [1440](screens/preview/mesh-1440.jpg) | [390](screens/preview/mesh-390.jpg) | Rendered |
| `#remove` | [1440](screens/preview/remove-1440.jpg) | [390](screens/preview/remove-390.jpg) | Rendered |
| `#train` | [1440](screens/preview/train-1440.jpg) | [390](screens/preview/train-390.jpg) | Rendered |
| `#style` | [1440](screens/preview/style-1440.jpg) | [390](screens/preview/style-390.jpg) | Rendered |
| `#agent` | [1440](screens/preview/agent-1440.jpg) | [390](screens/preview/agent-390.jpg) | Rendered |
