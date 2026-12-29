# Local clips with Wan 2.1

Select the local Wan model and describe a short scene. The studio checks ComfyUI and shows a download size before it installs anything. The panel explains whether the model uses a reference as a general guide or as an opening frame.

Use one ComfyUI installation across the studios. A complete standard installation takes priority. If you already have [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) with its Wan loaders, the runner can use smaller files instead. The app never installs third-party Python extensions on your behalf.

| Pack | Diffusion model | Text encoder | Decoder | Download | Disk check |
| --- | --- | --- | --- | ---: | ---: |
| [Compact](wan-compact.files.json) | [VACE 1.3B Q4](https://huggingface.co/samuelchristlie/Wan2.1-VACE-1.3B-GGUF) | [UMT5 Q3](https://huggingface.co/city96/umt5-xxl-encoder-gguf) | [Wan 2.1 VAE](https://huggingface.co/Comfy-Org/Wan-2.1) | 4.45 GB | 6 GB |
| [Standard](wan.files.json) | [VACE 1.3B FP16](https://huggingface.co/Comfy-Org/Wan-2.1) | UMT5 FP8 | Wan 2.1 VAE | 11.30 GB | 13 GB |

All three model sources identify their weights as Apache-2.0. The manifests pin revisions, file sizes and SHA-256 checksums. Original architecture and usage information are available from [Wan](https://github.com/Wan-Video/Wan2.1). The workflow is adapted from [Fuobe](https://github.com/workingprototype/Fuobe) under its [MIT license](LICENSE-Fuobe.txt). ComfyUI and its optional extensions run separately.

The check currently requires at least 24 GB unified memory, or 16 GB system memory with 12 GB dedicated VRAM. Available memory, drivers and other jobs still matter. For a busy computer, close other GPU apps and start with a three-second clip. A smaller download can reduce storage and image quality. It does not guarantee faster generation.

## Timed pictures and sound

The runner checks installed node schemas before showing controls. Each request fits the launcher's 16 MiB limit. Uploaded media remains in the separate local service's input folder.

- When `supportsKeyframes` is true, use `keyframes` in place of `images`. Each entry has `time` in seconds and an `image` data URL. Supply one to three pictures in ascending order, with at most one between the start and end. Middle times use quarter seconds. The standard pack uses [VACE video and mask inputs](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_wan.py). The compact pack uses [Wan-compatible opening and closing noise masks](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_cosmos.py) per interval. Both place the cropped originals at their requested positions after decoding and before MP4 compression.
- When `supportsControls` is true, the runner accepts `motion` as additional prompt text, `avoid` as a replacement negative prompt, `steps` from 8 to 40 and `guidance` from 1 to 10. Movement is a prompt instruction. A precise path is not guaranteed.
- When `supportsAudio` is true, `audio` accepts a WAV data URL with 48 kHz stereo 16-bit PCM. The browser prepares a recording or [Kokoro](https://github.com/hexgrad/kokoro) narration, trimmed or padded to the exact frame count. A three-second shot includes the closing picture at second three, so 49 frames at 16 fps take 3.0625 seconds. [LoadAudio](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_audio.py) supplies the track to [CreateVideo](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_video.py). The [Kokoro notice](../../public/licenses/kokoro.txt) accompanies the browser module.

## Verification

`node --test runtime/tests/wan-frames.test.mjs` checks both graph variants, timing, upload guards and sound preparation. With Wan and Kokoro already installed, `node tests/local-video.mjs --capture-guided` requests a real render and checks decoded timed pictures, audible narration and the saved MP4. Run it separately from the text-only capture.

`node --test runtime/tests/wan.test.mjs runtime/tests/pack.test.mjs` checks the selection, file integrity, graph wiring, progress and cancellation contracts using controlled inputs. The compact loaders were detected on an M4 Pro using [the pinned GGUF extension](https://github.com/city96/ComfyUI-GGUF/tree/6ea2651e7df66d7585f6ffee804b20e92fb38b8a). These checks do not establish that a clip has rendered.
