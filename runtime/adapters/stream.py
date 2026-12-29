"""Private line-delimited JSON bridge. Only this module touches StreamDiffusion."""

import base64
import hashlib
import io
import json
import sys
from pathlib import Path


REPO = "SimianLuo/LCM_Dreamshaper_v7"
REVISION = "a85df6a8bd976cdd08b4fd8f3b73f229c9e54df5"
CONFIG = (
    "model_index.json", "scheduler/scheduler_config.json", "unet/config.json",
    "text_encoder/config.json", "tokenizer/merges.txt", "tokenizer/vocab.json",
    "tokenizer/special_tokens_map.json", "tokenizer/tokenizer_config.json",
    "vae/config.json", "feature_extractor/preprocessor_config.json", "safety_checker/config.json",
)
WEIGHTS = {
    "text_encoder/model.safetensors": "66262104f5099c84ad0e6ec156acae57b2292caebd4d7b8699327fa745145b76",
    "unet/diffusion_pytorch_model.safetensors": "7be468469c513f8614a73423aa009581295fbd8c903703450632b2275c0145a9",
    "vae/diffusion_pytorch_model.safetensors": "6bb865b3478d73053007b8a76f114010e26f1a1d2ea02dc0261464caa4289c2d",
    "safety_checker/model.safetensors": "fb351a5ded815c3ff744968ad9c6b218d071b9d313d04f35e813b84b4c0ffde8",
}


def emit(**event):
    print(json.dumps(event), flush=True)


def download(folder):
    from huggingface_hub import hf_hub_download
    from huggingface_hub._local_folder import get_local_download_paths

    files = (*CONFIG, *WEIGHTS)
    for index, name in enumerate(files):
        # The hub disables its terminal progress bar over pipes. The private
        # launcher can report the current file's bytes as the download grows.
        partial = None
        if name in WEIGHTS:
            partial = str(get_local_download_paths(folder, name).incomplete_path(WEIGHTS[name]))
        emit(stage=f"Getting model file {index + 1} of {len(files)}…", partial=partial)
        path = Path(hf_hub_download(
            repo_id=REPO, revision=REVISION, filename=name, token=False, local_dir=folder,
        ))
        if name in WEIGHTS:
            emit(stage=f"Checking model file {index + 1} of {len(files)}…")
            digest = hashlib.sha256()
            with path.open("rb") as file:
                for part in iter(lambda: file.read(4 * 1024 ** 2), b""):
                    digest.update(part)
            if digest.hexdigest() != WEIGHTS[name]:
                path.unlink()
                raise ValueError("Weight verification failed")
    emit(files={name: (folder / name).stat().st_size for name in files})


def serve(folder):
    emit(stage="Loading the local drawing model…")
    import torch
    from PIL import Image
    from diffusers import LatentConsistencyModelPipeline

    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "vendor/StreamDiffusion/src"))
    from streamdiffusion import StreamDiffusion

    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = torch.float16 if device != "cpu" else torch.float32
    pipe = LatentConsistencyModelPipeline.from_pretrained(
        str(folder), torch_dtype=dtype, local_files_only=True, use_safetensors=True,
    ).to(device)
    pipe.set_progress_bar_config(disable=True)
    # This distilled LCM expects a guidance embedding instead of a second negative pass.
    # Diffusers subtracts one from the requested guidance scale (8) for its LCM UNet.
    guidance = pipe.get_guidance_scale_embedding(
        torch.tensor([7.0]), embedding_dim=pipe.unet.config.time_cond_proj_dim,
    ).to(device=device, dtype=dtype)

    def condition(module, args, kwargs):
        kwargs["timestep_cond"] = guidance
        return args, kwargs

    pipe.unet.register_forward_pre_hook(condition, with_kwargs=True)
    previous = prompt = stream = noise = None
    with torch.inference_mode():
        for line in sys.stdin:
            frame = json.loads(line)
            width, height, seed = frame["width"], frame["height"], frame["seed"]
            source = frame.get("image")
            emit(stage="Redrawing on this computer…" if source else "Creating your picture…")
            # Use sequential denoising so even an isolated edit returns its own frame.
            # Batch pipelining would otherwise return an earlier capture after switching sources.
            first = min(48, round((1 - frame["strength"]) * 50)) if source else 0
            steps = [first, (first + 50) // 2] if source else [0, 12, 25, 37]
            settings = (width, height, seed, steps)
            if settings != previous:
                stream = StreamDiffusion(
                    pipe, steps, torch_dtype=dtype, width=width, height=height,
                    use_denoising_batch=False, cfg_type="none",
                )
                # StreamDiffusion builds its initial noise on CPU. The VAE's
                # randn_tensor also accepts a CPU generator on MPS and CUDA.
                stream.prepare(frame["prompt"], seed=seed, generator=torch.Generator(device="cpu"))
                noise = stream.init_noise
                previous = settings
            elif prompt != frame["prompt"]:
                stream.update_prompt(frame["prompt"])
            prompt = frame["prompt"]
            # predict_x0_batch replaces init_noise on its sequential path.
            stream.init_noise = noise
            stream.generator.manual_seed(seed)
            torch.manual_seed(seed)
            if source:
                raw = base64.b64decode(source.split(",", 1)[1], validate=True)
                with Image.open(io.BytesIO(raw), formats=["PNG"]) as image:
                    if image.size != (width, height):
                        raise ValueError("Wrong frame size")
                    pixels = stream.image_processor.preprocess(image.convert("RGB"), height, width)
                latent = stream.encode_image(pixels)
                output = stream.decode_image(stream.predict_x0_batch(latent))
            else:
                output = stream.txt2img()
            output, flagged = pipe.run_safety_checker(output, device, dtype)
            if flagged and any(flagged):
                emit(error="The model blocked this picture. Change the prompt or drawing and try again.")
                continue
            result = stream.image_processor.postprocess(output, output_type="pil")[0]
            buf = io.BytesIO()
            result.save(buf, format="PNG", compress_level=2)
            emit(image="data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii"))


if __name__ == "__main__":
    action, folder = sys.argv[1], Path(sys.argv[2])
    try:
        if action == "install":
            download(folder)
        else:
            serve(folder)
    except Exception as error:
        if action == "install":
            emit(error="The model download or file check failed. Check free space and internet access, then retry to resume.")
        elif "out of memory" in str(error).lower():
            emit(error="There was not enough memory to redraw. Close other model apps, then retry.")
        else:
            emit(error="Local redraw stopped. Check the installation and restart the local app.")
        # The UI only receives the short message. Keep tracebacks off the JSON channel.
        raise
