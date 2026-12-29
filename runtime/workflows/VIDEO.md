# Local clips with Wan 2.1

Select the local Wan model, add a short description and optionally attach one reference image. The studio checks ComfyUI and shows a download size before it installs anything. The reference guides the scene. It does not guarantee a matching first frame.

Use one ComfyUI installation across the studios. A complete standard installation takes priority. If you already have [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) with its Wan loaders, the runner can use smaller files instead. The app never installs third-party Python extensions on your behalf.

| Pack | Diffusion model | Text encoder | Decoder | Download | Disk check |
| --- | --- | --- | --- | ---: | ---: |
| [Compact](wan-compact.files.json) | [VACE 1.3B Q4](https://huggingface.co/samuelchristlie/Wan2.1-VACE-1.3B-GGUF) | [UMT5 Q3](https://huggingface.co/city96/umt5-xxl-encoder-gguf) | [Wan 2.1 VAE](https://huggingface.co/Comfy-Org/Wan-2.1) | 4.45 GB | 6 GB |
| [Standard](wan.files.json) | [VACE 1.3B FP16](https://huggingface.co/Comfy-Org/Wan-2.1) | UMT5 FP8 | Wan 2.1 VAE | 11.30 GB | 13 GB |

All three model sources identify their weights as Apache-2.0. The manifests pin revisions, file sizes and SHA-256 checksums. Original architecture and usage information are available from [Wan](https://github.com/Wan-Video/Wan2.1). The workflow is adapted from [Fuobe](https://github.com/workingprototype/Fuobe) under its [MIT license](LICENSE-Fuobe.txt). ComfyUI and its optional extensions run separately.

The check currently requires at least 24 GB unified memory, or 16 GB system memory with 12 GB dedicated VRAM. Available memory, drivers and other jobs still matter. For a busy computer, close other GPU apps and start with a three-second clip. A smaller download can reduce storage and image quality. It does not guarantee faster generation.

## Verification

`node --test runtime/tests/wan.test.mjs runtime/tests/pack.test.mjs` checks the selection, file integrity, graph wiring, progress and cancellation contracts using controlled inputs. The compact loaders were detected on an M4 Pro using [the pinned GGUF extension](https://github.com/city96/ComfyUI-GGUF/tree/6ea2651e7df66d7585f6ffee804b20e92fb38b8a). These checks do not establish that a clip has rendered.
