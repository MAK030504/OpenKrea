# OpenKrea research sources

28 December 2026 · [Product and module decisions](reuse-research.md) · [Deployment and model fit](runtime-options.md) · [Screen evidence](screen-map.md)

This index contains **95 GitHub candidates** and **262 public reference links**. Start with the product decisions for the recommended combination. The tables include alternatives, comparators and exclusions. A source path establishes where to inspect a module. It does not certify compatibility, runtime performance, permission to use weights or exact parity.

[Jump to the HTTP operation checklist](#http-operation-checklist)

## GitHub candidates

Each path points to the default branch commit returned during research. The adjacent short hash identifies that snapshot. License labels start with GitHub metadata, with manual flags for exceptions. Open the linked terms before adopting anything. Check nested notices, model cards, datasets, UI assets, codecs and hosted dependencies separately. Preserve upstream notices and record local changes. Missing or ambiguous permissions stay out of the distribution pending review. A separate process alone does not resolve license obligations.

### Execution and storage

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [workingprototype/Fuobe](https://github.com/workingprototype/Fuobe) | [`workflows`](https://github.com/workingprototype/Fuobe/tree/bad7364c8a70495e61ce4323b824b45e78428db1/workflows) · bad7364c | [MIT](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/LICENSE) | Fuobe workflow packs and local or hosted engine selection |
| [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) | [`comfy_execution`](https://github.com/Comfy-Org/ComfyUI/tree/f0c5e28f8d8e083bff003c144175964b94e40eaf/comfy_execution) · f0c5e28f | [GPL-3.0](https://github.com/Comfy-Org/ComfyUI/blob/f0c5e28f8d8e083bff003c144175964b94e40eaf/LICENSE) | ComfyUI graph execution, review GPL distribution separately |
| [googlecolab/colabtools](https://github.com/googlecolab/colabtools) | [`notebooks`](https://github.com/googlecolab/colabtools/tree/b82964b68358d9e6304689cc3db59b5e035a88ad/notebooks) · b82964b6 | [Apache-2.0](https://github.com/googlecolab/colabtools/blob/b82964b68358d9e6304689cc3db59b5e035a88ad/LICENSE) | Colab notebook examples for interactive runs |
| [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg) | [`libavfilter`](https://github.com/FFmpeg/FFmpeg/tree/af0e760de077e781286603f4da79b59923933ac2/libavfilter) · af0e760d | [Build dependent](https://github.com/FFmpeg/FFmpeg/blob/af0e760de077e781286603f4da79b59923933ac2/LICENSE.md) | Media filters and export, record build flags and linked codecs |
| [transloadit/uppy](https://github.com/transloadit/uppy) | [`packages`](https://github.com/transloadit/uppy/tree/81501f8d41fc32de757f44d3f02b620f74d0fadc/packages) · 81501f8d | [MIT](https://github.com/transloadit/uppy/blob/81501f8d41fc32de757f44d3f02b620f74d0fadc/LICENSE) | Browser file selection and resumable uploads |
| [tus/tusd](https://github.com/tus/tusd) | [`pkg`](https://github.com/tus/tusd/tree/35065a452268df562a35f95ef096ae44fe986eac/pkg) · 35065a45 | [MIT](https://github.com/tus/tusd/blob/35065a452268df562a35f95ef096ae44fe986eac/LICENSE.txt) | Companion upload endpoint for large inputs |
| [seaweedfs/seaweedfs](https://github.com/seaweedfs/seaweedfs) | [`docker`](https://github.com/seaweedfs/seaweedfs/tree/35ccd279afabad7dfffa915da0d0cf6b2635dde8/docker) · 35ccd279 | [Apache-2.0](https://github.com/seaweedfs/seaweedfs/blob/35ccd279afabad7dfffa915da0d0cf6b2635dde8/LICENSE) | Optional private object store, test S3 compatibility |
| [postgres/postgres](https://github.com/postgres/postgres) | [`src`](https://github.com/postgres/postgres/tree/3ad2af9495aa1e3ef924a23e0b5cd947e884d85c/src) · 3ad2af94 | [PostgreSQL](https://github.com/postgres/postgres/blob/3ad2af9495aa1e3ef924a23e0b5cd947e884d85c/COPYRIGHT) | Durable project, job and ownership metadata on a user host |
| [keycloak/keycloak](https://github.com/keycloak/keycloak) | [`federation`](https://github.com/keycloak/keycloak/tree/a7a0e8276455bef1e02e2f89808b07cbfe57f445/federation) · a7a0e827 | [Apache-2.0](https://github.com/keycloak/keycloak/blob/a7a0e8276455bef1e02e2f89808b07cbfe57f445/LICENSE.txt) | Workspace sign-in and identity federation |
| [openfga/openfga](https://github.com/openfga/openfga) | [`pkg`](https://github.com/openfga/openfga/tree/aba82634ceb31e8bde33b9a07c4f176b37290e7d/pkg) · aba82634 | [Apache-2.0](https://github.com/openfga/openfga/blob/aba82634ceb31e8bde33b9a07c4f176b37290e7d/LICENSE) | Share and role checks for remote assets |
| [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | [`examples`](https://github.com/modelcontextprotocol/typescript-sdk/tree/09a097deb995baa66467bf044d21b62c1f9a0eef/examples) · 09a097de | [Mixed MIT / Apache](https://github.com/modelcontextprotocol/typescript-sdk/blob/09a097deb995baa66467bf044d21b62c1f9a0eef/LICENSE) | Tool discovery and invocation over MCP |
| [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) | [`libs`](https://github.com/langchain-ai/langgraph/tree/b792412387b682fae4e5468f39e197d6bafccd52/libs) · b7924123 | [MIT](https://github.com/langchain-ai/langgraph/blob/b792412387b682fae4e5468f39e197d6bafccd52/LICENSE) | Agent planning, resumable approval and tool calls |

### Generation and processing

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [huggingface/diffusers](https://github.com/huggingface/diffusers) | [`src/diffusers/pipelines`](https://github.com/huggingface/diffusers/tree/487cf6385ccf61d2bd0d957129084f4106fe4b14/src/diffusers/pipelines) · 487cf638 | [Apache-2.0](https://github.com/huggingface/diffusers/blob/487cf6385ccf61d2bd0d957129084f4106fe4b14/LICENSE) | Image and video pipeline implementations |
| [QwenLM/Qwen-Image](https://github.com/QwenLM/Qwen-Image) | [`src`](https://github.com/QwenLM/Qwen-Image/tree/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/src) · 6b5e1f5c | [Apache-2.0](https://github.com/QwenLM/Qwen-Image/blob/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/LICENSE) | Image generation and editing reference |
| [Wan-Video/Wan2.1](https://github.com/Wan-Video/Wan2.1) | [`generate.py`](https://github.com/Wan-Video/Wan2.1/blob/9737cba9c1c3c4d04b33fcad41c111989865d315/generate.py) · 9737cba9 | [Apache-2.0](https://github.com/Wan-Video/Wan2.1/blob/9737cba9c1c3c4d04b33fcad41c111989865d315/LICENSE.txt) | Small text-to-video baseline |
| [Wan-Video/Wan2.2](https://github.com/Wan-Video/Wan2.2) | [`generate.py`](https://github.com/Wan-Video/Wan2.2/blob/1ea34ff48f87168174e12956e200b1d908b1c5ff/generate.py) · 1ea34ff4 | [Apache-2.0](https://github.com/Wan-Video/Wan2.2/blob/1ea34ff48f87168174e12956e200b1d908b1c5ff/LICENSE.txt) | Text, image, speech and animation variants with separate requirements |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) | [`kokoro`](https://github.com/hexgrad/kokoro/tree/dfb907a02bba8152ca444717ca5d78747ccb4bec/kokoro) · dfb907a0 | [Apache-2.0](https://github.com/hexgrad/kokoro/blob/dfb907a02bba8152ca444717ca5d78747ccb4bec/LICENSE) | Local speech synthesis |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | [`examples`](https://github.com/ggml-org/whisper.cpp/tree/c331e9ca30b539cb5104150cabd654b6d6cd011c/examples) · c331e9ca | [MIT](https://github.com/ggml-org/whisper.cpp/blob/c331e9ca30b539cb5104150cabd654b6d6cd011c/LICENSE) | Portable transcription for CPU and Apple Silicon |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | [`faster_whisper`](https://github.com/SYSTRAN/faster-whisper/tree/619594221564e7928c830db85773aa407a047dcc/faster_whisper) · 61959422 | [MIT](https://github.com/SYSTRAN/faster-whisper/blob/619594221564e7928c830db85773aa407a047dcc/LICENSE) | GPU transcription worker |
| [ACE-Music/ACE-Step-1.5](https://github.com/ACE-Music/ACE-Step-1.5) | [`acestep`](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7/acestep) · 2e59c9d0 | [MIT](https://github.com/ACE-Music/ACE-Step-1.5/blob/2e59c9d00d62c86ddb3d3b779203a20663f001f7/LICENSE) | Music generation candidate, check model terms separately |
| [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) | [`realesrgan`](https://github.com/xinntao/Real-ESRGAN/tree/a4abfb2979a7bbff3f69f58f58ae324608821e27/realesrgan) · a4abfb29 | [BSD-3-Clause](https://github.com/xinntao/Real-ESRGAN/blob/a4abfb2979a7bbff3f69f58f58ae324608821e27/LICENSE) | Still-image restoration and tiling |
| [ostris/ai-toolkit](https://github.com/ostris/ai-toolkit) | [`config`](https://github.com/ostris/ai-toolkit/tree/0ac1c820c2c52ee21a0244e5e17569b06ad0b92d/config) · 0ac1c820 | [MIT](https://github.com/ostris/ai-toolkit/blob/0ac1c820c2c52ee21a0244e5e17569b06ad0b92d/LICENSE) | Training job configurations, audit base weights |

### Creative controls and models

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [xyflow/xyflow](https://github.com/xyflow/xyflow) | [`packages/react`](https://github.com/xyflow/xyflow/tree/69efc8ec49fd8521326898377a568ece0870da7b/packages/react) · 69efc8ec | [MIT](https://github.com/xyflow/xyflow/blob/69efc8ec49fd8521326898377a568ece0870da7b/LICENSE) | Graph editor, review Pro assets separately |
| [konvajs/react-konva](https://github.com/konvajs/react-konva) | [`src`](https://github.com/konvajs/react-konva/tree/be9feb46cacfdff6c4c3bb0277b222448c7c94f7/src) · be9feb46 | [MIT](https://github.com/konvajs/react-konva/blob/be9feb46cacfdff6c4c3bb0277b222448c7c94f7/LICENSE) | Layer manipulation on a React canvas |
| [facebookresearch/sam2](https://github.com/facebookresearch/sam2) | [`sam2`](https://github.com/facebookresearch/sam2/tree/2b90b9f5ceec907a1c18123530e92e794ad901a4/sam2) · 2b90b9f5 | [Apache-2.0](https://github.com/facebookresearch/sam2/blob/2b90b9f5ceec907a1c18123530e92e794ad901a4/LICENSE) | Promptable masks and tracked subjects |
| [DepthAnything/Depth-Anything-V2](https://github.com/DepthAnything/Depth-Anything-V2) | [`depth_anything_v2`](https://github.com/DepthAnything/Depth-Anything-V2/tree/a561b849ebae10a6f5ef49e26c83cbbcd36c71bf/depth_anything_v2) · a561b849 | [Apache-2.0](https://github.com/DepthAnything/Depth-Anything-V2/blob/a561b849ebae10a6f5ef49e26c83cbbcd36c71bf/LICENSE) | Depth preview, prefer Small, larger weights have different terms |
| [tencent-ailab/IP-Adapter](https://github.com/tencent-ailab/IP-Adapter) | [`ip_adapter`](https://github.com/tencent-ailab/IP-Adapter/tree/62e4af9d0c1ac7d5f8dd386a0ccf2211346af1a2/ip_adapter) · 62e4af9d | [Apache-2.0](https://github.com/tencent-ailab/IP-Adapter/blob/62e4af9d0c1ac7d5f8dd386a0ccf2211346af1a2/LICENSE) | Appearance conditioning, check encoders per variant |
| [lllyasviel/ControlNet](https://github.com/lllyasviel/ControlNet) | [`cldm`](https://github.com/lllyasviel/ControlNet/tree/ed85cd1e25a5ed592f7d8178495b4483de0331bf/cldm) · ed85cd1e | [Apache-2.0](https://github.com/lllyasviel/ControlNet/blob/ed85cd1e25a5ed592f7d8178495b4483de0331bf/LICENSE) | Structure guidance matched to the base model |
| [Lightricks/LTX-Video](https://github.com/Lightricks/LTX-Video) | [`ltx_video`](https://github.com/Lightricks/LTX-Video/tree/50f0aef1297574a4b29acbdb874e3a363a6d5f2e/ltx_video) · 50f0aef1 | [Apache-2.0](https://github.com/Lightricks/LTX-Video/blob/50f0aef1297574a4b29acbdb874e3a363a6d5f2e/LICENSE) | Alternative video inference path |
| [hzwer/ECCV2022-RIFE](https://github.com/hzwer/ECCV2022-RIFE) | [`model`](https://github.com/hzwer/ECCV2022-RIFE/tree/5d8adbdd40e12c2c8f91930eff838aebe561c086/model) · 5d8adbdd | [MIT](https://github.com/hzwer/ECCV2022-RIFE/blob/5d8adbdd40e12c2c8f91930eff838aebe561c086/LICENSE) | Frame interpolation |
| [ckkelvinchan/RealBasicVSR](https://github.com/ckkelvinchan/RealBasicVSR) | [`realbasicvsr`](https://github.com/ckkelvinchan/RealBasicVSR/tree/b908e08323c84e96b08f0d58621026ab27f56bcb/realbasicvsr) · b908e083 | [Apache-2.0](https://github.com/ckkelvinchan/RealBasicVSR/blob/b908e08323c84e96b08f0d58621026ab27f56bcb/LICENSE) | Temporal restoration for video |
| [VAST-AI-Research/TripoSR](https://github.com/VAST-AI-Research/TripoSR) | [`tsr`](https://github.com/VAST-AI-Research/TripoSR/tree/107cefdc244c39106fa830359024f6a2f1c78871/tsr) · 107cefdc | [MIT](https://github.com/VAST-AI-Research/TripoSR/blob/107cefdc244c39106fa830359024f6a2f1c78871/LICENSE) | Image to mesh baseline |
| [Tencent-Hunyuan/Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) | [`hy3dgen`](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/tree/f8db63096c8282cb27354314d896feba5ba6ff8a/hy3dgen) · f8db6309 | [Review terms](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/f8db63096c8282cb27354314d896feba5ba6ff8a/LICENSE) | Textured mesh alternative, review model agreement |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | [`examples`](https://github.com/mrdoob/three.js/tree/3d66caa5ff0c627d69ec4f98b8e5760491fb960b/examples) · 3d66caa5 | [MIT](https://github.com/mrdoob/three.js/blob/3d66caa5ff0c627d69ec4f98b8e5760491fb960b/LICENSE) | Browser viewport and mesh export |
| [huggingface/peft](https://github.com/huggingface/peft) | [`src`](https://github.com/huggingface/peft/tree/ffbece50fa9bb146853a28e92e5cc4cb9f4a31af/src) · ffbece50 | [Apache-2.0](https://github.com/huggingface/peft/blob/ffbece50fa9bb146853a28e92e5cc4cb9f4a31af/LICENSE) | Parameter-efficient adapter training |
| [kohya-ss/sd-scripts](https://github.com/kohya-ss/sd-scripts) | [`networks`](https://github.com/kohya-ss/sd-scripts/tree/88ff6b5391e89822d0463df8769591273d0d28b1/networks) · 88ff6b53 | [Apache-2.0](https://github.com/kohya-ss/sd-scripts/blob/88ff6b5391e89822d0463df8769591273d0d28b1/LICENSE.md) | Compare trainer and adapter formats |
| [SaladTechnologies/comfyui-api](https://github.com/SaladTechnologies/comfyui-api) | [`src`](https://github.com/SaladTechnologies/comfyui-api/tree/0727370b9202bcba7a790466d2d0fa51cc7156bd/src) · 0727370b | [MIT](https://github.com/SaladTechnologies/comfyui-api/blob/0727370b9202bcba7a790466d2d0fa51cc7156bd/LICENSE) | Optional HTTP wrapper for graph workers |

### Inference and training

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [cumulo-autumn/StreamDiffusion](https://github.com/cumulo-autumn/StreamDiffusion) | [`src`](https://github.com/cumulo-autumn/StreamDiffusion/tree/b623251dc055e1fd858d53509aa43e09dfc5cdc0/src) · b623251d | [Apache-2.0](https://github.com/cumulo-autumn/StreamDiffusion/blob/b623251dc055e1fd858d53509aa43e09dfc5cdc0/LICENSE) | Streaming diffusion engine |
| [open-mmlab/Live2Diff](https://github.com/open-mmlab/Live2Diff) | [`live2diff`](https://github.com/open-mmlab/Live2Diff/tree/e40aa03a9a9d17f1232fd7a4566b3ee793e6893f/live2diff) · e40aa03a | [Apache-2.0](https://github.com/open-mmlab/Live2Diff/blob/e40aa03a9a9d17f1232fd7a4566b3ee793e6893f/LICENSE) | Streaming video transformation comparison |
| [huggingface/accelerate](https://github.com/huggingface/accelerate) | [`examples`](https://github.com/huggingface/accelerate/tree/33cafcdb0b124afbf612c2fd32d185cf49146c73/examples) · 33cafcdb | [Apache-2.0](https://github.com/huggingface/accelerate/blob/33cafcdb0b124afbf612c2fd32d185cf49146c73/LICENSE) | Distributed training and offload examples |
| [mlflow/mlflow](https://github.com/mlflow/mlflow) | [`mlflow`](https://github.com/mlflow/mlflow/tree/dbcdf3d5218947fbe37f23718999f25f13abe2ec/mlflow) · dbcdf3d5 | [Apache-2.0](https://github.com/mlflow/mlflow/blob/dbcdf3d5218947fbe37f23718999f25f13abe2ec/LICENSE.txt) | Experiment records and model versions |
| [OpenAPITools/openapi-generator](https://github.com/OpenAPITools/openapi-generator) | [`modules`](https://github.com/OpenAPITools/openapi-generator/tree/48eae50ffe6555b7fb4aadb76221481ea74f5274/modules) · 48eae50f | [Apache-2.0](https://github.com/OpenAPITools/openapi-generator/blob/48eae50ffe6555b7fb4aadb76221481ea74f5274/LICENSE) | Generated clients from reviewed API schemas |
| [svix/svix-webhooks](https://github.com/svix/svix-webhooks) | [`server`](https://github.com/svix/svix-webhooks/tree/e29c845b50985a6a8abaed64e5f31dc4ff247ab1/server) · e29c845b | [MIT](https://github.com/svix/svix-webhooks/blob/e29c845b50985a6a8abaed64e5f31dc4ff247ab1/LICENSE) | Retried notifications and delivery history |
| [openmeterio/openmeter](https://github.com/openmeterio/openmeter) | [`openmeter`](https://github.com/openmeterio/openmeter/tree/19ce7e5a62c9c600f8bc1b642f87f19e6767a1fd/openmeter) · 19ce7e5a | [Apache-2.0](https://github.com/openmeterio/openmeter/blob/19ce7e5a62c9c600f8bc1b642f87f19e6767a1fd/LICENSE) | Usage ledger and budgets |
| [temporalio/temporal](https://github.com/temporalio/temporal) | [`service`](https://github.com/temporalio/temporal/tree/3d5633b060526deb3c357ed5158a7518b1004c45/service) · 3d5633b0 | [MIT](https://github.com/temporalio/temporal/blob/3d5633b060526deb3c357ed5158a7518b1004c45/LICENSE) | Durable workflow and retry state |

### Live canvas and editing

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [krea-ai/krea-2](https://github.com/krea-ai/krea-2) | [`docs`](https://github.com/krea-ai/krea-2/tree/db3984fbc6e13b34c0064990fc2d95ac64d00058/docs) · db3984fb | [Apache-2.0](https://github.com/krea-ai/krea-2/blob/db3984fbc6e13b34c0064990fc2d95ac64d00058/LICENSE.md) | First-party Krea 2, distinguish code from community model terms |
| [krea-ai/realtime-video](https://github.com/krea-ai/realtime-video) | [`pipeline`](https://github.com/krea-ai/realtime-video/tree/acf4b7b4e1a3049a0e04782e751d12203334038d/pipeline) · acf4b7b4 | [CC BY-NC-SA 4.0](https://github.com/krea-ai/realtime-video/blob/acf4b7b4e1a3049a0e04782e751d12203334038d/LICENSE.md) | First-party live video research, exclude NC-SA code from default |
| [DylanMartinLSC/sketchlive-krea-alternative](https://github.com/DylanMartinLSC/sketchlive-krea-alternative) | [`server.py`](https://github.com/DylanMartinLSC/sketchlive-krea-alternative/blob/98163f1edffa8d9490e6568abdfce0f4bc044697/server.py) · 98163f1e | [MIT](https://github.com/DylanMartinLSC/sketchlive-krea-alternative/blob/98163f1edffa8d9490e6568abdfce0f4bc044697/LICENSE) | SketchLive inference server paired with static drawing UI |
| [radames/Real-Time-Latent-Consistency-Model](https://github.com/radames/Real-Time-Latent-Consistency-Model) | [`frontend`](https://github.com/radames/Real-Time-Latent-Consistency-Model/tree/c6b124f817685c6e0664df977c8972a159849dc5/frontend) · c6b124f8 | [Apache-2.0](https://github.com/radames/Real-Time-Latent-Consistency-Model/blob/c6b124f817685c6e0664df977c8972a159849dc5/LICENSE) | Live preview interaction with companion server |
| [flowtyone/flowty-realtime-lcm-canvas](https://github.com/flowtyone/flowty-realtime-lcm-canvas) | [`README.md`](https://github.com/flowtyone/flowty-realtime-lcm-canvas/blob/b3c20a1a8a19159949510f1266a9a4cb89a4cd7c/README.md) · b3c20a1a | [GPL-3.0](https://github.com/flowtyone/flowty-realtime-lcm-canvas/blob/b3c20a1a8a19159949510f1266a9a4cb89a4cd7c/LICENSE) | LCM drawing demo, GPL comparison |
| [leeguandong/sd_webui_realtime_lcm_canvas](https://github.com/leeguandong/sd_webui_realtime_lcm_canvas) | [`README.md`](https://github.com/leeguandong/sd_webui_realtime_lcm_canvas/blob/c31547779283312c66b1e65b453fb56e063543a0/README.md) · c3154777 | Unclassified | Unlicensed extension, discovery only |
| [tldraw/draw-fast](https://github.com/tldraw/draw-fast) | [`src`](https://github.com/tldraw/draw-fast/tree/a01ff52b5e466e0da7063cdcc25d5270fec7ec38/src) · a01ff52b | [Review terms](https://github.com/tldraw/draw-fast/blob/a01ff52b5e466e0da7063cdcc25d5270fec7ec38/LICENSE.md) | Drawing demo, check license before reuse |
| [invoke-ai/InvokeAI](https://github.com/invoke-ai/InvokeAI) | [`invokeai/frontend`](https://github.com/invoke-ai/InvokeAI/tree/df7f1978bba15136de2276bec8bc31a6d60906fc/invokeai/frontend) · df7f1978 | [Apache-2.0](https://github.com/invoke-ai/InvokeAI/blob/df7f1978bba15136de2276bec8bc31a6d60906fc/LICENSE) | Inpainting canvas and model controls |
| [Azornes/Comfyui-LayerForge](https://github.com/Azornes/Comfyui-LayerForge) | [`example_workflows`](https://github.com/Azornes/Comfyui-LayerForge/tree/3f533859804219055015be66f5fd46f027419fa3/example_workflows) · 3f533859 | [MIT](https://github.com/Azornes/Comfyui-LayerForge/blob/3f533859804219055015be66f5fd46f027419fa3/LICENSE) | Layered editing and graph handoff |
| [Acly/krita-ai-diffusion](https://github.com/Acly/krita-ai-diffusion) | [`ai_diffusion`](https://github.com/Acly/krita-ai-diffusion/tree/6e10e5bbc7dcd99b543c83a4075641dbeb0b62b4/ai_diffusion) · 6e10e5bb | [GPL-3.0](https://github.com/Acly/krita-ai-diffusion/blob/6e10e5bbc7dcd99b543c83a4075641dbeb0b62b4/LICENSE) | Painting integration reference, GPL |
| [fabricjs/fabric.js](https://github.com/fabricjs/fabric.js) | [`lib`](https://github.com/fabricjs/fabric.js/tree/1aa52bfea98f0b1c2b5f758c42269dd6bc8be009/lib) · 1aa52bfe | [MIT](https://github.com/fabricjs/fabric.js/blob/1aa52bfea98f0b1c2b5f758c42269dd6bc8be009/LICENSE) | Canvas objects and SVG handling |
| [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | [`packages`](https://github.com/excalidraw/excalidraw/tree/65d0ecd9010eb5aaba3e504ca7c5bf851e36489e/packages) · 65d0ecd9 | [MIT](https://github.com/excalidraw/excalidraw/blob/65d0ecd9010eb5aaba3e504ca7c5bf851e36489e/LICENSE) | Sketching and multi-select reference |
| [visioncortex/vtracer](https://github.com/visioncortex/vtracer) | [`webapp`](https://github.com/visioncortex/vtracer/tree/959f15608d97d00c088ff2492d50227800f97d12/webapp) · 959f1560 | [MIT](https://github.com/visioncortex/vtracer/blob/959f15608d97d00c088ff2492d50227800f97d12/LICENSE) | Bitmap to SVG workflow |
| [XPixelGroup/BasicSR](https://github.com/XPixelGroup/BasicSR) | [`basicsr`](https://github.com/XPixelGroup/BasicSR/tree/8d56e3a045f9fb3e1d8872f92ee4a4f07f886b0a/basicsr) · 8d56e3a0 | [Apache-2.0](https://github.com/XPixelGroup/BasicSR/blob/8d56e3a045f9fb3e1d8872f92ee4a4f07f886b0a/LICENSE.txt) | Restoration training and evaluation |
| [bmaltais/kohya_ss](https://github.com/bmaltais/kohya_ss) | [`kohya_gui`](https://github.com/bmaltais/kohya_ss/tree/84a9724bc454a24b6b3111239e8ce891e59bb902/kohya_gui) · 84a9724b | [Apache-2.0](https://github.com/bmaltais/kohya_ss/blob/84a9724bc454a24b6b3111239e8ce891e59bb902/LICENSE.md) | Training form and parameter presets |
| [cocktailpeanut/fluxgym](https://github.com/cocktailpeanut/fluxgym) | [`README.md`](https://github.com/cocktailpeanut/fluxgym/blob/0667073462fc226f2bf09c7d20b9eb99401de188/README.md) · 06670734 | [MIT](https://github.com/cocktailpeanut/fluxgym/blob/0667073462fc226f2bf09c7d20b9eb99401de188/LICENSE) | Simplified LoRA setup comparison |
| [megvii-research/NAFNet](https://github.com/megvii-research/NAFNet) | [`readme.md`](https://github.com/megvii-research/NAFNet/blob/2b4af71ebe098a92a75910c233a3965a3e93ede4/readme.md) · 2b4af71e | [Review terms](https://github.com/megvii-research/NAFNet/blob/2b4af71ebe098a92a75910c233a3965a3e93ede4/LICENSE) | Restoration benchmark candidate |

### Studio shell and playback

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [BeatAPI/BeatDesign](https://github.com/BeatAPI/BeatDesign) | [`src`](https://github.com/BeatAPI/BeatDesign/tree/174e652451a3533c20462acb7380008428670ff6/src) · 174e6524 | [Apache-2.0](https://github.com/BeatAPI/BeatDesign/blob/174e652451a3533c20462acb7380008428670ff6/LICENSE) | Linked canvas and timeline reference |
| [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) | [`apps`](https://github.com/OpenCut-app/OpenCut/tree/e668010778568641babef2cc40be4703ae6916d6/apps) · e6680107 | [MIT](https://github.com/OpenCut-app/OpenCut/blob/e668010778568641babef2cc40be4703ae6916d6/LICENSE) | Browser editing and export comparison |
| [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) | [`src`](https://github.com/Vanilagy/mediabunny/tree/b9841632e89f9258e7d54039c18d239767e627ea/src) · b9841632 | [MPL-2.0](https://github.com/Vanilagy/mediabunny/blob/b9841632e89f9258e7d54039c18d239767e627ea/LICENSE) | Browser demux and mux, review MPL-covered files |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | [`packages`](https://github.com/heygen-com/hyperframes/tree/e3234d152f73953a1b285dc2ac931201b53ca0e0/packages) · e3234d15 | [Apache-2.0](https://github.com/heygen-com/hyperframes/blob/e3234d152f73953a1b285dc2ac931201b53ca0e0/LICENSE) | HTML motion composition and rendering |
| [yjs/yjs](https://github.com/yjs/yjs) | [`src`](https://github.com/yjs/yjs/tree/6f37fde1837f6c6957df155b640165abf00ea456/src) · 6f37fde1 | [MIT](https://github.com/yjs/yjs/blob/6f37fde1837f6c6957df155b640165abf00ea456/LICENSE) | Shared document state for collaborative editing |
| [yjs/y-websocket](https://github.com/yjs/y-websocket) | [`src`](https://github.com/yjs/y-websocket/tree/c20c7425ef24f25bd4e15490546a009912c83fb2/src) · c20c7425 | [MIT](https://github.com/yjs/y-websocket/blob/c20c7425ef24f25bd4e15490546a009912c83fb2/LICENSE) | WebSocket transport for shared edits |
| [TanStack/query](https://github.com/TanStack/query) | [`packages`](https://github.com/TanStack/query/tree/d0cf9899ee45d7f0850ef4b8cd65901e695196b6/packages) · d0cf9899 | [MIT](https://github.com/TanStack/query/blob/d0cf9899ee45d7f0850ef4b8cd65901e695196b6/LICENSE) | Async state and polling |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | [`packages`](https://github.com/radix-ui/primitives/tree/908134eaca6e6c7cf2376b20729ae8a218c72600/packages) · 908134ea | [MIT](https://github.com/radix-ui/primitives/blob/908134eaca6e6c7cf2376b20729ae8a218c72600/LICENSE) | Accessible dialogs, menus and controls |
| [i18next/i18next](https://github.com/i18next/i18next) | [`src`](https://github.com/i18next/i18next/tree/979d0bd334acaab6d355d2415ce5cb78e0444367/src) · 979d0bd3 | [MIT](https://github.com/i18next/i18next/blob/979d0bd334acaab6d355d2415ce5cb78e0444367/LICENSE) | Translated interface and locale switching |
| [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | [`packages`](https://github.com/huggingface/transformers.js/tree/4b52543163876c0d3728e9655e1378f8cebbc230/packages) · 4b525431 | [Apache-2.0](https://github.com/huggingface/transformers.js/blob/4b52543163876c0d3728e9655e1378f8cebbc230/LICENSE) | Browser transformer inference |
| [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | [`js`](https://github.com/microsoft/onnxruntime/tree/ab4fade32988b80f1dd5ad20244dd31106227566/js) · ab4fade3 | [MIT](https://github.com/microsoft/onnxruntime/blob/ab4fade32988b80f1dd5ad20244dd31106227566/LICENSE) | ONNX browser and local inference |

### Studio integrations

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [raph651/open-source-canvas](https://github.com/raph651/open-source-canvas) | [`workflows`](https://github.com/raph651/open-source-canvas/tree/b05811817c850da62f5494d4ee682c3c759990ea/workflows) · b0581181 | [MIT](https://github.com/raph651/open-source-canvas/blob/b05811817c850da62f5494d4ee682c3c759990ea/LICENSE) | Canvas to ComfyUI handoff |
| [clawnify/OpenStudio](https://github.com/clawnify/OpenStudio) | [`src`](https://github.com/clawnify/OpenStudio/tree/d871405c5827c37986274830566d584c9a3f0607/src) · d871405c | [MIT](https://github.com/clawnify/OpenStudio/blob/d871405c5827c37986274830566d584c9a3f0607/LICENSE) | Node studio and provider interaction |
| [reflow-automations/reflow-studio-oss](https://github.com/reflow-automations/reflow-studio-oss) | [`packages`](https://github.com/reflow-automations/reflow-studio-oss/tree/40a7182e75850174850536777c1ff7e834e50a4a/packages) · 40a7182e | [MIT](https://github.com/reflow-automations/reflow-studio-oss/blob/40a7182e75850174850536777c1ff7e834e50a4a/LICENSE) | Model descriptors and studio integration |
| [neuregex/freefield](https://github.com/neuregex/freefield) | [`packs`](https://github.com/neuregex/freefield/tree/5d5545fa9cf3d77eaf7403250b759245873f2b04/packs) · 5d5545fa | [MIT](https://github.com/neuregex/freefield/blob/5d5545fa9cf3d77eaf7403250b759245873f2b04/LICENSE) | ComfyUI model packs |
| [dougliell/Cheapsfield](https://github.com/dougliell/Cheapsfield) | [`engine`](https://github.com/dougliell/Cheapsfield/tree/1da9cddb947653684bdd366afe2bb10c9d48077e/engine) · 1da9cddb | [Apache-2.0](https://github.com/dougliell/Cheapsfield/blob/1da9cddb947653684bdd366afe2bb10c9d48077e/LICENSE) | Local generation and workflow handling |
| [sczhou/ProPainter](https://github.com/sczhou/ProPainter) | [`README.md`](https://github.com/sczhou/ProPainter/blob/326782529a63d997cab80ab21439b92ed422b3d3/README.md) · 32678252 | [Noncommercial](https://github.com/sczhou/ProPainter/blob/326782529a63d997cab80ab21439b92ed422b3d3/LICENSE) | Video inpainting comparison, noncommercial only |

### Connection and file handling

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [googlecolab/google-colab-cli](https://github.com/googlecolab/google-colab-cli) | [`docs`](https://github.com/googlecolab/google-colab-cli/tree/8ba63ff1702dc15a7ac47bf68d187ca826f1d9b7/docs) · 8ba63ff1 | [Apache-2.0](https://github.com/googlecolab/google-colab-cli/blob/8ba63ff1702dc15a7ac47bf68d187ca826f1d9b7/LICENSE) | Google CLI for bounded remote jobs and file exchange, subject to plan restrictions |
| [replicate/replicate-javascript](https://github.com/replicate/replicate-javascript) | [`index.d.ts`](https://github.com/replicate/replicate-javascript/blob/2fd6f3944f5e252f2eb7cd4e9e5416786b9c4861/index.d.ts) · 2fd6f394 | [Apache-2.0](https://github.com/replicate/replicate-javascript/blob/2fd6f3944f5e252f2eb7cd4e9e5416786b9c4861/LICENSE) | Replicate prediction types and status handling |
| [101arrowz/fflate](https://github.com/101arrowz/fflate) | [`src`](https://github.com/101arrowz/fflate/tree/cdd3dcc97a2441145b8195fdf11119e9275e95c4/src) · cdd3dcc9 | [MIT](https://github.com/101arrowz/fflate/blob/cdd3dcc97a2441145b8195fdf11119e9275e95c4/LICENSE) | Project archive import and export |
| [rjsf-team/react-jsonschema-form](https://github.com/rjsf-team/react-jsonschema-form) | [`packages`](https://github.com/rjsf-team/react-jsonschema-form/tree/4f0e9df16e51e211bd14eadb97dd57d85211b4f4/packages) · 4f0e9df1 | [Apache-2.0](https://github.com/rjsf-team/react-jsonschema-form/blob/4f0e9df16e51e211bd14eadb97dd57d85211b4f4/LICENSE.md) | Model-specific forms from schema |

### Creative add-ons

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [hkchengrex/MMAudio](https://github.com/hkchengrex/MMAudio) | [`mmaudio`](https://github.com/hkchengrex/MMAudio/tree/974010a026c731054592d8f777218bd9d85a6c24/mmaudio) · 974010a0 | [MIT](https://github.com/hkchengrex/MMAudio/blob/974010a026c731054592d8f777218bd9d85a6c24/LICENSE) | Synchronize effects to action, check the model license |
| [lllyasviel/IC-Light](https://github.com/lllyasviel/IC-Light) | [`gradio_demo.py`](https://github.com/lllyasviel/IC-Light/blob/bcf3f29ca85be8a4686215f477b546f5030be8b7/gradio_demo.py) · bcf3f29c | [Apache-2.0](https://github.com/lllyasviel/IC-Light/blob/bcf3f29ca85be8a4686215f477b546f5030be8b7/LICENSE) | Relighting demo and input controls |
| [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | [`app.py`](https://github.com/microsoft/TRELLIS.2/blob/75fbf0183001ed9876c8dbb35de6b68552ee08bd/app.py) · 75fbf018 | [MIT](https://github.com/microsoft/TRELLIS.2/blob/75fbf0183001ed9876c8dbb35de6b68552ee08bd/LICENSE) | Image-to-3D app, check auxiliary weights |
| [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) | [`addon.py`](https://github.com/ahujasid/mcp-for-blender/blob/ed60f22a78d1a30e57178622092dcb6bda0fa9e6/addon.py) · ed60f22a | [GPL-3.0](https://github.com/ahujasid/mcp-for-blender/blob/ed60f22a78d1a30e57178622092dcb6bda0fa9e6/LICENSE) | Blender integration, separate GPL review |
| [colyseus/colyseus](https://github.com/colyseus/colyseus) | [`packages`](https://github.com/colyseus/colyseus/tree/60def283c67fdb77303df287b91acc2253a5505c/packages) · 60def283 | [MIT](https://github.com/colyseus/colyseus/blob/60def283c67fdb77303df287b91acc2253a5505c/LICENSE) | Realtime room state and presence |

### Plugin and agent entry points

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [AdobeDocs/uxp-photoshop-plugin-samples](https://github.com/AdobeDocs/uxp-photoshop-plugin-samples) | [`desktop-helper-sample`](https://github.com/AdobeDocs/uxp-photoshop-plugin-samples/tree/d937f1a36f3a2149a92c3f5af56181a3caaae036/desktop-helper-sample) · d937f1a3 | [MIT](https://github.com/AdobeDocs/uxp-photoshop-plugin-samples/blob/d937f1a36f3a2149a92c3f5af56181a3caaae036/LICENSE) | Desktop integration sample |
| [figma/plugin-samples](https://github.com/figma/plugin-samples) | [`README.md`](https://github.com/figma/plugin-samples/blob/03131bef561eb25ee2b704e3b39e40acc70330e0/README.md) · 03131bef | [MIT](https://github.com/figma/plugin-samples/blob/03131bef561eb25ee2b704e3b39e40acc70330e0/LICENSE.md) | Figma plugin patterns |
| [GoogleChrome/chrome-extensions-samples](https://github.com/GoogleChrome/chrome-extensions-samples) | [`api-samples`](https://github.com/GoogleChrome/chrome-extensions-samples/tree/3827e62874a01562499421c457441dfaaf9b9edc/api-samples) · 3827e628 | [Apache-2.0](https://github.com/GoogleChrome/chrome-extensions-samples/blob/3827e62874a01562499421c457441dfaaf9b9edc/LICENSE) | Browser capture and extension APIs |
| [krea-ai/skills](https://github.com/krea-ai/skills) | [`krea-generate`](https://github.com/krea-ai/skills/tree/988f5ae4f29346270b8dbfa8b32ffba2a377cc5a/krea-generate) · 988f5ae4 | [MIT](https://github.com/krea-ai/skills/blob/988f5ae4f29346270b8dbfa8b32ffba2a377cc5a/LICENSE) | First-party agent instructions, depends on credentials |
| [mcneel/rhino-developer-samples](https://github.com/mcneel/rhino-developer-samples) | [`grasshopper`](https://github.com/mcneel/rhino-developer-samples/tree/f40636578ad46558c8241b3d6ac65323ff31a757/grasshopper) · f4063657 | [Review terms](https://github.com/mcneel/rhino-developer-samples/blob/f40636578ad46558c8241b3d6ac65323ff31a757/License.md) | CAD integration samples |
| [rojo-rbx/rojo](https://github.com/rojo-rbx/rojo) | [`src`](https://github.com/rojo-rbx/rojo/tree/8c3278c45d8f7e96062fcd5fd69d686ab258a739/src) · 8c3278c4 | [MPL-2.0](https://github.com/rojo-rbx/rojo/blob/8c3278c45d8f7e96062fcd5fd69d686ab258a739/LICENSE.txt) | Project synchronization with Roblox Studio |
| [slackapi/bolt-js](https://github.com/slackapi/bolt-js) | [`docs`](https://github.com/slackapi/bolt-js/tree/29f6845b0c90887b1695cd6f6c41d4ad30745555/docs) · 29f6845b | [MIT](https://github.com/slackapi/bolt-js/blob/29f6845b0c90887b1695cd6f6c41d4ad30745555/LICENSE) | Bot events, user interactions and workspace routing |

## Search coverage

These 16 queries returned 449 distinct names combined. The search sampled up to 50 repositories per query, ordered by stars. The four studies together used 48 queries. Counts overlap across products. Search results include irrelevant matches, forks and the launch repos themselves. Direct checks of upstream projects, product documentation and references from this workspace supplemented the search. Only selected candidates appear above. No third-party project was installed or benchmarked for this inventory.

| GitHub repository search | Results sampled |
|---|---:|
| ["krea alternative"](https://github.com/search?type=repositories&q=%22krea%20alternative%22&s=stars&o=desc) | 4 |
| ["krea clone"](https://github.com/search?type=repositories&q=%22krea%20clone%22&s=stars&o=desc) | 50 |
| [realtime diffusion canvas](https://github.com/search?type=repositories&q=realtime%20diffusion%20canvas&s=stars&o=desc) | 4 |
| [realtime drawing stable diffusion](https://github.com/search?type=repositories&q=realtime%20drawing%20stable%20diffusion&s=stars&o=desc) | 0 |
| [AI canvas workflow editor](https://github.com/search?type=repositories&q=AI%20canvas%20workflow%20editor&s=stars&o=desc) | 25 |
| [lora training UI](https://github.com/search?type=repositories&q=lora%20training%20UI&s=stars&o=desc) | 50 |
| [video upscaling AI](https://github.com/search?type=repositories&q=video%20upscaling%20AI&s=stars&o=desc) | 50 |
| [realtime image generation webgpu](https://github.com/search?type=repositories&q=realtime%20image%20generation%20webgpu&s=stars&o=desc) | 0 |
| ["krea.ai" in:readme canvas realtime diffusion](https://github.com/search?type=repositories&q=%22krea.ai%22%20in%3Areadme%20canvas%20realtime%20diffusion&s=stars&o=desc) | 24 |
| [sketch to image realtime](https://github.com/search?type=repositories&q=sketch%20to%20image%20realtime&s=stars&o=desc) | 6 |
| [diffusion streaming pipeline](https://github.com/search?type=repositories&q=diffusion%20streaming%20pipeline&s=stars&o=desc) | 8 |
| [AI image editor inpainting](https://github.com/search?type=repositories&q=AI%20image%20editor%20inpainting&s=stars&o=desc) | 42 |
| [AI workflow node editor](https://github.com/search?type=repositories&q=AI%20workflow%20node%20editor&s=stars&o=desc) | 50 |
| [image to 3D reconstruction](https://github.com/search?type=repositories&q=image%20to%203D%20reconstruction&s=stars&o=desc) | 50 |
| [image vectorization](https://github.com/search?type=repositories&q=image%20vectorization&s=stars&o=desc) | 50 |
| [LoRA training diffusion](https://github.com/search?type=repositories&q=LoRA%20training%20diffusion&s=stars&o=desc) | 50 |

## Public surface index

Grouped links come from the vendor’s public documentation or sitemap. Labels use the URL paths, so similarly named models and operations can be distinguished by destination. Each section links back to its discovery index. These are inspection targets, including operations, variants and support pages. A link alone does not establish a separate screen, available model weights, or successful execution.

### Overview

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [model apis.txt](https://www.krea.ai/docs/_llms/en/model-apis.txt)

### Documentation Home

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [docs/index](https://www.krea.ai/docs/index.md)

### User Guide · Overview

[Source index](https://www.krea.ai/docs/llms.txt) · 2 links

- [user guide/index](https://www.krea.ai/docs/user-guide/index.md) · [what is krea](https://www.krea.ai/docs/user-guide/get-started/what-is-krea.md)

### User Guide · Creative Tools

[Source index](https://www.krea.ai/docs/llms.txt) · 13 links

- [krea image](https://www.krea.ai/docs/user-guide/features/krea-image.md) · [video](https://www.krea.ai/docs/user-guide/features/video.md) · [seedance studio](https://www.krea.ai/docs/user-guide/features/seedance-studio.md) · [elements](https://www.krea.ai/docs/user-guide/features/elements.md) · [realtime](https://www.krea.ai/docs/user-guide/features/realtime.md) · [enhancer](https://www.krea.ai/docs/user-guide/features/enhancer.md)
- [edit](https://www.krea.ai/docs/user-guide/features/edit.md) · [training](https://www.krea.ai/docs/user-guide/features/training.md) · [style training guide](https://www.krea.ai/docs/user-guide/features/style-training-guide.md) · [audio](https://www.krea.ai/docs/user-guide/features/audio.md) · [3d](https://www.krea.ai/docs/user-guide/features/3d.md) · [nodes](https://www.krea.ai/docs/user-guide/features/nodes.md)
- [teams](https://www.krea.ai/docs/user-guide/features/teams.md)

### User Guide · Krea Agent

[Source index](https://www.krea.ai/docs/llms.txt) · 3 links

- [agent/overview](https://www.krea.ai/docs/user-guide/agent/overview.md) · [context library and skills](https://www.krea.ai/docs/user-guide/agent/context-library-and-skills.md) · [plans and credits](https://www.krea.ai/docs/user-guide/agent/plans-and-credits.md)

### User Guide · Krea Bots

[Source index](https://www.krea.ai/docs/llms.txt) · 3 links

- [bots/overview](https://www.krea.ai/docs/user-guide/bots/overview.md) · [plans and credits](https://www.krea.ai/docs/user-guide/bots/plans-and-credits.md) · [enterprise](https://www.krea.ai/docs/user-guide/bots/enterprise.md)

### User Guide · AI Models

[Source index](https://www.krea.ai/docs/llms.txt) · 16 links

- [model overview](https://www.krea.ai/docs/user-guide/features/model-overview.md) · [krea 3](https://www.krea.ai/docs/user-guide/features/krea-3.md) · [krea 2](https://www.krea.ai/docs/user-guide/features/krea-2.md) · [krea 2 turbo](https://www.krea.ai/docs/user-guide/features/krea-2-turbo.md) · [qwen2512](https://www.krea.ai/docs/user-guide/features/qwen2512.md) · [flux](https://www.krea.ai/docs/user-guide/features/flux.md)
- [nano banana](https://www.krea.ai/docs/user-guide/features/nano-banana.md) · [nano banana pro](https://www.krea.ai/docs/user-guide/features/nano-banana-pro.md) · [nano banana 2](https://www.krea.ai/docs/user-guide/features/nano-banana-2.md) · [chat gpt 1 5](https://www.krea.ai/docs/user-guide/features/chat-gpt-1-5.md) · [seedream 5 lite](https://www.krea.ai/docs/user-guide/features/seedream-5-lite.md) · [z image](https://www.krea.ai/docs/user-guide/features/z-image.md)
- [imagen4](https://www.krea.ai/docs/user-guide/features/imagen4.md) · [ideogram](https://www.krea.ai/docs/user-guide/features/ideogram.md) · [runway](https://www.krea.ai/docs/user-guide/features/runway.md) · [veo3](https://www.krea.ai/docs/user-guide/features/veo3.md)

### User Guide · Offboarding

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [workspace handoff](https://www.krea.ai/docs/user-guide/offboarding/workspace-handoff.md)

### Developers · Getting Started

[Source index](https://www.krea.ai/docs/llms.txt) · 5 links

- [introduction](https://www.krea.ai/docs/developers/introduction.md) · [mcp](https://www.krea.ai/docs/developers/mcp.md) · [agent](https://www.krea.ai/docs/developers/agent.md) · [bots](https://www.krea.ai/docs/developers/bots.md) · [api keys and billing](https://www.krea.ai/docs/developers/api-keys-and-billing.md)

### Developers · Seedance

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [seedance](https://www.krea.ai/docs/developers/seedance.md)

### Developers · Krea 3

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [krea 3/overview](https://www.krea.ai/docs/developers/krea-3/overview.md)

### Developers · Krea 2

[Source index](https://www.krea.ai/docs/llms.txt) · 4 links

- [krea 2/overview](https://www.krea.ai/docs/developers/krea-2/overview.md) · [style transfer](https://www.krea.ai/docs/developers/krea-2/style-transfer.md) · [moodboards](https://www.krea.ai/docs/developers/krea-2/moodboards.md) · [generative sliders](https://www.krea.ai/docs/developers/krea-2/generative-sliders.md)

### Developers · Core Concepts

[Source index](https://www.krea.ai/docs/llms.txt) · 6 links

- [job lifecycle](https://www.krea.ai/docs/developers/job-lifecycle.md) · [webhooks](https://www.krea.ai/docs/developers/webhooks.md) · [rate limits](https://www.krea.ai/docs/developers/rate-limits.md) · [errors and debugging](https://www.krea.ai/docs/developers/errors-and-debugging.md) · [deprecations](https://www.krea.ai/docs/developers/deprecations.md) · [zdr](https://www.krea.ai/docs/developers/zdr.md)

### Developers · Code Examples

[Source index](https://www.krea.ai/docs/llms.txt) · 4 links

- [text to image](https://www.krea.ai/docs/developers/examples/text-to-image.md) · [image to image](https://www.krea.ai/docs/developers/examples/image-to-image.md) · [text to video](https://www.krea.ai/docs/developers/examples/text-to-video.md) · [image to video](https://www.krea.ai/docs/developers/examples/image-to-video.md)

### Developers · Tutorials

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [train image style](https://www.krea.ai/docs/developers/tutorials/train-image-style.md)

### Help & Support · Organization Management

[Source index](https://www.krea.ai/docs/llms.txt) · 4 links

- [organizations](https://www.krea.ai/docs/user-guide/help-and-support/organizations.md) · [organization management](https://www.krea.ai/docs/user-guide/help-and-support/organization-management.md) · [model access controls](https://www.krea.ai/docs/user-guide/help-and-support/model-access-controls.md) · [postpaid invoicing](https://www.krea.ai/docs/user-guide/help-and-support/postpaid-invoicing.md)

### Help & Support · Help and Support

[Source index](https://www.krea.ai/docs/llms.txt) · 7 links

- [domain verification](https://www.krea.ai/docs/user-guide/help-and-support/domain-verification.md) · [saml sso setup](https://www.krea.ai/docs/user-guide/help-and-support/saml-sso-setup.md) · [scim provisioning](https://www.krea.ai/docs/user-guide/help-and-support/scim-provisioning.md) · [manage subscriptions](https://www.krea.ai/docs/user-guide/help-and-support/manage-subscriptions.md) · [compute units](https://www.krea.ai/docs/user-guide/help-and-support/compute-units.md) · [refunds and billing](https://www.krea.ai/docs/user-guide/help-and-support/refunds-and-billing.md)
- [report open source usage](https://www.krea.ai/docs/user-guide/help-and-support/report-open-source-usage.md)

### Changelog

[Source index](https://www.krea.ai/docs/llms.txt) · 1 links

- [changelog](https://www.krea.ai/docs/changelog.md)

### Model APIs · Getting Started

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 2 links

- [introduction](https://www.krea.ai/docs/api-reference/introduction.md) · [postman](https://www.krea.ai/docs/api-reference/postman.md)

### Model APIs · General

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 3 links

- [list jobs](https://www.krea.ai/docs/api-reference/general/list-jobs.md) · [get a job by id](https://www.krea.ai/docs/api-reference/general/get-a-job-by-id.md) · [delete a job by id](https://www.krea.ai/docs/api-reference/general/delete-a-job-by-id.md)

### Model APIs · Krea

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 4 links

- [krea 2 medium](https://www.krea.ai/docs/api-reference/krea/krea-2-medium.md) · [krea 2 large](https://www.krea.ai/docs/api-reference/krea/krea-2-large.md) · [krea 2 turbo](https://www.krea.ai/docs/api-reference/krea/krea-2-turbo.md) · [krea 3](https://www.krea.ai/docs/api-reference/krea/krea-3.md)

### Model APIs · Agent

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 4 links

- [send agent message](https://www.krea.ai/docs/api-reference/agent/send-agent-message.md) · [get agent session](https://www.krea.ai/docs/api-reference/agent/get-agent-session.md) · [wait for agent session](https://www.krea.ai/docs/api-reference/agent/wait-for-agent-session.md) · [list custom agents](https://www.krea.ai/docs/api-reference/agent/list-custom-agents.md)

### Model APIs · Bots

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 14 links

- [list bots](https://www.krea.ai/docs/api-reference/bots/list-bots.md) · [get bot](https://www.krea.ai/docs/api-reference/bots/get-bot.md) · [list bot chats](https://www.krea.ai/docs/api-reference/bots/list-bot-chats.md) · [start bot chat](https://www.krea.ai/docs/api-reference/bots/start-bot-chat.md) · [get bot chat](https://www.krea.ai/docs/api-reference/bots/get-bot-chat.md) · [delete bot chat](https://www.krea.ai/docs/api-reference/bots/delete-bot-chat.md)
- [read new bot chat messages](https://www.krea.ai/docs/api-reference/bots/read-new-bot-chat-messages.md) · [send bot chat message](https://www.krea.ai/docs/api-reference/bots/send-bot-chat-message.md) · [add bot chat members](https://www.krea.ai/docs/api-reference/bots/add-bot-chat-members.md) · [remove bot chat member](https://www.krea.ai/docs/api-reference/bots/remove-bot-chat-member.md) · [remove bot from chat](https://www.krea.ai/docs/api-reference/bots/remove-bot-from-chat.md) · [answer bot question](https://www.krea.ai/docs/api-reference/bots/answer-bot-question.md)
- [stop bot chat](https://www.krea.ai/docs/api-reference/bots/stop-bot-chat.md) · [retry bot chat](https://www.krea.ai/docs/api-reference/bots/retry-bot-chat.md)

### Model APIs · Files

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 3 links

- [upload a private file](https://www.krea.ai/docs/api-reference/files/upload-a-private-file.md) · [delete a private file](https://www.krea.ai/docs/api-reference/files/delete-a-private-file.md) · [download a private file](https://www.krea.ai/docs/api-reference/files/download-a-private-file.md)

### Model APIs · Usage

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 1 links

- [list workspace usage](https://www.krea.ai/docs/api-reference/usage/list-workspace-usage.md)

### Model APIs · Assets

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 4 links

- [list assets](https://www.krea.ai/docs/api-reference/assets/list-assets.md) · [upload an asset](https://www.krea.ai/docs/api-reference/assets/upload-an-asset.md) · [get an asset](https://www.krea.ai/docs/api-reference/assets/get-an-asset.md) · [delete an asset](https://www.krea.ai/docs/api-reference/assets/delete-an-asset.md)

### Model APIs · Styles

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 7 links

- [train a custom style lora](https://www.krea.ai/docs/api-reference/styles/train-a-custom-style-lora.md) · [search styles](https://www.krea.ai/docs/api-reference/styles/search-styles.md) · [get a single style by id](https://www.krea.ai/docs/api-reference/styles/get-a-single-style-by-id.md) · [update a style](https://www.krea.ai/docs/api-reference/styles/update-a-style.md) · [get a shareable link for a style](https://www.krea.ai/docs/api-reference/styles/get-a-shareable-link-for-a-style.md) · [share a style with your workspace](https://www.krea.ai/docs/api-reference/styles/share-a-style-with-your-workspace.md)
- [remove a style from your workspace](https://www.krea.ai/docs/api-reference/styles/remove-a-style-from-your-workspace.md)

### Model APIs · Node Apps

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 4 links

- [list runnable node apps](https://www.krea.ai/docs/api-reference/node-apps/list-runnable-node-apps.md) · [list runnable node app versions](https://www.krea.ai/docs/api-reference/node-apps/list-runnable-node-app-versions.md) · [get a node app by version id](https://www.krea.ai/docs/api-reference/node-apps/get-a-node-app-by-version-id.md) · [execute a node app](https://www.krea.ai/docs/api-reference/node-apps/execute-a-node-app.md)

### Model APIs · Utilities

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 1 links

- [export a 3d model](https://www.krea.ai/docs/api-reference/utilities/export-a-3d-model.md)

### Model APIs · Image

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 46 links

- [ideogram 45](https://www.krea.ai/docs/api-reference/image/ideogram-45.md) · [ideogram 46](https://www.krea.ai/docs/api-reference/image/ideogram-46.md) · [nano banana 3 layers](https://www.krea.ai/docs/api-reference/image/nano-banana-3-layers.md) · [flux1 dev](https://www.krea.ai/docs/api-reference/image/flux1-dev.md) · [flux kontext dev](https://www.krea.ai/docs/api-reference/image/flux-kontext-dev.md) · [nano banana pro](https://www.krea.ai/docs/api-reference/image/nano-banana-pro.md)
- [nano banana 2](https://www.krea.ai/docs/api-reference/image/nano-banana-2.md) · [nano banana 21](https://www.krea.ai/docs/api-reference/image/nano-banana-21.md) · [nano banana 3](https://www.krea.ai/docs/api-reference/image/nano-banana-3.md) · [nano banana 2 lite](https://www.krea.ai/docs/api-reference/image/nano-banana-2-lite.md) · [nano banana](https://www.krea.ai/docs/api-reference/image/nano-banana.md) · [flux 11 pro](https://www.krea.ai/docs/api-reference/image/flux-11-pro.md)
- [flux 11 pro ultra](https://www.krea.ai/docs/api-reference/image/flux-11-pro-ultra.md) · [ideogram 30](https://www.krea.ai/docs/api-reference/image/ideogram-30.md) · [runway gen 4 image](https://www.krea.ai/docs/api-reference/image/runway-gen-4-image.md) · [chatgpt 2](https://www.krea.ai/docs/api-reference/image/chatgpt-2.md) · [gpt image 25 flare](https://www.krea.ai/docs/api-reference/image/gpt-image-25-flare.md) · [gpt image 25 sunburst](https://www.krea.ai/docs/api-reference/image/gpt-image-25-sunburst.md)
- [gpt image 26 flare](https://www.krea.ai/docs/api-reference/image/gpt-image-26-flare.md) · [gpt image 26 sunburst](https://www.krea.ai/docs/api-reference/image/gpt-image-26-sunburst.md) · [grok imagine 20](https://www.krea.ai/docs/api-reference/image/grok-imagine-20.md) · [grok imagine 20 1](https://www.krea.ai/docs/api-reference/image/grok-imagine-20-1.md) · [muse image](https://www.krea.ai/docs/api-reference/image/muse-image.md) · [muse image 2](https://www.krea.ai/docs/api-reference/image/muse-image-2.md)
- [muse image 2 1](https://www.krea.ai/docs/api-reference/image/muse-image-2-1.md) · [qwen image 3](https://www.krea.ai/docs/api-reference/image/qwen-image-3.md) · [qwen image 21](https://www.krea.ai/docs/api-reference/image/qwen-image-21.md) · [luma uni 1](https://www.krea.ai/docs/api-reference/image/luma-uni-1.md) · [recraft v41 flash](https://www.krea.ai/docs/api-reference/image/recraft-v41-flash.md) · [recraft v41 flash v2](https://www.krea.ai/docs/api-reference/image/recraft-v41-flash-v2.md)
- [seedream 4](https://www.krea.ai/docs/api-reference/image/seedream-4.md) · [seedream 45](https://www.krea.ai/docs/api-reference/image/seedream-45.md) · [seedream 5 lite](https://www.krea.ai/docs/api-reference/image/seedream-5-lite.md) · [seedream 5 pro](https://www.krea.ai/docs/api-reference/image/seedream-5-pro.md) · [flux 31 image](https://www.krea.ai/docs/api-reference/image/flux-31-image.md) · [flux 31 image fast](https://www.krea.ai/docs/api-reference/image/flux-31-image-fast.md)
- [kling image 40](https://www.krea.ai/docs/api-reference/image/kling-image-40.md) · [seedream 55](https://www.krea.ai/docs/api-reference/image/seedream-55.md) · [qwen image 2512](https://www.krea.ai/docs/api-reference/image/qwen-image-2512.md) · [z image](https://www.krea.ai/docs/api-reference/image/z-image.md) · [ideogram 45 precise](https://www.krea.ai/docs/api-reference/image/ideogram-45-precise.md) · [ideogram 46 precise](https://www.krea.ai/docs/api-reference/image/ideogram-46-precise.md)
- [ideogram 46 layerize](https://www.krea.ai/docs/api-reference/image/ideogram-46-layerize.md) · [seededit](https://www.krea.ai/docs/api-reference/image/seededit.md) · [birefnet v2 remove background](https://www.krea.ai/docs/api-reference/image/birefnet-v2-remove-background.md) · [photoroom remove background](https://www.krea.ai/docs/api-reference/image/photoroom-remove-background.md)

### Model APIs · Image Enhance

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 8 links

- [krea enhance](https://www.krea.ai/docs/api-reference/image-enhance/krea-enhance.md) · [krea enhance legacy](https://www.krea.ai/docs/api-reference/image-enhance/krea-enhance-legacy.md) · [topaz image upscale](https://www.krea.ai/docs/api-reference/image-enhance/topaz-image-upscale.md) · [topaz standard](https://www.krea.ai/docs/api-reference/image-enhance/topaz-standard.md) · [topaz bloom](https://www.krea.ai/docs/api-reference/image-enhance/topaz-bloom.md) · [topaz bloom 2](https://www.krea.ai/docs/api-reference/image-enhance/topaz-bloom-2.md)
- [magnific creative](https://www.krea.ai/docs/api-reference/image-enhance/magnific-creative.md) · [magnific precise](https://www.krea.ai/docs/api-reference/image-enhance/magnific-precise.md)

### Model APIs · Video

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 55 links

- [kling 25](https://www.krea.ai/docs/api-reference/video/kling-25.md) · [kling 26](https://www.krea.ai/docs/api-reference/video/kling-26.md) · [kling 30](https://www.krea.ai/docs/api-reference/video/kling-30.md) · [kling 40](https://www.krea.ai/docs/api-reference/video/kling-40.md) · [kling 40 flash](https://www.krea.ai/docs/api-reference/video/kling-40-flash.md) · [kling 45 preview](https://www.krea.ai/docs/api-reference/video/kling-45-preview.md)
- [pixverse v7](https://www.krea.ai/docs/api-reference/video/pixverse-v7.md) · [kling o1](https://www.krea.ai/docs/api-reference/video/kling-o1.md) · [hailuo](https://www.krea.ai/docs/api-reference/video/hailuo.md) · [hailuo 02](https://www.krea.ai/docs/api-reference/video/hailuo-02.md) · [hailuo 23](https://www.krea.ai/docs/api-reference/video/hailuo-23.md) · [hailuo 23 fast](https://www.krea.ai/docs/api-reference/video/hailuo-23-fast.md)
- [minimax h3](https://www.krea.ai/docs/api-reference/video/minimax-h3.md) · [minimax h3 max](https://www.krea.ai/docs/api-reference/video/minimax-h3-max.md) · [minimax h3 max turbo](https://www.krea.ai/docs/api-reference/video/minimax-h3-max-turbo.md) · [minimax_h3max_camera](https://www.krea.ai/docs/api-reference/video/minimax_h3max_camera.md) · [wan 22](https://www.krea.ai/docs/api-reference/video/wan-22.md) · [wan 25](https://www.krea.ai/docs/api-reference/video/wan-25.md)
- [wan 30](https://www.krea.ai/docs/api-reference/video/wan-30.md) · [wan 30 prime](https://www.krea.ai/docs/api-reference/video/wan-30-prime.md) · [happywan](https://www.krea.ai/docs/api-reference/video/happywan.md) · [happywan prime](https://www.krea.ai/docs/api-reference/video/happywan-prime.md) · [veo 31](https://www.krea.ai/docs/api-reference/video/veo-31.md) · [veo 31 fast](https://www.krea.ai/docs/api-reference/video/veo-31-fast.md)
- [veo 31 lite](https://www.krea.ai/docs/api-reference/video/veo-31-lite.md) · [gemini omni flash](https://www.krea.ai/docs/api-reference/video/gemini-omni-flash.md) · [gemini omni flash 11](https://www.krea.ai/docs/api-reference/video/gemini-omni-flash-11.md) · [gemini omni flash 12](https://www.krea.ai/docs/api-reference/video/gemini-omni-flash-12.md) · [seedance 10 pro](https://www.krea.ai/docs/api-reference/video/seedance-10-pro.md) · [seedance 10 pro fast](https://www.krea.ai/docs/api-reference/video/seedance-10-pro-fast.md)
- [seedance 20](https://www.krea.ai/docs/api-reference/video/seedance-20.md) · [seedance 20 fast](https://www.krea.ai/docs/api-reference/video/seedance-20-fast.md) · [seedance 20 mini](https://www.krea.ai/docs/api-reference/video/seedance-20-mini.md) · [seedance 25](https://www.krea.ai/docs/api-reference/video/seedance-25.md) · [seedance 25 flash](https://www.krea.ai/docs/api-reference/video/seedance-25-flash.md) · [seedance 26](https://www.krea.ai/docs/api-reference/video/seedance-26.md)
- [seedance 26 flash](https://www.krea.ai/docs/api-reference/video/seedance-26-flash.md) · [ltx 23 22b](https://www.krea.ai/docs/api-reference/video/ltx-23-22b.md) · [ltx 2 19b](https://www.krea.ai/docs/api-reference/video/ltx-2-19b.md) · [ltx 25 pro](https://www.krea.ai/docs/api-reference/video/ltx-25-pro.md) · [ltx 25 fast](https://www.krea.ai/docs/api-reference/video/ltx-25-fast.md) · [vidu q3](https://www.krea.ai/docs/api-reference/video/vidu-q3.md)
- [runway gen 4 video](https://www.krea.ai/docs/api-reference/video/runway-gen-4-video.md) · [runway gen 45](https://www.krea.ai/docs/api-reference/video/runway-gen-45.md) · [grok imagine](https://www.krea.ai/docs/api-reference/video/grok-imagine.md) · [grok imagine 15](https://www.krea.ai/docs/api-reference/video/grok-imagine-15.md) · [grok imagine 15 lite](https://www.krea.ai/docs/api-reference/video/grok-imagine-15-lite.md) · [magi 2](https://www.krea.ai/docs/api-reference/video/magi-2.md)
- [muse video 2](https://www.krea.ai/docs/api-reference/video/muse-video-2.md) · [flux 3 max](https://www.krea.ai/docs/api-reference/video/flux-3-max.md) · [flux 3 video](https://www.krea.ai/docs/api-reference/video/flux-3-video.md) · [flux 31 video](https://www.krea.ai/docs/api-reference/video/flux-31-video.md) · [flux 31 video fast](https://www.krea.ai/docs/api-reference/video/flux-31-video-fast.md) · [flux video edit](https://www.krea.ai/docs/api-reference/video/flux-video-edit.md)
- [video swap](https://www.krea.ai/docs/api-reference/video/video-swap.md)

### Model APIs · Video Enhance

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 8 links

- [topaz video upscale](https://www.krea.ai/docs/api-reference/video-enhance/topaz-video-upscale.md) · [topaz starlight fast 3](https://www.krea.ai/docs/api-reference/video-enhance/topaz-starlight-fast-3.md) · [topaz starlight precise 25](https://www.krea.ai/docs/api-reference/video-enhance/topaz-starlight-precise-25.md) · [topaz astra 2](https://www.krea.ai/docs/api-reference/video-enhance/topaz-astra-2.md) · [topaz hyperion 25](https://www.krea.ai/docs/api-reference/video-enhance/topaz-hyperion-25.md) · [seedvr 2](https://www.krea.ai/docs/api-reference/video-enhance/seedvr-2.md)
- [flux video upscale](https://www.krea.ai/docs/api-reference/video-enhance/flux-video-upscale.md) · [runway ruby](https://www.krea.ai/docs/api-reference/video-enhance/runway-ruby.md)

### Model APIs · 3D

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 14 links

- [hunyuan3d 31 pro](https://www.krea.ai/docs/api-reference/3d/hunyuan3d-31-pro.md) · [trellis 2](https://www.krea.ai/docs/api-reference/3d/trellis-2.md) · [tripo](https://www.krea.ai/docs/api-reference/3d/tripo.md) · [tripo h31](https://www.krea.ai/docs/api-reference/3d/tripo-h31.md) · [tripo h35](https://www.krea.ai/docs/api-reference/3d/tripo-h35.md) · [tripo p2 smart mesh](https://www.krea.ai/docs/api-reference/3d/tripo-p2-smart-mesh.md)
- [rodin v25](https://www.krea.ai/docs/api-reference/3d/rodin-v25.md) · [rodin v25 fast](https://www.krea.ai/docs/api-reference/3d/rodin-v25-fast.md) · [hunyuan3d 31 rapid](https://www.krea.ai/docs/api-reference/3d/hunyuan3d-31-rapid.md) · [hunyuan3d 36](https://www.krea.ai/docs/api-reference/3d/hunyuan3d-36.md) · [meshy v7](https://www.krea.ai/docs/api-reference/3d/meshy-v7.md) · [meshy 71](https://www.krea.ai/docs/api-reference/3d/meshy-71.md)
- [meshy 75](https://www.krea.ai/docs/api-reference/3d/meshy-75.md) · [trellis](https://www.krea.ai/docs/api-reference/3d/trellis.md)

### Model APIs · Audio

[Source index](https://www.krea.ai/docs/_llms/en/model-apis.txt) · 10 links

- [seed audio 10](https://www.krea.ai/docs/api-reference/audio/seed-audio-10.md) · [seed audio 15](https://www.krea.ai/docs/api-reference/audio/seed-audio-15.md) · [seed tts 30](https://www.krea.ai/docs/api-reference/audio/seed-tts-30.md) · [elevenlabs tts](https://www.krea.ai/docs/api-reference/audio/elevenlabs-tts.md) · [elevenlabs music](https://www.krea.ai/docs/api-reference/audio/elevenlabs-music.md) · [elevenlabs music v2](https://www.krea.ai/docs/api-reference/audio/elevenlabs-music-v2.md)
- [elevenlabs music v25](https://www.krea.ai/docs/api-reference/audio/elevenlabs-music-v25.md) · [elevenlabs sound effects v2](https://www.krea.ai/docs/api-reference/audio/elevenlabs-sound-effects-v2.md) · [elevenlabs scribe v2](https://www.krea.ai/docs/api-reference/audio/elevenlabs-scribe-v2.md) · [elevenlabs scribe v3](https://www.krea.ai/docs/api-reference/audio/elevenlabs-scribe-v3.md)

## HTTP operation checklist

The published specifications contained **186 method and path pairs** on the review date. All are verification targets. For each method capture the source schema revision, accepted and rejected inputs, authentication scope, expected status and payload, side effects, timeout handling and recovery. Treat every model operation as a separate capability. A local alternative must report its actual model identity. Check input file ownership, job polling and output expiry before exposing a model card.

### api.krea.ai

[Official schema](https://api.krea.ai/openapi.json) · 186 operations on 178 paths

| Relative path | Methods to verify |
|---|---|
| `/jobs` | GET |
| `/jobs/{id}` | GET, DELETE |
| `/generate/image/krea/krea-2/medium` | POST |
| `/generate/image/krea/krea-2/large` | POST |
| `/generate/image/krea/krea-2/medium-turbo` | POST |
| `/generate/image/krea/krea-3` | POST |
| `/agent/send-message` | POST |
| `/agent/session/{sessionId}` | GET |
| `/agent/wait-for-session` | POST |
| `/agent/custom-agents` | GET |
| `/bots` | GET |
| `/bots/{bot_id}` | GET |
| `/bots/chats` | GET, POST |
| `/bots/chats/{chat_id}` | GET, DELETE |
| `/bots/chats/{chat_id}/messages` | GET, POST |
| `/bots/chats/{chat_id}/members` | POST |
| `/bots/chats/{chat_id}/members/{member_id}` | DELETE |
| `/bots/chats/{chat_id}/bots/{bot_id}` | DELETE |
| `/bots/chats/{chat_id}/questions/{question_id}/answer` | POST |
| `/bots/chats/{chat_id}/stop` | POST |
| `/bots/chats/{chat_id}/retry` | POST |
| `/files` | POST |
| `/files/{id}` | DELETE |
| `/files/{id}/content` | GET |
| `/usage` | GET |
| `/assets` | POST, GET |
| `/assets/{id}` | GET, DELETE |
| `/styles/train` | POST |
| `/styles` | GET |
| `/styles/{id}` | GET, PATCH |
| `/styles/{id}/share/link` | GET |
| `/styles/{id}/share/workspace` | POST, DELETE |
| `/node-apps` | GET |
| `/node-apps/{node_app_id}/versions` | GET |
| `/node-apps/{id}` | GET |
| `/node-apps/{id}/execute` | POST |
| `/export/3d` | POST |
| `/generate/image/ideogram/ideogram-4.5` | POST |
| `/generate/image/ideogram/ideogram-4.6` | POST |
| `/generate/image/google/nano-banana-3/layers` | POST |
| `/generate/image/bfl/flux-1-dev` | POST |
| `/generate/image/bfl/flux-1-kontext-dev` | POST |
| `/generate/image/google/nano-banana-pro` | POST |
| `/generate/image/google/nano-banana-2` | POST |
| `/generate/image/google/nano-banana-2.1` | POST |
| `/generate/image/google/nano-banana-3` | POST |
| `/generate/image/google/nano-banana-flash-lite` | POST |
| `/generate/image/google/nano-banana` | POST |
| `/generate/image/bfl/flux-1.1-pro` | POST |
| `/generate/image/bfl/flux-1.1-pro-ultra` | POST |
| `/generate/image/ideogram/ideogram-3` | POST |
| `/generate/image/runway/gen-4-image` | POST |
| `/generate/image/openai/gpt-image-2` | POST |
| `/generate/image/openai/gpt-image-2.5-flare` | POST |
| `/generate/image/openai/gpt-image-2.5-sunburst` | POST |
| `/generate/image/openai/gpt-image-2.6-flare` | POST |
| `/generate/image/openai/gpt-image-2.6-sunburst` | POST |
| `/generate/image/xai/grok-imagine-2` | POST |
| `/generate/image/xai/grok-imagine-2-edit` | POST |
| `/generate/image/meta/muse-image` | POST |
| `/generate/image/meta/muse-image-2` | POST |
| `/generate/image/meta/muse-image-2-edit` | POST |
| `/generate/image/alibaba/qwen-image-3` | POST |
| `/generate/image/alibaba/qwen-image-2.1` | POST |
| `/generate/image/luma/uni-1` | POST |
| `/generate/image/recraft/recraft-v4.1-flash` | POST |
| `/generate/image/recraft/recraft-v4.1-flash-v2` | POST |
| `/generate/image/bytedance/seedream-4` | POST |
| `/generate/image/bytedance/seedream-4.5` | POST |
| `/generate/image/bytedance/seedream-5-lite` | POST |
| `/generate/image/bytedance/seedream-5-pro` | POST |
| `/generate/image/bfl/flux-3.1-image` | POST |
| `/generate/image/bfl/flux-3.1-image-fast` | POST |
| `/generate/image/kling/kling-4-image` | POST |
| `/generate/image/bytedance/seedream-5-5` | POST |
| `/generate/image/qwen/2512` | POST |
| `/generate/image/z-image/z-image` | POST |
| `/generate/enhance/krea/enhance` | POST |
| `/generate/enhance/krea/legacy-enhance` | POST |
| `/generate/enhance/topaz/generative-enhance` | POST |
| `/generate/enhance/topaz/standard-enhance` | POST |
| `/generate/enhance/topaz/bloom-enhance` | POST |
| `/generate/enhance/topaz/bloom-2-enhance` | POST |
| `/generate/enhance/magnific/creative-enhance` | POST |
| `/generate/enhance/magnific/precise-enhance` | POST |
| `/generate/video/kling/kling-2.5` | POST |
| `/generate/video/kling/kling-2.6` | POST |
| `/generate/video/kling/kling-3.0` | POST |
| `/generate/video/kling/kling-4` | POST |
| `/generate/video/kling/kling-4-flash` | POST |
| `/generate/video/kling/kling-4-5-preview` | POST |
| `/generate/video/pixverse/pixverse-v7` | POST |
| `/generate/video/kling/kling-o1` | POST |
| `/generate/video/minimax/hailuo` | POST |
| `/generate/video/minimax/hailuo-02` | POST |
| `/generate/video/minimax/hailuo-2.3` | POST |
| `/generate/video/minimax/hailuo-2.3-fast` | POST |
| `/generate/video/minimax/hailuo-3` | POST |
| `/generate/video/minimax/h3-max` | POST |
| `/generate/video/minimax/h3-max-turbo` | POST |
| `/generate/video/minimax/h3-max-camera-controls` | POST |
| `/generate/video/alibaba/wan-2.2` | POST |
| `/generate/video/alibaba/wan-2.5` | POST |
| `/generate/video/alibaba/wan-3.0` | POST |
| `/generate/video/alibaba/wan-3.0-prime` | POST |
| `/generate/video/alibaba/happywan` | POST |
| `/generate/video/alibaba/happywan-prime` | POST |
| `/generate/video/google/veo-3.1` | POST |
| `/generate/video/google/veo-3.1-fast` | POST |
| `/generate/video/google/veo-3.1-lite` | POST |
| `/generate/video/google/gemini-omni-flash` | POST |
| `/generate/video/google/gemini-omni-flash-1.1` | POST |
| `/generate/video/google/gemini-omni-flash-1.2` | POST |
| `/generate/video/bytedance/seedance-1.0-pro` | POST |
| `/generate/video/bytedance/seedance-1.0-pro-fast` | POST |
| `/generate/video/bytedance/seedance-2` | POST |
| `/generate/video/bytedance/seedance-2-fast` | POST |
| `/generate/video/bytedance/seedance-2-mini` | POST |
| `/generate/video/bytedance/seedance-2-5` | POST |
| `/generate/video/bytedance/seedance-2-5-flash` | POST |
| `/generate/video/bytedance/seedance-2-6` | POST |
| `/generate/video/bytedance/seedance-2-6-flash` | POST |
| `/generate/video/lightricks/ltx-video-2.3-22b` | POST |
| `/generate/video/lightricks/ltx-video-2-19b` | POST |
| `/generate/video/lightricks/ltx-video-2.5-pro` | POST |
| `/generate/video/lightricks/ltx-video-2.5-fast` | POST |
| `/generate/video/vidu/q3` | POST |
| `/generate/video/runway/gen-4-video` | POST |
| `/generate/video/runway/gen-4.5` | POST |
| `/generate/video/xai/grok-video` | POST |
| `/generate/video/xai/grok-video-1.5` | POST |
| `/generate/video/xai/grok-video-1.5-lite` | POST |
| `/generate/video/sand-ai/magi-2` | POST |
| `/generate/video/meta/muse-video-2` | POST |
| `/generate/video/black-forest-labs/flux-3-max` | POST |
| `/generate/video/black-forest-labs/flux-3-video` | POST |
| `/generate/video/black-forest-labs/flux-3.1-video` | POST |
| `/generate/video/black-forest-labs/flux-3.1-video-fast` | POST |
| `/generate/video/black-forest-labs/flux-video-edit` | POST |
| `/generate/enhance/topaz/video-upscale` | POST |
| `/generate/enhance/topaz/starlight-fast-3` | POST |
| `/generate/enhance/topaz/starlight-precise-25` | POST |
| `/generate/enhance/topaz/astra-2` | POST |
| `/generate/enhance/topaz/hyperion` | POST |
| `/generate/enhance/bytedance/seedvr-2` | POST |
| `/generate/enhance/black-forest-labs/flux-video-upscale` | POST |
| `/generate/enhance/runway/ruby` | POST |
| `/generate/3d/tencent/hunyuan3d-3.1-pro` | POST |
| `/generate/3d/microsoft/trellis-2` | POST |
| `/generate/3d/tripo/tripo` | POST |
| `/generate/3d/tripo/h3.1` | POST |
| `/generate/3d/tripo/h3.5` | POST |
| `/generate/3d/tripo/p2` | POST |
| `/generate/3d/hyper3d/rodin-2.5` | POST |
| `/generate/3d/hyper3d/rodin-2.5-fast` | POST |
| `/generate/3d/tencent/hunyuan3d-3.1-rapid` | POST |
| `/generate/3d/tencent/hunyuan3d-3.6` | POST |
| `/generate/3d/meshy/meshy-7` | POST (deprecated) |
| `/generate/3d/meshy/meshy-7.1` | POST |
| `/generate/3d/meshy/meshy-7.5` | POST |
| `/generate/3d/microsoft/trellis` | POST |
| `/generate/image/ideogram/ideogram-4.5-precise` | POST |
| `/generate/image/ideogram/ideogram-4.6-precise` | POST |
| `/generate/image/ideogram/ideogram-4.6-layerize` | POST |
| `/generate/image/bytedance/seededit` | POST |
| `/generate/image/birefnet/remove-background` | POST |
| `/generate/image/photoroom/remove-background` | POST |
| `/generate/video/krea/video-swap` | POST |
| `/generate/audio/bytedance/seed-audio-1.0` | POST |
| `/generate/audio/bytedance/seed-audio-1.5` | POST |
| `/generate/audio/bytedance/seed-tts-3.0` | POST |
| `/generate/audio/elevenlabs/tts` | POST |
| `/generate/audio/elevenlabs/music` | POST |
| `/generate/audio/elevenlabs/music-v2` | POST |
| `/generate/audio/elevenlabs/music-v2.5` | POST |
| `/generate/audio/elevenlabs/sound-effects-v2` | POST |
| `/generate/audio/elevenlabs/scribe-v2` | POST |
| `/generate/audio/elevenlabs/scribe-v3` | POST |
