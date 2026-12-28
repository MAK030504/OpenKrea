# Run an image model on your hardware

Use the studio's browser tools without a server on GitHub Pages. For local image generation or private provider keys, run this helper on your own computer. One copy can serve image and shared media requests from all four studios. Use the OpenFal runner when also using its console or hosted catalog.

## Pair once per session

1. For local inference, start [ComfyUI](https://github.com/Comfy-Org/ComfyUI) on this computer. Check that it opens at http://127.0.0.1:8188. For provider-only use you can skip this step.
2. With Node.js 22.23 or newer, run the following from the repository root.

```sh
npm ci --prefix runtime
node runtime/server.mjs
```

3. Leave the terminal open. Paste its private token into the studio's image runner control. Anyone with the token and access to the runner can request downloads or spend your API credits. Ctrl+C stops it. Restarting generates a new token.
4. Review the suggested checkpoint, size and licence. If you agree, confirm the download. Wait for verification, then select the installed checkpoint. If it is missing, refresh ComfyUI and reconnect.

The helper searches for a ComfyUI installation in your home folder, Documents, the current folder and runtime/.local. For portable installs or multiple copies, specify the folder containing **models/checkpoints** before starting the helper. On macOS or Linux run `export COMFYUI_DIR="/path/to/ComfyUI"`. In PowerShell run `$env:COMFYUI_DIR="C:\path\to\ComfyUI"`. Set `COMFYUI_URL` if the local HTTP port differs.

## Shared adapter routes

The four projects can use a single instance on port 8789. Each local preview pairs separately. The token stays in memory. Restarting the runner revokes it. The OpenFal runtime also supports deployment management, MCP, pricing and schema-driven requests. Each project can pin its own copies of the adapters.

| Paired route | Source | Behavior |
|---|---|---|
| `/agent` | [Ollama](https://github.com/ollama/ollama) | List locally installed models and request an image prompt on port 11434 |
| `/media` | [fal JS SDK](https://github.com/fal-ai/fal-js) | Confirm a paid request, check status or cancel by ID. Supports video synthesis, lip sync, recasting, TTS, background removal, mesh generation, LoRA training and style inference. |
| `/score` | [ACE-Step API](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/API.md) | Optional user-operated server on port 8001, with ACESTEP_API_KEY in the runner environment when required. Only original text prompts and lyrics supplied by the user are accepted by the client. |

The helper accepts JSON up to 16 MiB including base64 encoding. The media route requires FAL_KEY for all actions. For sensitive images or voices obtain informed permission before uploading. A cancelled job may still finish and incur a fee. Configure keys only on trusted local machines. These adapters do not install the Ollama or ACE-Step services.

## How it chooses

The runner reads the first ComfyUI device or checks Apple Silicon and NVIDIA hardware locally. It prefers a compatible installed catalogue model. For a new download it checks disk space, including at least 1 GB of headroom.

| Image model | Download | Dedicated GPU | Apple unified memory | Start at |
| --- | ---: | ---: | ---: | ---: |
| [SDXL Base 1.0](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) | 7 GB | 8 GiB | 24 GiB | 1024 px |
| [SD 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) | 4.3 GB | 4 GiB | 16 GiB | 512 px |

These thresholds estimate fit at batch one. Dedicated GPUs also require 8 GiB of system memory for an automatic recommendation. Close other GPU apps or lower resolution if memory runs out. You can supply your own SD-compatible checkpoint. A matching filename alone cannot verify an existing file.

The [Hugging Face JavaScript client](https://github.com/huggingface/huggingface.js) downloads a pinned revision. The helper checks length and SHA-256 before publishing the file, preserving existing files. Model licences apply separately. Remove an unwanted checkpoint from ComfyUI's checkpoints folder after stopping jobs.

## Provider keys and static hosting

Set the desired environment variable in the runner terminal before startup. Use **FAL_KEY** for fal, **REPLICATE_API_TOKEN** for Replicate or **IMAGINEART_API_KEY** for ImagineArt. The shared provider routes send text prompts to paid services. Keep keys out of frontend builds, Git commits and the pairing field. There is no automatic paid fallback.

The helper listens on 127.0.0.1:8789. For another trusted Pages host, set **STUDIO_ORIGIN** to the exact HTTPS origin without a path. If your browser blocks local network access from Pages, launch the app locally using its main README. Keep both services on loopback.

## Google GPU

Upload [Studio-Colab.ipynb](Studio-Colab.ipynb) to [Colab](https://colab.research.google.com/). Pick a GPU runtime, check the estimate and licences, then run the setup and render cells interactively. Download the output and import it where supported. Stop and delete the runtime. This workflow requires no public tunnel. GPU availability varies. Read the [runtime comparison and restrictions](../docs/runtime-options.md).

Run `npm test --prefix runtime` for offline tests with simulated providers and small download fixtures.

See [runner modules](../docs/runner-modules.md) to replace or roll back one execution adapter and check its contract.

## Additional paired operations

Use `POST /agent` for Ollama model discovery and chat on the runner's loopback interface. Use `POST /media` for the seven hosted operations documented in the [creative tools guide](../docs/creative-tools.md). Media submissions use `FAL_KEY` and may upload selected images or a training ZIP after the studio's paid confirmation. Status checks and cancellation reuse the original request ID. A pairing token authorizes these endpoints too. Keep it private and revoke access by stopping the helper.
