# OpenKrea execution options

28 December 2026 · [Product plan](reuse-research.md) · [Screen map](screen-map.md) · [GitHub sources](reuse-sources.md)

**Ship the useful browser experience on GitHub Pages.** Keep projects usable without a GPU or account. When a step needs compute, show the supported engines for that step, the files that would leave the machine, and any cost before starting it. The four choices here are browser, local models, Colab and provider keys. A person may mix them within a project.

**OpenKrea.** Pages can handle sketch layers, undo, selection, previews, node editing, settings and viewing local meshes. Send a flattened frame only when a chosen preview engine needs it. Use a local warm process for low-latency streaming and a durable runner for enhancement, LoRA training and video. A notebook is suited to a discrete render. It cannot be assumed to follow a paint stroke. For the starter test, draw, run an image variant, keep both versions, enhance and export. Switch to a local checkpoint with no network access and confirm no uploads.

## What the connection screen needs

| Mode | First screen and action | Success, interruption and recovery |
|---|---|---|
| Browser only | Open an example or a file. Test storage, codecs, WebGPU and memory before showing accelerated tools. | Keep a local editable copy, allow file download. When storage is full, offer export before cleanup. Opening the page never starts paid work. |
| My computer | Pick a loopback runner. Confirm pairing locally. Discover the ComfyUI version, devices, model filenames and nodes. Show missing files and terms before download. | Run a tiny supported example, then show progress, stop and result. Preserve job ID across reload. If the browser blocks local access, serve the same UI from the runner. |
| Google GPU | Open an interactive notebook with an exported job and only its necessary inputs. Show actual accelerator, free VRAM, disk, selected model, license and expected transfer first. | Run in the notebook and import its output. Paid pairing is experimental. On disconnect preserve the project, never start a paid replacement automatically. |
| My API key | Choose fal, Replicate or ImagineArt, enter credentials locally and check account access without generation. Display capabilities of the exact endpoint, estimated cost if known, and data destination. | Retain the vendor request ID. Resume polling after reconnect. Copy output before expiry. Where cancellation is unavailable, say that stopping polling may still incur charges. |

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static files. Use a project-relative base URL, reload-safe navigation and an exportable project bundle. Never put keys, weights, private uploads or a shared inference proxy in the published site. Browser storage uses origins, and sibling project sites on the same host can share one. Namespace databases per product and keep secrets in a paired local process. Validate the allowed origin plus a session-specific capability. A path alone does not isolate tenants. Test denial of local network permission and the local fallback.

[Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published site and 100 GB/month soft bandwidth cap. Use Pages for the open project and client, keep any commercial SaaS deployment elsewhere. Shared accounts, inbound webhooks, unattended jobs, durable collaboration and public publishing require a reachable service. The user can operate that service themselves. When offline, exchange project files and poll outbound jobs on reconnect.

## Local models and memory

[Fuobe self-hosting](https://github.com/workingprototype/Fuobe/blob/main/docs/SELF-HOSTING.md) suggests 24 GB for broad coverage. Its [manifest](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/manifest.json) lists 284 graphs, 252 flagged validated, of which 153 declare no custom nodes. Validation concerns node definitions. It does not prove execution, quality, rights, or memory fit. The manifest references ComfyUI 0.42.0. Recheck every graph against the actual server. The [ComfyUI API](https://docs.comfy.org/development/comfyui-server/comms_routes) provides node discovery, queue submission, progress and history. Keep raw ComfyUI private. Validate graph inputs and permit only reviewed nodes.

| Available device | First trials | Limits and alternate route |
|---|---|---|
| CPU or integrated GPU | [whisper.cpp](https://github.com/ggml-org/whisper.cpp#memory-usage) tiny/base for transcription, conventional editing, preview and file export | Upstream lists roughly 273/388 MB for those inference models. Add app and media memory. No promise of realtime diffusion. |
| Apple Silicon | [ComfyUI on macOS](https://docs.comfy.org/installation/system_requirements), [Kokoro](https://github.com/hexgrad/kokoro), whisper.cpp Metal, [SketchLive MPS](https://github.com/DylanMartinLSC/sketchlive-krea-alternative) | 8 GB unified memory first try audio and browser work. At 16 GB try one small 512px preview. At 24–32 GB test SDXL singly. These are test tiers. Memory is shared with macOS, and CUDA-specific nodes may fail at any size. Intel Macs should start with CPU or remote inference. |
| 4–6 GB CUDA | Tiled Real-ESRGAN, background cutout, interpolation. [TripoSR](https://github.com/VAST-AI-Research/TripoSR) reports about 6 GB at defaults. | Reduce tiles and use batch 1. A nominal 6 GB device may lack sufficient free memory. |
| 8 GB CUDA | SDXL graph with offload, local TTS, short clips assembled from stills | Avoid assuming [Wan 2.1 T2V 1.3B](https://github.com/Wan-Video/Wan2.1) fits. Upstream reports 8.19 GB. |
| 12–16 GB CUDA, including Colab T4 16 GB when assigned | SDXL, Z-Image Turbo, small Wan 2.1. Try the Fuobe Wan 2.2 5B offload graph separately. | T4 requires compatible precision and kernels. Skip BF16-only or newer GPU paths. Check host RAM and free disk for offloading. |
| 24 GB CUDA, including L4 | [Wan 2.2 TI2V 5B](https://github.com/Wan-Video/Wan2.2) with offload, dtype conversion and CPU text encoder. Trial Qwen Image and optimized video graphs. | Treat 14B estimates as graph-specific. Several upstream 14B commands require 80 GB. A nominal 24 GB card does not cover every workflow. |
| A100 40 GB | Try 32 GB graph variants, larger image edits and single video jobs | 40 GB does not clear the 80 GB upstream requirement. Start with reduced frame count and log peak allocation. |
| A100 80 GB or H100 80 GB | Evaluate larger Wan 14B reference runs on allowed inputs, one process at a time | Check exact model, runtime, precision and free memory. An 80 GB label provides no spare capacity for a second model. |
| G4 RTX PRO 6000 96 GB | Test the same large workflows, then resolution or batch increases | Verify Blackwell support in the selected PyTorch and custom kernels first. |

These are capacity estimates and a test order. This study did not benchmark GPUs, Macs, Colab or paid jobs. [Google’s CLI](https://github.com/googlecolab/google-colab-cli), [release notes](https://colab.research.google.com/notebooks/relnotes.ipynb) and [GPU specifications](https://docs.cloud.google.com/docs/compute-area/gpus) identify device families. Availability depends on the account and runtime. Record device, actual free memory, OS, runner and graph commit, weight hash, dtype, offload, dimensions, frames, cold start, warm time, peak system/GPU memory, result quality and failure. Require a repeat run and stop/reconnect test before labeling a combination supported.

## Google plans and the private link

[Colab signup](https://colab.research.google.com/signup) and [Google’s FAQ](https://research.google.com/colaboratory/faq.html) describe variable access. The public signup page’s [pricing script](https://ssl.gstatic.com/colaboratory-static/common/67435152e9df7e728fd4c78fd731e654/signup_binary.js) listed the following compute units (CU) at review time. Recheck the regional checkout and active balance. CU expire after 90 days under the listed Colab offers.

| Plan | Allocation | Scheduling implication |
|---|---|---|
| Free or exhausted balance | Variable free quota, no fixed GPU-hour grant | Interactive notebook only for this design. T4 may be available. A session may end early and generally has a 12-hour ceiling. |
| Pay As You Go | 100 or 500 CU per purchase | No subscription needed. Paid access lasts while eligible units remain. |
| Colab Pro | 100 CU per month | Priority access subject to capacity. No fixed card or hours. |
| Colab Pro+ | 600 CU per month in the reviewed signup page, including Pro's 100 | Up to 24 hours of continuous execution with sufficient balance. |
| Eligible Google AI bundles | Regional monthly grants. [One regional offer](https://one.google.com/intl/en_bg/about/google-ai-plans/) shows 200 and 2,000 CU across tiers. | Check the exact account under Settings → Subscription. Free trials, storage-only subscriptions and some regions are excluded. Do not equate generic AI credits with Colab units. |

Estimate hours as **available CU ÷ the runtime’s displayed CU/hour**. At an illustrative 5 CU/hour, 100 CU buys about 20 aggregate hours across sessions. This is arithmetic, not a quoted GPU rate. No plan guarantees a GPU model or uninterrupted time.

**Do not ship a public tunnel as the Colab default.** [Managed-runtime restrictions](https://research.google.com/colaboratory/faq.html#disallowed-activities) prohibit remote proxies, creating deepfakes and unrelated hosting across plans. Free sessions also restrict use primarily through another web UI, remote control and distributed workers. Paying with a positive balance removes specific free-tier restrictions only. Exclude identity replacement, impersonation and any possible deepfake workflow from the managed notebook. Hardware fit never overrides this filter.

1. **Portable path.** Reuse the OpenHiggsfield notebook design (`OpenHiggsfield/docs/run-on-google-colab.md`) where available in the workspace. Start with the notebook’s SDXL, Real-ESRGAN, Wan 5B, Z-Image Turbo and FLUX schnell choices subject to their own terms. Export parameters and required media only. Let the user run cells, download the result, then reattach by job ID. Delete the runtime when finished.
2. **Paid experiment.** The OpenHiggsfield checkout has an experimental notebook frame and a short-lived pairing code scoped to a local studio tab. It needs real account, origin, expiration, balance-loss and disconnect tests. Google’s [Colab tools](https://github.com/googlecolab/colabtools) and [CLI](https://github.com/googlecolab/google-colab-cli) are candidates for interactive or bounded work. Their existence does not approve a persistent service. Keep notebook-only mode available.
3. **Paste a private URL.** For predictable remote access, point the local runner at a user-controlled authenticated GPU host, for example a [Google Compute Engine GPU VM](https://cloud.google.com/compute/docs/gpus). Use TLS, one-use pairing, narrowly scoped permissions, explicit disconnect and an idle shutdown budget. Keep credentials out of URLs and logs. VM billing is separate from Colab.

## Provider paths

Use the existing **OpenHiggsfield** files under `src/server/providers/` as donors. Check their imports for storage, catalog and key management before moving code. In a sibling checkout, inspect commit `1ab3d09d`. A provider's catalog is optional. Maintain a fully local path for each capability advertised as open and mark hosted-only features explicitly.

| Adapter | Reuse | Verify before release |
|---|---|---|
| [fal](https://fal.ai/docs/documentation/model-apis/inference/client-setup) | `fal.ts` and [fal-js](https://github.com/fal-ai/fal-js) for queue and result handling | Bind key to the local process, forward only permitted calls. Exercise wrong key, invalid input, timeout, cancellation and expired media. |
| [Replicate](https://replicate.com/docs/reference/http) | `replicate.ts` for prediction IDs, file handling, status and retries | Use local outbound calls. Check endpoint version, input mapping, polling, throttling and timely result download. |
| [ImagineArt](https://docs.imagine.art/api/introduction) | `imagineart.ts` and `src/lib/catalog/imagineart.ts` for model selection and job translation | Validate upload permission separately from generation. Check duration, resolution and actual endpoint availability. Use the workspace CLI or MCP for optional automation. |

Avoid silent fallback between engines. A local failure must never upload a private file or spend credits without a new decision. A provider key does not buy rights to redistribute its model.

## Local workflow shortlist

Each link goes to a pinned API graph in Fuobe. The GB column is the manifest's estimate, not a measured requirement. A zero means the manifest lists no VRAM requirement. Confirm CPU support independently. The last column gives the upstream validation flag and number of declared node packages. Review every checkpoint, nested graph, input binding and third-party node separately. These are local candidates only.

| Graph | Role | GB | Validated / node packages |
|---|---|---:|---|
| [bg-remove-birefnet](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/bg-remove-birefnet.json) | bg-remove | 4 | Yes / 0 |
| [bg-remove-rmbg](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/bg-remove-rmbg.json) | bg-remove | 4 | Yes / 1 |
| [image-matte-feynobg](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-matte-feynobg.json) | bg-remove | 4 | No / 1 |
| [image-person-mask-sam3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-person-mask-sam3.json) | bg-remove | 4 | Yes / 0 |
| [relight-scene-read](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/relight-scene-read.json) | bg-remove | 6 | Yes / 0 |
| [bg-remove-rmbg3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/bg-remove-rmbg3.json) | bg-remove | 32 | No / 0 |
| [video-bg-remove-birefnet](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-bg-remove-birefnet.json) | bg-remove-video | 4 | Yes / 0 |
| [video-bg-remove-sam3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-bg-remove-sam3.json) | bg-remove-video | 6 | Yes / 0 |
| [video-matte-vrmbg3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-matte-vrmbg3.json) | bg-remove-video | 6 | No / 2 |
| [video-key-corridorkey](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-key-corridorkey.json) | bg-remove-video | 6 | No / 2 |
| [draw-to-video-wan-move](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/draw-to-video-wan-move.json) | draw-to-video | 24 | Yes / 0 |
| [selftest-image](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/selftest-image.json) | edit | 0 | Yes / 0 |
| [z-image-turbo-i2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/z-image-turbo-i2i.json) | edit | 12 | Yes / 0 |
| [flux3-klein-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux3-klein-edit.json) | edit | 16 | Yes / 0 |
| [flux1-kontext-dev-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-kontext-dev-edit.json) | edit | 16 | Yes / 0 |
| [qwen-image-21-edit-small](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-edit-small.json) | edit | 16 | No / 1 |
| [fibo2-dev-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/fibo2-dev-edit.json) | edit | 16 | Yes / 0 |
| [fibo2-edit-turbo-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/fibo2-edit-turbo-edit.json) | edit | 16 | Yes / 0 |
| [restore-qwen-image-21](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/restore-qwen-image-21.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-edit.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-turbo-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-turbo-edit.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-live-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-live-edit.json) | edit | 20 | Yes / 1 |
| [qwen-image-21-edit-draft](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-edit-draft.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-edit-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-edit-fast.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-edit-details](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-edit-details.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-next-scene](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-next-scene.json) | edit | 20 | Yes / 0 |
| [qwen-image-21-qma](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-qma.json) | edit | 20 | Yes / 0 |
| [outfit-swap-qwen-image-21](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/outfit-swap-qwen-image-21.json) | edit | 20 | Yes / 0 |
| [outfit-swap-qwen-image-21-text](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/outfit-swap-qwen-image-21-text.json) | edit | 20 | Yes / 0 |
| [steam-it-qwen-image-21](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/steam-it-qwen-image-21.json) | edit | 20 | Yes / 1 |
| [krea2-edit-general](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-edit-general.json) | edit | 20 | Yes / 1 |
| [krea2-edit-identity](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-edit-identity.json) | edit | 20 | Yes / 1 |
| [krea2-turbo-i2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-turbo-i2i.json) | edit | 20 | Yes / 0 |
| [head-swap-qwen-image-21](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/head-swap-qwen-image-21.json) | edit | 20 | Yes / 1 |
| [qwen-image-edit-2509](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-edit-2509.json) | edit | 24 | Yes / 0 |
| [qwen-image-edit-2511](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-edit-2511.json) | edit | 24 | Yes / 0 |
| [qwen-image-edit-2511-multi](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-edit-2511-multi.json) | edit | 24 | Yes / 0 |
| [qwen-image-edit-2511-multi-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-edit-2511-multi-fast.json) | edit | 24 | No / 0 |
| [relight-qwen-edit-2509](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/relight-qwen-edit-2509.json) | edit | 24 | Yes / 0 |
| [qwen-image-edit-2509-angles](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-edit-2509-angles.json) | edit | 24 | Yes / 0 |
| [relight-qwen-edit-2509-reference](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/relight-qwen-edit-2509-reference.json) | edit | 24 | Yes / 0 |
| [storyboard-qwen-edit-2509-next-scene](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/storyboard-qwen-edit-2509-next-scene.json) | edit | 24 | Yes / 0 |
| [qwen-image-21-relight](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-relight.json) | edit | 24 | Yes / 1 |
| [product-shot-qwen-edit-2509](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/product-shot-qwen-edit-2509.json) | edit | 24 | Yes / 0 |
| [flux2-dev-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux2-dev-edit.json) | edit | 32 | Yes / 0 |
| [flux2-dev-multiref](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux2-dev-multiref.json) | edit | 32 | Yes / 0 |
| [minimax-h3-image-edit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-image-edit.json) | edit | 32 | Yes / 0 |
| [minimax-h3-image-edit-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-image-edit-fast.json) | edit | 32 | No / 0 |
| [any-angle-shot](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/any-angle-shot.json) | edit | 32 | Yes / 0 |
| [selftest-video](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/selftest-video.json) | i2v | 0 | Yes / 0 |
| [wan22-ti2v-5b-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-ti2v-5b-i2v.json) | i2v | 12 | Yes / 0 |
| [minimax-h3-fast-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-fast-i2v.json) | i2v | 16 | Yes / 0 |
| [minimax-h3-flash-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-flash-i2v.json) | i2v | 16 | Yes / 2 |
| [wan22-i2v-14b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-i2v-14b.json) | i2v | 24 | Yes / 0 |
| [wan22-i2v-14b-lightx2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-i2v-14b-lightx2v.json) | i2v | 24 | Yes / 0 |
| [hunyuan15-i2v-720p](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/hunyuan15-i2v-720p.json) | i2v | 24 | Yes / 0 |
| [ltx25-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx25-i2v.json) | i2v | 24 | Yes / 0 |
| [kandinsky6-i2av](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/kandinsky6-i2av.json) | i2v | 24 | No / 1 |
| [ltx2-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx2-i2v.json) | i2v | 32 | Yes / 0 |
| [minimax-h3-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-i2v.json) | i2v | 32 | Yes / 2 |
| [minimax-h3-i2v-hq](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-i2v-hq.json) | i2v | 32 | Yes / 0 |
| [minimax-h3-orbit](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-orbit.json) | i2v | 32 | Yes / 0 |
| [minimax-h3-flex-i2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-flex-i2v.json) | i2v | 32 | Yes / 0 |
| [ltx23-i2v-lora](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx23-i2v-lora.json) | i2v | 32 | Yes / 0 |
| [image-to-mesh-idol](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-mesh-idol.json) | image-to-3d | 8 | Yes / 0 |
| [image-to-3d-hunyuan3d-21](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-3d-hunyuan3d-21.json) | image-to-3d | 10 | Yes / 0 |
| [image-to-3d-idol](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-3d-idol.json) | image-to-3d | 10 | Yes / 0 |
| [image-to-3d-pixal3d](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-3d-pixal3d.json) | image-to-3d | 16 | Yes / 0 |
| [image-to-3d-trellis2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-3d-trellis2.json) | image-to-3d | 16 | Yes / 0 |
| [image-to-3d-trellis2-multiview](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-3d-trellis2-multiview.json) | image-to-3d | 16 | Yes / 0 |
| [moss-anypaint-inpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/moss-anypaint-inpaint.json) | inpaint | 16 | No / 1 |
| [qwen-image-21-inpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-inpaint.json) | inpaint | 20 | Yes / 1 |
| [qwen-image-21-inpaint-draft](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-inpaint-draft.json) | inpaint | 20 | Yes / 1 |
| [qwen-image-21-inpaint-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-inpaint-fast.json) | inpaint | 20 | Yes / 1 |
| [krea2-inpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-inpaint.json) | inpaint | 20 | Yes / 1 |
| [flux1-fill-inpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-fill-inpaint.json) | inpaint | 24 | Yes / 0 |
| [layers-qwen-image-layered](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/layers-qwen-image-layered.json) | layers | 24 | Yes / 0 |
| [layers-qwen-image-layered-control](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/layers-qwen-image-layered-control.json) | layers | 24 | Yes / 0 |
| [music-ace-step-15](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/music-ace-step-15.json) | music | 8 | Yes / 0 |
| [music-yue2-song](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/music-yue2-song.json) | music | 12 | Yes / 0 |
| [music-yue2-cover](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/music-yue2-cover.json) | music | 12 | Yes / 0 |
| [music-minimax-3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/music-minimax-3.json) | music | 24 | Yes / 0 |
| [moss-anypaint-outpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/moss-anypaint-outpaint.json) | outpaint | 16 | No / 1 |
| [qwen-image-21-outpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-outpaint.json) | outpaint | 20 | Yes / 1 |
| [qwen-image-21-outpaint-draft](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-outpaint-draft.json) | outpaint | 20 | Yes / 1 |
| [qwen-image-21-outpaint-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-outpaint-fast.json) | outpaint | 20 | Yes / 1 |
| [krea2-outpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-outpaint.json) | outpaint | 20 | No / 1 |
| [flux1-fill-outpaint](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-fill-outpaint.json) | outpaint | 24 | Yes / 0 |
| [mesh-refine-hi3d](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/mesh-refine-hi3d.json) | refine-3d | 24 | No / 1 |
| [sfx-stable-audio-3-small](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sfx-stable-audio-3-small.json) | sfx | 6 | Yes / 0 |
| [sfx-stable-audio-open](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sfx-stable-audio-open.json) | sfx | 6 | Yes / 0 |
| [sfx-mmaudio-t2a](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sfx-mmaudio-t2a.json) | sfx | 8 | Yes / 1 |
| [sfx-hunyuan-foley](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sfx-hunyuan-foley.json) | sfx | 12 | Yes / 1 |
| [sfx-thinksound](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sfx-thinksound.json) | sfx | 12 | Yes / 1 |
| [image-to-splat-triposplat](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-splat-triposplat.json) | splat | 8 | Yes / 0 |
| [image-to-splat-idol](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-splat-idol.json) | splat | 8 | Yes / 0 |
| [image-to-splat-idol-clean](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-splat-idol-clean.json) | splat | 8 | Yes / 1 |
| [image-to-views-idol](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-to-views-idol.json) | splat | 8 | No / 1 |
| [any-angle-3d](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/any-angle-3d.json) | splat | 8 | Yes / 0 |
| [style-ref-flux2-klein-4b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/style-ref-flux2-klein-4b.json) | style-reference | 10 | Yes / 0 |
| [style-ref-krea2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/style-ref-krea2.json) | style-reference | 20 | Yes / 0 |
| [style-ref-uso-flux1](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/style-ref-uso-flux1.json) | style-reference | 20 | Yes / 0 |
| [style-ref-qwen-edit-2511](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/style-ref-qwen-edit-2511.json) | style-reference | 24 | Yes / 0 |
| [sdxl-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/sdxl-t2i.json) | t2i | 8 | Yes / 0 |
| [z-image-turbo-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/z-image-turbo-t2i.json) | t2i | 12 | Yes / 0 |
| [flux1-krea-dev-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-krea-dev-t2i.json) | t2i | 16 | Yes / 0 |
| [moss-image-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/moss-image-t2i.json) | t2i | 16 | Yes / 0 |
| [flux3-klein-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux3-klein-t2i.json) | t2i | 16 | Yes / 0 |
| [flux3-klein-base-t2i-lora](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux3-klein-base-t2i-lora.json) | t2i | 16 | Yes / 0 |
| [qwen-image-21-t2i-small](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-t2i-small.json) | t2i | 16 | No / 1 |
| [qwen-image-21-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-t2i.json) | t2i | 20 | Yes / 0 |
| [qwen-image-21-t2i-draft](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-t2i-draft.json) | t2i | 20 | Yes / 0 |
| [qwen-image-21-t2i-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-t2i-fast.json) | t2i | 20 | Yes / 0 |
| [qwen-image-21-t2i-details](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-21-t2i-details.json) | t2i | 20 | Yes / 0 |
| [krea2-realism-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-realism-t2i.json) | t2i | 20 | Yes / 0 |
| [krea2-turbo-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/krea2-turbo-t2i.json) | t2i | 20 | Yes / 0 |
| [flux1-dev-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-dev-t2i.json) | t2i | 24 | Yes / 0 |
| [flux1-schnell-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux1-schnell-t2i.json) | t2i | 24 | Yes / 0 |
| [qwen-image-2512-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-2512-t2i.json) | t2i | 24 | Yes / 0 |
| [qwen-image-2512-t2i-lightning](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/qwen-image-2512-t2i-lightning.json) | t2i | 24 | Yes / 0 |
| [hidream-i1-dev-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/hidream-i1-dev-t2i.json) | t2i | 24 | Yes / 0 |
| [ideogram4-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ideogram4-t2i.json) | t2i | 24 | Yes / 0 |
| [fibo2-dev-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/fibo2-dev-t2i.json) | t2i | 24 | Yes / 0 |
| [flux2-dev-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux2-dev-t2i.json) | t2i | 32 | Yes / 0 |
| [flux2-dev-t2i-turbo](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/flux2-dev-t2i-turbo.json) | t2i | 32 | Yes / 0 |
| [minimax-h3-image-t2i](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-image-t2i.json) | t2i | 32 | Yes / 0 |
| [minimax-h3-image-t2i-fast](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-image-t2i-fast.json) | t2i | 32 | No / 0 |
| [wan22-ti2v-5b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-ti2v-5b.json) | t2v | 12 | Yes / 0 |
| [minimax-h3-trim-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-trim-t2v.json) | t2v | 12 | No / 0 |
| [minimax-h3-fast-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-fast-t2v.json) | t2v | 16 | Yes / 0 |
| [minimax-h3-flash-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-flash-t2v.json) | t2v | 16 | Yes / 2 |
| [wan22-t2v-14b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-t2v-14b.json) | t2v | 24 | Yes / 0 |
| [wan22-t2v-14b-lightx2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-t2v-14b-lightx2v.json) | t2v | 24 | Yes / 0 |
| [hunyuan15-t2v-720p](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/hunyuan15-t2v-720p.json) | t2v | 24 | Yes / 0 |
| [ltx25-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx25-t2v.json) | t2v | 24 | Yes / 0 |
| [kandinsky6-t2av](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/kandinsky6-t2av.json) | t2v | 24 | No / 1 |
| [ltx2-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx2-t2v.json) | t2v | 32 | Yes / 0 |
| [minimax-h3-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-t2v.json) | t2v | 32 | Yes / 2 |
| [minimax-h3-t2v-hq](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-t2v-hq.json) | t2v | 32 | Yes / 0 |
| [minimax-h3-flex-t2v](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/minimax-h3-flex-t2v.json) | t2v | 32 | Yes / 0 |
| [ltx23-t2v-lora](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/ltx23-t2v-lora.json) | t2v | 32 | Yes / 0 |
| [video-h3-t2v-2k](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-h3-t2v-2k.json) | t2v | 32 | Yes / 1 |
| [tryon-flux2-klein-4b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tryon-flux2-klein-4b.json) | try-on | 10 | Yes / 1 |
| [tts-chatterbox-multilingual](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-chatterbox-multilingual.json) | tts | 6 | Yes / 1 |
| [tts-indextts2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-indextts2.json) | tts | 8 | Yes / 1 |
| [tts-qwen3-clone](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-qwen3-clone.json) | tts | 8 | No / 1 |
| [tts-voxcpm2-clone](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-voxcpm2-clone.json) | tts | 8 | No / 1 |
| [speech-tts-auk](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/speech-tts-auk.json) | tts | 24 | No / 1 |
| [upscale-image-esrgan](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-image-esrgan.json) | upscale-image | 4 | Yes / 0 |
| [upscale-image-seedvr2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-image-seedvr2.json) | upscale-image | 16 | Yes / 0 |
| [upscale-video-rtx](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-video-rtx.json) | upscale-video | 0 | No / 2 |
| [upscale-video-esrgan](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-video-esrgan.json) | upscale-video | 4 | Yes / 0 |
| [upscale-video-esrgan-chunked](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-video-esrgan-chunked.json) | upscale-video | 4 | Yes / 2 |
| [upscale-video-seedvr2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-video-seedvr2.json) | upscale-video | 16 | Yes / 0 |
| [upscale-video-seedvr2-chunked](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/upscale-video-seedvr2-chunked.json) | upscale-video | 16 | Yes / 1 |
| [video-upscale-kandinsky6-vsr](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-upscale-kandinsky6-vsr.json) | upscale-video | 24 | No / 1 |
| [video-regenerate-h3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-regenerate-h3.json) | upscale-video | 48 | No / 2 |
| [video-regenerate-h3-latent](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-regenerate-h3-latent.json) | upscale-video | 48 | No / 2 |
| [image-vectorize-vtracer](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/image-vectorize-vtracer.json) | vectorize | 0 | Yes / 1 |
