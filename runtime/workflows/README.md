# Local image models

The automatic choice is [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo). Its [three ComfyUI components](https://huggingface.co/Comfy-Org/Z-Image-Turbo/tree/6fc90a3b1b653e935a0d175e260736de25b84df5) are ungated and marked Apache-2.0. The launcher uses an existing installation of ComfyUI. Downloading these weights is optional and starts with an explicit click.

The [Fuobe text](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/z-image-turbo-t2i.json) and [reference](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/z-image-turbo-i2i.json) graphs are adapted under [MIT](LICENSE-Fuobe.txt). The graphs use a mixed precision Qwen encoder on CPU on Mac, the 8-bit generator, a blank prompt until submission and a 512-pixel long edge by default. The server chooses the correct output node for each workflow. ComfyUI runs separately.

The manifest pins each file's revision, byte count and SHA-256. The runner uses [Hugging Face Hub](https://github.com/huggingface/huggingface.js) to stream ranges into partial files. [proper-lockfile](https://github.com/moxystudio/node-proper-lockfile) coordinates multiple studio instances. Completed components are reused only after verification during installation. The hardware screen requires 14 GB of free disk for a new set, 24 GB unified memory or an 8 GB GPU with 16 GB of host memory. These are conservative selection thresholds. Model names from ComfyUI reflect availability, while the installer independently checks downloaded bytes.

Existing personal checkpoints remain available manually. SDXL and SD 1.5 have separate use restrictions. No acceptance is inferred from a hardware check. Run `node --test runtime/tests/pack.test.mjs` from the repository root to check both graph templates, hardware selection, interrupted transfer, integrity failures and multi-studio locking.

## Local video

The replaceable video adapter uses [Wan 2.1 VACE 1.3B](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B) and three [Comfy-Org components](https://huggingface.co/Comfy-Org/Wan-2.1/tree/ddc3310a3aea914622253a6ef0f14b114ef62f3d) under Apache-2.0. The [reference graph](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan21-vace-14b-ref2v.json) is from Fuobe, MIT. We changed the model size and text encoder, removed the distillation adapter, adjusted sampling and enabled a text-only path. A reference guides the subject and does not pin the first frame.

Use the paired runner's POST `/local-video` route with `model` set to `wan-t2v`. The `inspect` action only checks the device. The `install` action downloads the [selected pack](VIDEO.md). The standard pack needs a download of 11.30 GB and 13 GB free. With compatible ComfyUI-GGUF loaders and no complete standard pack, the compact option needs a download of 4.45 GB and 6 GB free. The first check requires 24 GiB of unified memory or a dedicated GPU with 12 GiB of VRAM and 16 GiB of system memory. This is a screening estimate. See `/status` for progress.

The `submit` action takes a prompt, a 31-bit nonnegative seed, 3 to 5 seconds, a wide, tall or square ratio and optionally one PNG, JPEG or WebP data URL under 4 MiB in `images`. See [timed pictures, movement and sound](VIDEO.md#timed-pictures-and-sound) for the extended inputs and their capability checks. The service returns an id. Pass it to `status` or `cancel` in the same launcher session. Pending jobs are removed individually. A targeted interrupt is sent for a running job only on a service that supports it. On older versions, stop the clip in ComfyUI.

## Paint a selection

The local image adapter accepts an optional grayscale PNG selection in `mask` alongside an `image` reference. Use equal dimensions, a mask of at most 4 MiB, and the same aspect ratio for the output. White redraws, black preserves, and gray blends. Both files remain in the separate ComfyUI input folder.

[image-size](https://github.com/image-size/image-size) ([MIT](LICENSE-image-size.txt)) reads dimensions before either upload. [The selection module](masked-edit.mjs) applies the same scaling and center crop to both files, limits noise to the selected region and composites the result over the scaled reference. It works with the Fuobe Z-Image graph and manually selected checkpoints. See [the graph tests](../tests/masked-edit.test.mjs).
