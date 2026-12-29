# OpenKrea screen map

[Public layout measurements, controls and outstanding routes](public-screen-inventory.md)

28 December 2026 · [Module plan](reuse-research.md) · [Sources](reuse-sources.md) · [Execution options](runtime-options.md)

Use this alongside the product plan. The layouts in the diagrams are proposed arrangements. The observation columns describe public views or official screenshots. Actions, error handling and handoffs are design requirements for this project, not claims that a competitor handles each edge case. Use independent branding and cleared assets. No signed-in visual match has been certified.

## Production coverage on 29 December 2026

[Desktop and mobile preview index](local-screen-check.md) · [Comparison notes](browser-review.md)

| Entry | Working path | Scope still open |
|---|---|---|
| Home | Feature carousel, contextual sidebar menus, editable agent templates, provider filters and local gallery. Open an image detail to create a variation, edit a region, make a video or find similar pictures. | Hosted discovery, social profiles and the wider model catalog. |
| Motion | [Motion Studio](creative-tools.md#motion-studio) offers three starters, a portable template library, assistant file handoff, zoom, eight layers, draggable positions, keyframes and per-segment easing. Record or import sound, sync it on the waveform, then export JSON, PNGs, WAV, MP4 or WebM. | Direct external assistant connection, multiple audio tracks, rigging, hosted templates and parallel render queues. |
| Video and Photo boards | Arrange stills into a [sequence](creative-tools.md#video-sequences), keyframe crops, set captions and transitions and mix two tracks. Render MP4 or WebM, save to Files and reopen in Video Editor. Local Wan accepts a prompt and one optional reference through its own setup. | Local generation still needs a real model render. Multiple keyframes, coherent shot extension, generated audio and provider cost estimates remain open. |
| Agent | Filter ten templates, open conversations, reopen a saved chat and transfer copy to Image or Video. The [writer](creative-tools.md#writing-with-agent) asks before starting. Browser tests use simulated SmolLM2, Ollama and dictation responses. | Real model and microphone checks, autonomous tool use, team projects and multimodal context. |
| Enhancer | Compare local resize, neural 2× and a ComfyUI detail overlay. Control strength, resemblance and color matching. | Higher-resolution tiled generative inference, scene-aware video enhancement and model-specific controls. |
| Workflows, Graph and Apps | Open the [connected starter graph](creative-tools.md#node-editor), use Quick filters or search projects, apps, examples and eleven templates. Connect text, images, [video and audio](creative-tools.md#make-a-clip-with-narration-in-a-graph). [Track each step, stop and retry](creative-tools.md#track-and-resume-a-workflow). Review [paid image requests](creative-tools.md#hosted-images-in-workflows), save originals and share versioned app settings as JSON. | Hosted app publishing, team collaboration, live pricing, custom endpoints, lip sync and motion transfer cards. |
| Model setup | [Automatic](screens/preview/image-setup-auto-1440.jpg) and [manual](screens/preview/image-setup-manual-390.jpg) Image views select free Mini Pixel Art, browser effects, compatible local models or a manually chosen provider. Advanced retains manual pairing. | Automatic checks cover free Z-Image Turbo. SDXL and Stable Diffusion 1.5 are restricted manual choices. Custom checkpoints require manual selection and suitable ComfyUI workflows. |
| Image and Realtime | [Image](creative-tools.md#image-creation-and-retouching) saves prompt and generation settings. Mix reference crops, return to an earlier result or use a region mask. Z-Image Turbo offers 512 px drafts and 768 or 1024 px detail. | Live reference redraw, physical camera and screen access, private Colab verification, continuous generative video and native identity conditioning. |
| Cutout, Vectorize and 3D | [Detect a subject](creative-tools.md#cut-out-a-subject) with U²-NetP, edit the mask, trace colors or turn brightness into a textured [3D relief](creative-tools.md#make-a-3d-relief). The paid TRELLIS form takes one image. | Multi-view reconstruction, polygon controls, live transfer and paid service verification. |
| Speech and Audio | [English speech](creative-tools.md#free-english-speech) produces a playable Kokoro WAV. Trim a clip, apply effects and mix two tracks. | Physical microphone input, voice design and transcription. |

## Workspace structure

```text
Icon rail | tool list + search | model selector           | active session
          |                    | main image / canvas / graph
          |                    | floating tool row
          |                    | prompt + model-specific controls → run
```

Public home and Image views were inspected in a desktop browser. The remaining visual references below come from linked Krea guide images and may show earlier interface versions. In particular, older guides show a floating tool launcher where the public desktop now has two left rails.

| Screen | Visible hierarchy | Behavior to reproduce |
|---|---|---|
| [Home](https://www.krea.ai/) | Slim icon strip, wider tool list with search, selected row and colorful icons. Lower links and a wide sign-up control. Broad feature panels to the right. | Keep the last project accessible while switching tools. Put secondary tools behind More without losing search access. |
| [Image workspace](https://www.krea.ai/image) | The same dark shell highlights Image. A compact model selector sits top-left inside the large workspace. The central content was incomplete. | Open a local history or a clean session. Select a checkpoint before exposing model-specific fields. |
| [Image composer](https://www.krea.ai/docs/user-guide/features/krea-image) | Rounded dark prompt block. Small chips for automatic model choice, image input, style and ratio below the text, circular action at right. | Adding a reference should show a removable thumbnail. Switching model should retain the text, flag incompatible styles and show an explicit rerun. |
| [Video composer](https://www.krea.ai/docs/user-guide/features/video) | Bottom model chip opens a tall, scrollable list above it with short descriptions and a selected checkmark. Start frame, resolution and duration sit alongside. | Populate endpoints from actual capabilities. A chosen still becomes a frame, timing changes must update estimates. |
| [Cinematic controls](https://www.krea.ai/docs/user-guide/features/seedance-studio) | References, camera, scene and color shortcuts across the top of a wider composer. Camera popup has categories left and tile previews right. | Select a move or direct in 3D. Reset camera settings independently. Mark descriptive approximations where native controls are missing. |
| [Realtime](https://www.krea.ai/docs/user-guide/features/realtime) | Compact icon bar above prompt, including selection, paint, eraser, background, shapes, import, saved asset, generation and camera. Example grid has source badges. | Preserve source layers, send only the latest revision to the preview, discard stale frames. Freeze a result without freezing edits. Pause webcam capture on exit. |
| [Image editing](https://www.krea.ai/docs/user-guide/features/edit) | Artwork dominates a dark stage. Small adjacent revision thumbnails show a selected outline. | Select a revision, mask and edit. Keep history branches intact when starting again from an older version. |
| [Training](https://www.krea.ai/docs/user-guide/features/style-training-guide) | Three-step progress across the top. Image and Video cards, visible radio state, full-width Next action. | Choose modality → validate data and rights → start training. Save a resumable job and compatible base model alongside the result. |
| [Audio](https://www.krea.ai/docs/user-guide/features/audio) | A graph search menu opens a second column with speech, music and video-to-audio choices. | Add a typed audio node, preview the waveform and connect it to compatible media. Disable unavailable engines. |
| [3D](https://www.krea.ai/docs/user-guide/features/3d) | Source preview points toward an object tile. Image/text modes and material switch below. Result actions include reuse, transfer and download. | Open a rotatable preview, inspect material availability and distinguish mesh download from a rendered still. |
| [Nodes](https://www.krea.ai/docs/user-guide/features/nodes) | Light dotted plane, white cards, colored input/output ports. Example fans a list splitter into separate text cards. Utility menu opens nested image actions. | Connect by type, preview individual outputs, cache unaffected branches and indicate the exact failed connection. |

## Secondary views to specify

The following layouts are proposals from documented behavior. Use the [33-entry product map](reuse-research.md) for the module choices, other surfaces and source links.

| View | Proposed layout and action | Failure or return state |
|---|---|---|
| Enhancer | Input well and scale/settings next to a zoom-synchronized comparison. Show target pixels, video duration and estimated memory. | Retry smaller tiles without changing the source. Download only after dimensions and frame count validate. |
| Elements, assets and styles | Search, folder tree and thumbnail grid. Detail drawer with provenance, linked recipes and compatible models. | Keep deleted inputs as missing references. Revoking a share must block the next fetch. |
| Motion and ads | Guide video or product reference opposite a preview. Place ratio, campaign fields, brand and variant controls below. | Preserve rejected variants locally. Keep original product details visible for manual comparison. |
| Agent, context and bots | Project conversations on the left, draft plan and file chips in the center, result and tool history on the right. | Approve each paid stage and stop outstanding work where supported. Resume from the last confirmed result. |
| Published node apps | Saved graph versions beside generated input forms and a run history. | A published version stays fixed while the draft changes. A missing private model must block execution. |
| Teams and developer settings | Workspace selector, members, permissions, usage, credentials and webhooks as separate panels. | Show where data will live. Export a local bundle when shared storage is unavailable. |

## Screen review checklist

- Compare desktop and narrow layouts using the same fixture. Record viewport, product version, account role, entry action, screenshot reference and expected destination. Keep a separate row per modal and tab.
- Test a fresh project, a restored project, missing permissions, missing models, active work, partial failure, cancel, reconnect and export. Keep input edits across recoverable errors.
- On a narrow viewport, collapse secondary navigation and inspectors before shrinking the primary preview. Preserve keyboard order, named controls, visible focus and status announcements.
- Track layout, actions, persisted data, output quality and rights independently. Mark an inaccessible state unverified. A visible control alone cannot close a workflow gap.
