# StreamDiffusion

[Source](https://github.com/cumulo-autumn/StreamDiffusion/tree/b623251dc055e1fd858d53509aa43e09dfc5cdc0) at `b623251dc055e1fd858d53509aa43e09dfc5cdc0`, Apache-2.0. The original LICENSE is included. On first setup, the runner downloads the pinned archive and verifies the Python pipeline, package entry point and image filter against the SHA-256 hashes in `sources.json`. The examples, demos, packaging, optional accelerators and their installers, extra torchvision image helpers, documentation and assets are excluded.

Only `runtime/adapters/stream.py` imports the pipeline. It uses the public encoding, denoising and decoding methods to avoid the CUDA-only timer in the callable wrapper. Diffusers supplies the image processor, guidance embedding and safety checker. The local runner installs the dependencies in a private environment on request.

No weights ship here. The optional [LCM Dreamshaper v7 model card](https://huggingface.co/SimianLuo/LCM_Dreamshaper_v7/tree/a85df6a8bd976cdd08b4fd8f3b73f229c9e54df5) lists MIT and describes its origin in DreamShaper v7 and Stable Diffusion 1.5. The adapter pins that revision, downloads only the necessary configuration, tokenizer and safetensors files, and verifies each weight against the revision's LFS SHA-256.
