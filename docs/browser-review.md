# OpenKrea browser review

28 December 2026 · Chromium · 1380 × 850 CSS pixels · signed out

Opened each public destination and compared the captured desktop view with its local route. Click a screen for its OpenKrea capture. The public site only rendered part of several destinations. There was no access to authenticated workspaces, a Krea account or private assets. This is a visual and interaction review, not a pixel-perfect certification.

| OpenKrea capture | Public route | Checked layout and remaining differences |
|---|---|---|
| [Home](screens/home.jpg) | [Krea](https://www.krea.ai/) | 52 px rail, 288 px menu, 1032 px desk. First panel at x388, y104 with a centered 178 × 48 action near the bottom. Local photography, tool shortcuts and gallery replace offer and sales content. |
| [Image](screens/image.jpg) | [Image](https://www.krea.ai/image) | Model selector at upper left. Public feed incomplete. Local composer uses the paired runner, generated files and provider-specific consent. |
| [Video](screens/video.jpg) | [Video](https://www.krea.ai/video) | Reference showed the model selector and sidebar. Local source card starts camera motion on a still. Separate hosted Wan forms support prompts, starting images, duration and resolution. Local video editing is available through Video Editor. |
| [Enhancer](screens/enhancer.jpg) | [Enhancer](https://www.krea.ai/enhancer) | Centered 384 × 536 card at x664, y157, 216 px image, two 56 px actions. Local color, sharpen and scaling with comparison wipe. The neural option uses a bundled 2× model. |
| [Ad Studio](screens/ads.jpg) | [Ad Studio](https://www.krea.ai/ad-studio) | Public shell visible. Local photo, copy, crop and brand-color controls. The adjacent Brand kit route takes supplied media. See the website import follow-up below. Product catalog import remains open. |
| [Node Editor](screens/nodes.jpg) | [Nodes](https://www.krea.ai/nodes) | Separate overview menu, 24 px inset and 412 px banner. Linear filter chains and named freeform graphs. Tabs open saved projects, reusable apps and templates. Shared projects remain open. |
| [Edit](screens/edit.jpg) | [Edit](https://www.krea.ai/edit) | Public route blank. Local crop, tonal adjustments, export and handoff to Realtime. |
| [Motion](screens/motion.jpg) | [Motion](https://www.krea.ai/motion) | Public route blank. Local camera and title animation, recording and PNG export. |
| [Realtime](screens/realtime.jpg) | [Realtime](https://www.krea.ai/realtime) | Public route blank. Used the [guide](https://www.krea.ai/docs/user-guide/features/realtime) for the split canvas, controls and shortcuts. |
| [Files](screens/files.jpg) | [Files](https://www.krea.ai/files) | Reference redirected to sign-in. Local IndexedDB, favorites, collections, export and handoff to other tools. |

The desktop navigation uses a charcoal rail (#252525), near-black tool menu (#181818), highlighted rows (#262626), dark workspace (#101010) and rounded colorful tool icons. The local footer prioritizes Files, canvas and runtime setup. Captures show the default state. The [route tests](../tests/routes.spec.js) exercise edit handoffs, saved workflows and recording. The [studio tests](../tests/studio.spec.js) cover drawing, project storage, a mobile width and mocked provider interactions. See the [screen map](screen-map.md) for the larger unimplemented target.

## Additional local captures

The following screenshots show the implemented desktop views. [Module details and remaining limits](creative-tools.md) describe their behavior. Private competitor screens were unavailable.

- [Freeform graph](screens/graph.jpg)
- [3D relief](screens/3d.jpg)
- [Audio](screens/audio.jpg)
- [Vectorize](screens/vectorize.jpg)
- [Creative agent](screens/agent.jpg)
- [Text to video](screens/film.jpg)
- [Image to video](screens/animate.jpg)
- [Train LoRA](screens/train.jpg)
- [LoRA generation](screens/style.jpg)
- [Background removal](screens/remove.jpg)
- [Image to 3D](screens/mesh.jpg)
- [Speech](screens/speech.jpg)


## Follow-up signed-out review

The desktop reference was inspected again at 1440 × 900. OpenKrea captures below use 1380 × 850. These screens and Home, Video and Nodes were also checked for horizontal overflow at 390 × 850. No sign-in, paid request or public deployment was used.

| Local route and capture | Public comparison and differences |
| --- | --- |
| [#ad-studio](screens/ad-studio.jpg) | [Ad Studio](https://www.krea.ai/ad-studio) offered a website-based kit and manual setup. OpenKrea uses a supplied logo and product photo for private local palette extraction and three PNG campaign exports. |
| [#nodes](screens/nodes.jpg), [#graph](screens/graph.jpg), [#apps](screens/apps.jpg) | [Nodes](https://www.krea.ai/nodes) showed a separate project sidebar, banner and four tabs. OpenKrea follows that structure. Projects and versioned apps are local. The public /apps route redirected home during the check. |
| [#video-editor](screens/video-editor.jpg), [#video-enhancer](screens/video-enhancer.jpg) | [Video](https://www.krea.ai/video) showed its model selector and [Enhancer](https://www.krea.ai/enhancer) offered clip upload. OpenKrea separates local editing from model generation. The local video enhancer uses browser interpolation and color controls. |
| [#lipsync](screens/lipsync.jpg), [#recast](screens/recast.jpg) | [Lipsync](https://www.krea.ai/lipsync) displayed a model selector. OpenKrea uses a different provider. Recast exposes a single reference through the paired runner. No paid output was compared. |
| [#home](screens/home.jpg) | The [public home](https://www.krea.ai/) had a two-rail layout, sales offer and integration promotions. OpenKrea uses local tools and working shortcuts in that space. Secondary destinations appear above More while active. |

The signed-out Files destination redirected to login, while Edit, Motion and Realtime did not expose usable controls in the public capture. These routes retain local implementations. The browser suite exercises rendered clip dimensions, trimming, Files handoff, app versions, sanitized app exports, campaign ZIPs, brand persistence and permission reset. See [the extended tests](../tests/extended.spec.js).

## Image workflows and gallery

29 December 2026 · Chromium · 1380 × 850, 390 × 850 and 320 × 850 CSS pixels. The production client ran under a local `/OpenKrea/` project path. The checks covered Home, Edit, Image, Moodboards and Change region, including the expanded composer. No horizontal overflow was observed. The notebook link downloaded a valid version 4 notebook at all three widths.

| Local capture | Public reference and scope |
| --- | --- |
| [Image composer](screens/image-references.jpg) | [Krea Image guide](https://www.krea.ai/docs/user-guide/features/krea-image) shows a model picker, references, prompt controls and variations. OpenKrea adds local aspect, seed and redraw controls to the signed-out shell. Two centered crops blend into one image prompt. Style presets extend the text. There is no independent style encoder or identity conditioning. |
| [Change region](screens/retouch.jpg) | [Krea Edit guide](https://www.krea.ai/docs/user-guide/features/edit) describes region changes and masked selections. OpenKrea provides a brush, rectangle, eraser, browser effects and a revision strip. AI redraw composites a local image-to-image output with the mask. Segmentation and dedicated inpainting remain open. |
| [Home](screens/home.jpg) and [Moodboards](screens/moodboards.jpg) | [Krea Home](https://www.krea.ai/) exposes gallery search, image matching and board views. OpenKrea searches local files and bundled examples. Similarity measures sampled colors. Boards are private to this browser and can be exchanged as flattened PNG sheets. |

The [image tests](../tests/images.spec.js) exercise browser controls and run simulated generation through the local API. The [notebook tests](../tests/colab_test.py) validate the Z-Image and SDXL graphs and reject malformed inputs without executing model downloads. These checks cover behavior and layout. They provide no comparison of paid model quality, private workspaces or actual GPU throughput.

## Realtime input review

The [public Realtime guide](https://www.krea.ai/docs/user-guide/features/realtime) describes four draw modes, a preview toggle, seed changes and three output ratios. [OpenKrea Realtime](screens/realtime.jpg) exposes these controls when a compatible local checkpoint is selected. Browser-only mode keeps live filters and camera or display capture. The paired implementation redraws sequential still frames. Model-specific sliders, coherent live video and authenticated layout comparison remain open.

Checked the production route under `/OpenKrea/` at widths of 1380, 1024, 768, 390 and 320 CSS pixels. The desktop canvas and preview sit side by side. Phones stack the surfaces and wrap the controls. [Browser tests](../tests/realtime.spec.js) cover synthetic sources and verify the downloaded aspect ratio.

## Navigation, model discovery and local nodes

29 December 2026 · Signed-out Chrome at 1440 × 900 and 390 × 844. Public media downloads were blocked for this layout check. The [production previews](local-screen-check.md) show the local build. Screens in the earlier reviews record prior passes.

| Public reference | What changed in OpenKrea | Remaining differences |
| --- | --- | --- |
| [Home](https://www.krea.ai/) | Desktop retains the two sidebars and adds an orange agent panel, template carousel, model search and provider filters. At 390 px the Home card measures 358 × 384 px. A 48 px bottom bar and a top-left drawer replace the narrow vertical rail. | The pictures and prompts are local examples. The catalog covers 14 working choices. Sales, accounts, the wider public gallery and hosted agent integrations remain outside the local app. |
| [Nodes](https://www.krea.ai/nodes) and [Nodes guide](https://www.krea.ai/docs/user-guide/features/nodes) | Dedicated project sidebar, recent projects, four tabs and nine starters. The freeform editor supports ComfyUI generation, redraw and three hosted image providers in graphs and reusable apps. | Local projects and JSON exchange. No shared project service, hosted app publication, video nodes or arbitrary provider execution. |
| [Train](https://www.krea.ai/train) | Dedicated LoRA navigation, setup guidance and direct reuse of completed weights and trigger words. | Dataset preparation runs locally. Actual training requires a configured fal key and review. No hosted team catalog. |
| [Video](https://www.krea.ai/video) | The upper-left model selector offers local still animation, two Wan routes, Lipsync and Recast. | Each model has a dedicated form. Paid outputs and provider-specific quality were not compared. |

[Workflow tests](../tests/workflows.spec.js) exercise the mobile drawer and bottom bar, installed checkpoint selection, agent-to-video handoff, training permissions and weights reuse, graph caching and editable app inputs. They simulate GPU, Ollama and provider responses. They do not benchmark inference or confirm availability of a paid endpoint.


## Website import follow-up

The [Ad Studio](https://www.krea.ai/ad-studio) comparison identified a website-based brand setup. Both [Ad Studio](screens/preview/ads-1440.jpg) and [Brand kit](screens/preview/ad-studio-390.jpg) now open the same review dialog. It accepts CORS-enabled HTML or a saved page. A separate action retrieves a chosen logo. [Import instructions and limitations](creative-tools.md#website-and-html-brand-import) cover access, supported files and browser storage.

A separate production check imported a saved HTML page at 390 px under a local `/OpenKrea/` path and verified the resulting brand and accent. The [production browser tests](../tests/brand.spec.js) simulated an authorized CORS response, blocked website access and a separate logo response. They checked that importing a saved page containing scripts, an iframe and external resources made zero off-site requests. They also covered mobile dialog sizing, editable colors, persistence, a single-image ad and Files. Public sites with dynamic rendering or redirects may require local HTML and manual asset uploads.

## Current signed-out and production comparison

29 December 2026 · Chrome at 1440 × 900 and 390 × 844. Public media downloads were blocked for the structural comparison. The [production screenshot index](local-screen-check.md) covers all 30 local routes. The fresh public Image, Nodes and Realtime page loads timed out. Their earlier observations remain separate from this check.

| Public reference | Production behavior and scope |
| --- | --- |
| [Home](https://www.krea.ai/) | First panel at x388, y104 and 996 × 585 px on desktop, x16, y152 and 358 × 384 px on mobile. The secondary desktop panel opens Ollama briefs. The phone layout shows two-column shortcuts before the feature carousel. The gallery searches Files and 16 bundled examples. No hosted community feed or proprietary promotion assets. |
| [Video](https://www.krea.ai/video) and [video guide](https://www.krea.ai/docs/user-guide/features/video) | The page exposed a model control. OpenKrea centers it in the mobile header, adds a draft composer and opens a multi-shot editor on demand. [Camera movement](https://www.krea.ai/docs/user-guide/features/seedance-studio) uses local 2D crop keyframes. No native generative extension or multi-shot provider pipeline. |
| [Agent](https://www.krea.ai/agent) | Dedicated sidebar with local chats, a centered prompt, category filters and a grid of editable template briefs. Ollama receives text only. No managed bot execution, voice input or team chat. |
| [Enhancer](https://www.krea.ai/enhancer) | The model picker links the browser RDN model, video and prompt-guided ComfyUI detail layers. Resemblance controls the blend. Match color uses the source hue and saturation. Inference stays within the selected checkpoint budget and final image output is capped at a 4096 px long edge. |

The [sequence tests](../tests/sequence.spec.js) encoded a real two-second 360 × 640 WebM, inspected its track, saved it, reopened it and checked a mobile board-to-shot handoff. [Workflow tests](../tests/workflows.spec.js) verified the gallery, contextual menus, isolated agent conversations and detail-layer controls with simulated service replies. MP4 support depends on the browser. Actual GPU quality, latency, hosted availability and signed-in layouts remain unverified.

## Hosted images in Node Editor

The [public Nodes guide](https://www.krea.ai/docs/user-guide/features/nodes) shows model chaining and reusable workflows. OpenKrea now supports [hosted text-to-image nodes](creative-tools.md#hosted-images-in-workflows) in [Templates](screens/preview/nodes-tab-templates-1440.jpg), the [graph editor](screens/preview/graph-1440.jpg) and [local apps](screens/preview/apps-390.jpg). You can send a hosted result to local ComfyUI or compare providers through separate outputs. The review dialog shows the recipient, model and prompt for one submission at a time. Live prices, custom endpoints and hosted app deployment remain open.

Seven [production browser tests](../tests/hosted-nodes.spec.js) used simulated loopback responses. They exercised mobile prompt editing, app export, import validation, missing configuration, cancellation, resuming a comparison, caching and hosted-to-local redraw. Leaving a comparison during an approved request saved the returned image in Files and stopped the next node. The tests made no live paid submissions.

## Release check for Node Editor and Agent

29 December 2026 · Chrome at 1440 × 900 and 390 × 844. Signed-out [Nodes](https://www.krea.ai/nodes) exposed distinct addresses for [Apps](https://www.krea.ai/nodes?tab=apps), [Examples](https://www.krea.ai/nodes?tab=examples) and [Templates](https://www.krea.ai/nodes?tab=templates). The public banner showed connected cards and a New Workflow action. [Agent](https://www.krea.ai/agent) showed a landscape above its initial prompt and a row of illustrated category choices. Image and Video rendered the top model controls with incomplete workspaces. The check blocked video downloads and did not access signed-in content.

On both desktop and phone, the original OpenKrea **New Workflow** replaced the overview with a filter chain at the same address. The **Overview** link could not return to the dashboard. **New Workflow** now opens the [freeform editor](screens/preview/graph-1440.jpg) directly from a preview of its three connected nodes. [Quick filters](screens/preview/nodes-tab-filters-390.jpg) has its own address and Back button. The [tab guide](creative-tools.md#node-editor) lists searchable views and what each address restores. In Agent, choosing a template now changes the cover photograph and brief together.

The [navigation tests](../tests/node-navigation.spec.js) compare the preview and graph pixels, check both routes back to Overview, reopen saved filters and workflows, search projects and apps, exercise browser history and verify the Agent preview. The four new screenshot rows are views of the existing Nodes tool. Motion Studio and the two Image setup views bring the [guide](local-screen-check.md) to 37 states across 31 tools. Projects remain local, and the studio has no hosted sharing or team workspace.

## Motion Studio release check

29 December 2026 · The signed-out [Motion page](https://www.krea.ai/motion) returned HTTP 200 in Chrome at 1440 × 900 and 390 × 844 but displayed no editor in either viewport. The [official changelog](https://www.krea.ai/docs/changelog) announced motion templates, canvas zoom, MP4 and keyframe export. OpenKrea implements those controls in its own [desktop](screens/preview/motion-studio-1440.jpg) and [phone](screens/preview/motion-studio-390.jpg) layouts. A signed-in visual comparison was unavailable. The [workflow guide](creative-tools.md#motion-studio) lists the export limits and unsupported integrations.

The [production tests](../tests/motion-studio.spec.js) exercised the Motion and Files entry points, layer editing, direct manipulation, mobile templates, JSON round trips, rejected remote URLs, stills, PNG archives and cancellation. Each one-second MP4 and WebM contained 24 video packets at 360 × 640 and opened in Video Editor. The tests used local assets and real encoders. These results establish output on the test browser only.

The [Motion audio tests](../tests/motion-audio.spec.js) subsequently verified AAC in MP4 and Opus in WebM. Chrome decoded both files. The test checked silence before and after the selected range and measured the level during playback. A synthetic audio stream exercised the real MediaRecorder and verified that tracks stopped after use and on navigation. No physical microphone was used.

## Model selection and local app

The [desktop automatic view](screens/preview/image-setup-auto-1440.jpg) and [phone manual view](screens/preview/image-setup-manual-390.jpg) use the same dialog in Image and Realtime. On both screens setup starts with two options. **Advanced** reveals credentials, device details and checkpoint files. A fresh web session can enter Realtime, open the Colab handoff from Image or follow the local app download link.

[Five production browser checks](../tests/model-setup.spec.js) covered phone navigation, startup pairing with an in-memory token and variable port, choosing an installed model, insufficient memory, paid cancellation, review and consent reset, and a failed connection. The tests used simulated status, generation and installation responses. [Unit tests](../tests/tool-modules.unit.mjs) cover accepted loopback addresses and hardware and disk thresholds. They did not download weights, accept real terms, call paid services or measure actual GPU throughput. Browser effects remain distinct from text-to-image generation.

## Local start and free model selection

The [first screen](screens/preview/landing-1440.jpg) offers automatic or manual model selection. The separate [Home](screens/preview/home-1440.jpg) destination retains the carousel. Both [phone](screens/preview/landing-390.jpg) and desktop checks caught and corrected inherited white text on the primary white button. Browser tests now check both colors, both choices, the selected model and saved results after reload.

On the 24 GB Apple Silicon Mac, a production build paired with the local runner on temporary loopback ports. The [desktop](runs/setup/setup-1440.png) and [phone](runs/setup/setup-390.png) screens show Z-Image Turbo and a 12.2 GB download. The check read the installed inventory and hardware. It made no installation or generation request. To repeat after building and starting ComfyUI, run `node tests/local-image.mjs --setup` with the local model directory configured. This refreshes both images.

The [ten setup tests](../tests/model-setup.spec.js) include simulated installation, progress and recovery. A manual restricted download requires its own review and consent. Neither browser fallback nor a restricted model is an automatic paid request. The separate live image check requires an installed model and an explicit `--capture` flag.

## Home and Image comparison on 29 December 2026

Compared signed-out Chrome views side by side at 1440 × 900 and 390 × 844 CSS pixels. Public media was blocked for the layout pass. All captures linked here show OpenKrea. The [layout tests](../tests/screen-layout.spec.js) measure the landmarks and exercise the navigation after a production build.

| Route | Desktop comparison | Phone comparison | Interaction and scope |
| --- | --- | --- | --- |
| [Home](https://www.krea.ai/) · [desktop](screens/preview/home-1440.jpg) · [phone](screens/preview/home-390.jpg) | Both have a 52 px rail and 288 px menu. The 996 × 585 feature begins at (388, 104), with a centered 178 × 48 action. The second panel begins at y 737 and its form spans 768 px. | The feature runs from (16, 152) to (374, 536). Two 171 × 128 shortcut cards per row start at y 584. The five destinations sit in the bottom 358 × 48 bar. The image and assistant icons now match their functions and the current destination is announced. | A first visit to the site root presents the two model choices in place of a promotion. Returning to Home opens an original carousel. The sidebar links to local tools and account-free setup. Local controls replace commercial offers, enterprise and sign-in links. |
| [Image](https://www.krea.ai/image) · [desktop](screens/preview/image-1440.jpg) · [phone](screens/preview/image-390.jpg) | The public model control measured 153.92 × 40 at (364, 20). Removed a duplicate label and sized the unselected control to 154 × 40 at the same location. | Both center the control at x 195 and start it at y 12. Long selections truncate to preserve space for the menu and local Colab handoff. | The public page showed the picker and shell. A click exposed no dialog in either signed-out capture. The composer follows the [Image guide](https://www.krea.ai/docs/user-guide/features/image). A draft survives opening and closing setup. |
| Automatic setup · [desktop](screens/preview/image-setup-auto-1440.jpg) · [phone](screens/preview/image-setup-auto-390.jpg) | The local-only dialog opens over the matched Image shell. Technical fields start collapsed. | Model choice and the primary action fit within the viewport. | [Setup tests](../tests/model-setup.spec.js) exercise compatible, offline, low-space and failed-download states. The [launcher captures](runs/setup/setup-1440.png) also use a real hardware check. |
| Manual setup · [desktop](screens/preview/image-setup-manual-1440.jpg) · [phone](screens/preview/image-setup-manual-390.jpg) | Same anchored model control. The local-only picker lists browser, free local, restricted and paid options. | The picker stacks below the mode choices. It leaves the close action reachable without scrolling. | The [Mini Pixel Art run](runs/sprite/screen.png) began here. Restricted downloads require separate confirmation. The public account model catalog is outside this comparison. |

## Video and Enhancer comparison on 29 December 2026

Checked both public views beside the production build at 1440 × 900 and 390 × 844. The same [layout checks](../tests/screen-layout.spec.js) verify that model names fit on one line, that the controls are in reach and that the dialogs open.

| Route | Desktop | Phone | Scope |
| --- | --- | --- | --- |
| [Video](https://www.krea.ai/video) · [desktop](screens/preview/video-1440.jpg) · [phone](screens/preview/video-390.jpg) | The 178.33 × 40 public selector starts at (364, 20). OpenKrea uses 179 × 40 there with reduced padding to fit Camera motion. | Centered the selector at x 195 and moved the top to y 12. The text draft and local example sit above the five-item navigation. | The public page showed the shell and model selector. The [Video guide](https://www.krea.ai/docs/user-guide/features/video) informs the composer inside the workspace. Camera motion uses local stills. Paid model buttons open a reviewable draft. |
| [Enhancer](https://www.krea.ai/enhancer) · [desktop](screens/preview/enhancer-1440.jpg) · [phone](screens/preview/enhancer-390.jpg) | The card measures 384 × 536 at (694, 182), with its heading at y 446 and 146 × 56 actions at y 582. Adjusted heading and action spacing while leaving room for related tools. | The card was about 96 px too high. It now measures 312 × 464 at (39, 286), with a 176 px preview and 126 × 56 actions at y 638. | Upload and Select asset lead to local editing. The picker opens browser resize and enhancement options. The file types, size limit and original image describe this implementation. |

## Node Editor and training overview on 29 December 2026

Compared the public [Nodes](https://www.krea.ai/nodes) and [Train](https://www.krea.ai/train) introductions with the local views at 1440 × 900 and 390 × 844. All four controls use original labels and content. The [layout checks](../tests/screen-layout.spec.js) open the editor, switch tabs, read training guidance and open the dataset form.

| Entry | Desktop | Phone | Local flow |
| --- | --- | --- | --- |
| Node Editor · [desktop](screens/preview/nodes-1440.jpg) · [phone](screens/preview/nodes-390.jpg) | The banner starts at (364, 32) and measures 1044 × 412. The header is at y 212 and the action at (404, 364). Adjusted spacing above the four tabs. | The 342 × 490 banner starts at (24, 152). The heading moved to y 458 and the 302 × 40 button begins at (44, 582). | The three previews use actual local graph nodes. New Workflow opens that graph. Projects list local saves. Cloud sharing remains separate. |
| Train · [desktop](screens/preview/train-1440.jpg) · [phone](screens/preview/train-390.jpg) | Uses the same banner. The two 40 px actions start at x 404 and x 589 with a 12 px gap. | The two actions used to stack and stretch the panel. Both now fit on one row at y 582, each 147 × 40. The heading at y 438 leaves room for four lines of guidance. | Learn more gives image requirements. Train new LoRA opens dataset preparation. Export works locally. A hosted training submission requires the owner's key and explicit approval. |

## Ad Studio entry on 29 December 2026

Compared [Ad Studio](https://www.krea.ai/ad-studio) beside the [desktop](screens/preview/ads-1440.jpg) and [phone](screens/preview/ads-390.jpg) builds. The photo panel previously pushed the website action below the main controls. The entry now centers the heading, paired actions and manual brand link. Their measured top positions are 396, 506 and 572 px on the desktop and 452, 554 and 620 px on the phone.

The first choice opens the website review. The second opens the asset picker for a single ad. These local actions replace proprietary generation destinations. Product upload and cutout remain available under the manual option. [Layout checks](../tests/screen-layout.spec.js) exercise the asset picker and brand kit at both widths. [Import tests](../tests/brand.spec.js) exercise the separate decisions to read a site, request a logo and apply the edited identity.

## Selection and regional edits on 29 December 2026

The signed-out editor showed a blank workspace at both widths. I compared the [public editing guide](https://www.krea.ai/docs/user-guide/features/edit) with the [desktop](screens/preview/retouch-1440.jpg) and [phone](screens/preview/retouch-390.jpg) workspaces. The guide shows an image stage, brush, rectangle, eraser, automatic preview, selection history and separate edit instructions. OpenKrea previously had no hover selection or way to apply separate instructions together.

The desktop places controls beside the stage and revisions below the image. The phone keeps the stage visible above the controls while scrolling. The Wand previews connected colors and accepts a tap on touchscreens. It cannot recognize object boundaries. Each region in the list has a preview and independent settings. [Browser tests](../tests/images.spec.js) check exact pixel preservation and retry on a phone. The mobile setup button now closes its drawer before opening model choices.

## Manual brand review on 29 December 2026

The signed-out manual action stayed on the [Ad Studio entry](https://www.krea.ai/ad-studio). The [public walkthrough](https://www.krea.ai/blog/introducing-ad-studio) shows the private workflow. I compared its brand review with the [desktop](screens/preview/ad-studio-1440.jpg) and [phone](screens/preview/ad-studio-390.jpg) versions at 1440 and 390 px. The earlier version used a narrow settings sidebar and showed campaign previews before the identity fields on phones.

The review now leads with a centered heading and a logo panel alongside a wider name panel. The next rows cover copy, palette, audience, voice and editable claims. The public phone guide embeds the same desktop image. OpenKrea stacks those fields at 390 px so inputs remain legible. Campaign and Brand details move between the stages. [Browser tests](../tests/brand.spec.js) verify relative panel sizes, navigation, saving, reloading and keeping private notes outside the ZIP. Product catalog and ad generation are separate features.

## Agent on 29 December 2026

Compared [Agent](https://www.krea.ai/agent) with the [desktop](screens/preview/agent-1440.jpg) and [phone](screens/preview/agent-390.jpg) builds after loading the public preview. The previous composer sat 10 px high at 1440 and 20 px high at 390. It lacked picture and microphone actions, and template rows used equal heights and two columns on the phone.

The composer now measures 792 × 118 px at desktop y 406 and 358 × 118 px at phone y 483. Category controls begin at 688 and 704 px. Four columns of portrait and landscape briefs start at 744 and 760 px. OpenKrea uses its own examples, an explicit local model choice and an Ollama connection button. The attachment menu contains photo sources and local draft length controls. [Layout checks](../tests/screen-layout.spec.js) verify these positions at both sizes. [Writer tests](../tests/local-writer.spec.js) cover the acceptance dialog, a failed download, camera-free image attachment, dictation permission and handoff.

## Image adjustments on 29 December 2026

The public editor did not show a signed-out workspace. I compared the [editing guide](https://www.krea.ai/docs/user-guide/features/edit) with the [desktop](screens/preview/edit-1440.jpg) and [phone](screens/preview/edit-390.jpg) screens. The former upload panel hid editing tools behind asset selection. Brightness, contrast and saturation lacked numeric values and individual resets. Temperature, movable lights, camera perspective, extension and palette controls were missing.

The example now opens directly in an editable stage with grouped controls and per-slider resets. The phone keeps the picture and comparison slider visible while you scroll through adjustments. Undo, redo and project restore keep changes editable. [Browser tests](../tests/images.spec.js) verify the control values and pixels after restore, border mask geometry, precise central pixels and cancelling a reference redraw on a phone. Camera perspective treats the picture as a plane. Lighting uses two colored gradients and cannot recover scene depth. The browser tests simulate local model replies.

## Motion entry and template library on 29 December 2026

The public Motion workspace was blank in another signed-out check. I compared the [official feature announcement](https://www.krea.ai/docs/changelog) beside the [desktop entry](screens/preview/motion-1440.jpg), [phone entry](screens/preview/motion-390.jpg), [desktop timeline](screens/preview/motion-studio-1440.jpg) and [phone timeline](screens/preview/motion-studio-390.jpg). The announcement describes templates, zoom, assistant handoff, MP4 and keyframes. It does not show the private layout.

The earlier entry only offered an asset picker. It now includes three scrub-enabled templates, an editable title card and saved templates. Zoom and export remain next to the timeline. The library supports sharing settings by file and reviewing external edits before applying them. Tests verify undo, rejection of remote picture sources, private media exclusion and local soundtrack preservation. Parallel server rendering and a direct external assistant connection remain separate capabilities.

## Realtime drawing tools, 29 December

The signed-out workspace did not expose a canvas. I compared the [Realtime guide](https://www.krea.ai/docs/user-guide/features/realtime) side by side with [desktop](screens/preview/realtime-1440.jpg) and [phone](screens/preview/realtime-390.jpg) captures. The first pass lacked saved media, opacity, layer ordering, example labels and a direct route to animation. Adding those controls pushed the desktop footer below the viewport.

At 1440 × 900 the two canvases sit above the input switcher and a single 791-pixel drawing toolbar. At 390 × 844 the preview appears above the drawing. The tools wrap to two rows within 374 pixels. The optional layer panel expands below them. Example cards identify the source and layer count. The live time next to the preview measures browser redraws only.

[Browser tests](../tests/realtime.spec.js) exercise opacity, moving and reordering layers, shortcut keys, JSON restore, exact exported PNG pixels, saved images and the Animate handoff. Camera and display coverage uses synthetic streams. This review cannot establish physical camera behavior, continuous video generation or the dimensions of the private workspace.

## Workflow library, 29 December

Compared each selected tab side by side with its signed-out public view at 1440 × 900 and 390 × 844. The mobile implementation previously scrolled past the banner on every tab load. Desktop search occupied a separate row, pushing the cards down. Both sizes now keep the banner and active tab visible on entry. At desktop width the tabs, search, sort and filter controls share a row. Four card columns start below it. On phones the controls wrap and cards use two columns.

| Public view | Local captures | Changes and scope |
| --- | --- | --- |
| [Apps](https://www.krea.ai/nodes?tab=apps) | [Desktop](screens/preview/nodes-tab-apps-1440.jpg) · [Phone](screens/preview/nodes-tab-apps-390.jpg) | The empty library now contains nine runnable starter forms. Cards identify starter and saved versions. Filters separate browser, pixel and ComfyUI tools. Saved versions stay on the current device. |
| [Examples](https://www.krea.ai/nodes?tab=examples) | [Desktop](screens/preview/nodes-tab-examples-1440.jpg) · [Phone](screens/preview/nodes-tab-examples-390.jpg) | Cards now describe the transformation and identify OpenKrea as the source. The two original examples open their own input and rendered effect in Graph. They use the same search and sort controls as Projects. |
| [Templates](https://www.krea.ai/nodes?tab=templates) | [Desktop](screens/preview/nodes-tab-templates-1440.jpg) · [Phone](screens/preview/nodes-tab-templates-390.jpg) | Added a direct link to a blank workspace before eleven runnable graphs. The default New Workflow button still opens the connected graph pictured above it. Model labels distinguish paid and local image tools. Video and audio nodes remain open. |

[Navigation tests](../tests/node-navigation.spec.js) cover filter changes, ordering, a full browser starter run, saving an editable copy, app version isolation, a blank workspace reload and the connected starter at both screen sizes. These starter forms run locally. There is no hosted team directory.

## Quick filters, 29 December

The public Nodes tab list has no separate Quick filters view. I compared the [Nodes guide](https://www.krea.ai/docs/user-guide/features/nodes) beside the [desktop](screens/preview/nodes-tab-filters-1440.jpg) and [phone](screens/preview/nodes-tab-filters-390.jpg) editor. The previous dark chain showed only names, with input and output previews at opposite ends. It lacked an indication of each effect and a path to the graph editor.

The chain now uses a light dotted canvas and white cards with colored ports. Each stage shows its output, an adjustable effect and controls to reorder or remove it. The desktop path flows left to right. The phone turns downward and wraps the toolbar. The [handoff test](../tests/node-navigation.spec.js) compares the output before and after opening Graph, checks restored order and strength and verifies that exported app settings exclude private images.

## Files, 29 December

The signed-out Files link redirected to login. The [public interactive demonstration](https://www.krea.ai/krea-files) displayed a working file library at both widths. I compared it side by side with [desktop](screens/preview/files-1440.jpg) and [phone](screens/preview/files-390.jpg) captures of a fresh local library populated through the file picker with twelve project photographs and four folders.

The initial view exposed a single dark search row. It had no folder cards, dated groups, size controls, view switch, preview or recovery. The light work area now uses a search header, category icons, sort controls and a dated grid. Desktop has four folder columns and an adjustable five-column image grid at the captured width. Phone has two folder columns, five compact thumbnails across and a scrollable row for additional operations. Each image keeps its original proportions. The studio navigation retains its local theme. Local image and upload filters occupy the two account-dependent slots. Team shares and agent access remain outside this browser library.

[Five tests](../tests/files.spec.js) cover command search, drag into a folder, tags, restore, reconnecting missing bytes and a forced interruption between two imports followed by a reload. Checks read both ZIP variants and confirm the share archive excludes the project manifest. A simulated shelf entry tests reversible video removal. Native operating system sharing still depends on device support and user choice.

## Moodboards, 29 December

Compared the public [Moodboards entry](https://www.krea.ai/moodboards) beside [desktop](screens/preview/moodboards-1440.jpg) and [phone](screens/preview/moodboards-390.jpg). The old entry went straight into image search, with no introduction, launch control or starter collection. The new banner uses a collage from the studio gallery. Six original starters each open as a separate editable board. Home search and links carrying an image still open the matching workspace directly.

The desktop banner starts at (364, 32) with a 1044 × 412 box. Its heading starts at (404, 184) and the collection heading at (404, 500). Phone measurements are (24, 152), 342 × 490, with headings at (44, 418) and (24, 698). [Layout tests](../tests/screen-layout.spec.js) compare those landmarks and check palette transfer. A [17-image test](../tests/sequence.spec.js) verifies a missing picture can return to its place after another picture moves. The gallery uses sampled colors. Matching people, objects and semantic style requires a separate model.

## Image sessions, 29 December

Compared [Image](https://www.krea.ai/image) side by side with the [1440 desktop](screens/preview/image-1440.jpg) and [390 phone](screens/preview/image-390.jpg) captures. The public signed-out shell has no visible history. The [Image guide](https://www.krea.ai/docs/user-guide/features/krea-image) informed the local prompt groups. The studio adds session controls above results, keeps Colab separate from model selection and pins the composer above phone navigation. The first comparison showed a clipped desktop model label. The 154 × 40 selector now accommodates the label on both widths. [Browser tests](../tests/images.spec.js) verify three simulated variations stay in the named session after reload, removing a row preserves all three Files entries, and restoring it recovers the group.

## Workflow editor, 29 December

A private project cannot be viewed when signed out. I compared the public [Nodes guide](https://www.krea.ai/docs/user-guide/features/nodes) side by side with the [desktop editor](screens/preview/graph-1440.jpg) and [phone editor](screens/preview/graph-390.jpg). The guide describes controls and gestures. It does not expose the private editor's pixel coordinates.

The original graph editor had one pointer mode, no selection controls and no distinction between data types. The desktop canvas now reserves space at the left for Pan and Select, and the phone keeps those controls in the toolbar above the cards. The fit calculation includes labels, sections and the bottom action bar. Image ports use blue and text ports purple. A card's arrow offers compatible steps without dragging a wire. Desktop and touchscreen tests cover scrolling, selection, panning, grouped movement, annotation recovery, validation and save/export controls. [Details and shortcuts](creative-tools.md#organize-a-workflow) · [Interaction tests](../tests/graph-editor.spec.js)

## Workflow apps, 29 December

I compared the [app builder section of the public guide](https://www.krea.ai/docs/user-guide/features/nodes#node-app-builder) at both widths with the [1440 app](screens/preview/apps-1440.jpg) and [390 app](screens/preview/apps-390.jpg). The signed-out app link led to the home page. The guide covers simple input forms, adjustable parameters and ordered outputs. Authenticated measurements were unavailable.

The first review showed a generic page title, an empty unnamed results area and no obvious example input. The revised view shows the selected app name, version, scope, input controls and results. The graph stays in the editor. Desktop places the form left of the results. Phone stacks those panels and keeps the run button on screen. The starter’s gallery image offers a complete local example. The output provides direct PNG download, save and editing options. [Tests](../tests/app-forms.spec.js) run this browser filter at both widths, compare the PNG with the output canvas and return to the Apps tab. Other tests cover custom defaults and labels, input validation, version order and private history records.

### Media on the canvas

The [Nodes guide](https://www.krea.ai/docs/user-guide/features/nodes) describes connecting image, video and audio stages. At 1440 and 390 px the new **Media** control groups twenty-two additional cards in one picker to keep the editor toolbar above the graph. The private app view was unavailable for exact measurements. Apps keep audio inputs beside the form and show playable results with separate downloads. The expanded phone view stacks them. A long graph initially let the toolbar cover the final download. The editor now reserves space for the players and step counter and refits after running. [Checks](../tests/graph-media.spec.js) exercise an eight-step graph, saved input, export, playback, file storage and a simulated video service.

## Audio and Speech, 29 December

I compared [public Audio](https://www.krea.ai/audio) side by side at 1440 × 900 and 390 × 844 with both entry points. The first version opened a standalone file picker in [Audio](screens/preview/audio-1440.jpg) and a separate speech form. Both now open the same centered Voiceover heading, 40 px mode buttons, four voice cards and 60 px script field. [Desktop Speech](screens/preview/speech-1440.jpg) keeps all four cards visible. [Phone Audio](screens/preview/audio-390.jpg) and [phone Speech](screens/preview/speech-390.jpg) scroll the cards horizontally and wrap the voice and speed controls above the navigation. The combined view keeps the local draft separate from the paid form.

The modes open local speech, a two-track mixer, sound filters and trimming. Each example uses new writing, gradients and on-device voices. A play request can load the model. The script button only fills the form. Kokoro exposes voice and speed. Hosted music generation, sound generation, voice cloning and provider-specific stability controls are outside the local engine. [Checks](../tests/audio-room.spec.js) compare placement with the measured public tabs and cards and verify PCM effects and saved files.

## Video editing and enhancement, 29 December

I compared the [public Video guide](https://www.krea.ai/docs/user-guide/features/video), [Enhancer](https://www.krea.ai/enhancer) and its [video settings guide](https://www.krea.ai/docs/user-guide/features/enhancer#video-upscaling-settings) side by side with the local views. There was no public standalone clip editor to measure. The guide describes the shared Enhancer surface and shows where generation controls and the source picker belong. Generation remains in Video. The two local clip workspaces follow the shared file-selection pattern.

| View | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Video Editor | [Start](screens/preview/video-editor-1440.jpg) · [Edit](screens/preview/video-editor-open-1440.jpg) | [Start](screens/preview/video-editor-390.jpg) · [Edit](screens/preview/video-editor-open-390.jpg) |
| Video Enhancer | [Start](screens/preview/video-enhancer-1440.jpg) · [Compare](screens/preview/video-enhancer-open-1440.jpg) | [Start](screens/preview/video-enhancer-390.jpg) · [Compare](screens/preview/video-enhancer-open-390.jpg) |

The old drop target kept disabled settings in view and separated saved clips from upload. The new picker combines Upload and Select asset. It measures 384 × 536 on desktop and 312 × 464 on the phone. The source control opens locally saved clips and an optional editable draft. Uploaded clips reveal the transport, comparison divider, adjustments and history. Phones stack the timeline above the controls. Each tool now remembers one saved draft, including source bytes and current time. Deleting it leaves finished clips available in Files.

[Regression tests](../tests/movie-projects.spec.js) measure both layouts, restore crops and timestamps, verify that saved frames omit the comparison overlay and compare filtered pixels before and after reopening. Local processing covers crop, scaling, sharpening, softening and grain. Video AI restoration, frame interpolation and duplicate-frame repair remain open.

## Background remover, 29 December

I compared the [public tool](https://www.krea.ai/apps/background-remover) side by side with the [desktop](screens/preview/remove-1440.jpg) and [phone](screens/preview/remove-390.jpg) captures. The public upload button sat at (331, 421) on the 1440 px screen and (106, 266) on the 390 px screen. The old form went straight to a paid service. The new upload area matches that position and adds a Files picker. The square preview starts at y=96 on desktop and wraps below the controls at y=460 on mobile. The slider operates on an example processed locally.

The local tool offers edge-connected color selection for plain backgrounds, an optional on-device U²-NetP subject finder and a correction brush. A separate link opens the paid option. [Browser tests](../tests/cutout.spec.js) check upload, editing, saved pixels, transparency, the original file and workflow export.

## Vectorize, 29 December

I compared the [public vectorizer](https://www.krea.ai/apps/vectorize) with the [desktop](screens/preview/vectorize-1440.jpg) and [phone](screens/preview/vectorize-390.jpg) views. The earlier form opened an editor with no import instructions or comparison. On a 1440 px screen, the heading now starts at (144, 261) and the upload button at (331, 438), within a pixel of the reference. On a 390 px screen the heading starts at (24, 80) and the upload button at (106, 242), two pixels above the reference. A square preview moves below the upload area and stays interactive on phones.

The preview traces the local canvas, with file selection and export available without a provider. This tool uses ImageTracer and supports PNG, JPEG and WebP. The [browser checks](../tests/vector.spec.js) exercise the comparison, overlapping style changes, editable paths and transparent PNGs restored from Files.

## 3D relief, 29 December

I compared the [public 3D app](https://www.krea.ai/apps/ai-3d-model-generator) side by side with the [desktop](screens/preview/3d-1440.jpg) and [phone](screens/preview/3d-390.jpg) views. The previous tool went straight to a mesh editor with controls at the side. The 1440 px view now includes a 504 px square comparison at (732, 112), an upload action at (836, 560) and a prompt panel below it. The heading starts one pixel below the public title. The 390 px view keeps the two-line heading, 358 px comparison at (16, 281) and wide prompt action. Depth and material settings remain below the comparison.

The local relief uses image brightness on an open surface. The rotating preview uses the current drawing. Prompt input opens Image before generation. Full-object reconstruction uses a separately labeled paid form. [Reader tests](../tests/relief.spec.js) check all five export choices and the graph handoff.

## Mesh review, 29 December

I compared the [public 3D app](https://www.krea.ai/apps/ai-3d-model-generator) with the [desktop](screens/preview/mesh-1440.jpg) and [phone](screens/preview/mesh-390.jpg) entry points. The previous mesh page opened a banner and a paid form. It now has the same split comparison, image input and text draft as 3D relief. The 504 px comparison starts at (732, 112) on desktop and the 358 px comparison at (16, 281) on mobile. The extra link below the prompt reopens saved TRELLIS jobs. On desktop its height is offset so the heading stays aligned with the comparison.

A local relief is the only preview before submission. The [browser tests](../tests/mesh.spec.js) check that the image survives a return from the paid form, a dismissed confirmation sends nothing and a saved job can be checked again. Those tests simulate fal. No paid reconstruction has been verified.

## Text to video, 29 December

The signed-out [public Video page](https://www.krea.ai/video) showed a blank work area and a top model selector at both widths. The previous text-specific route opened a full-width paid banner. I compared the [desktop](screens/preview/film-1440.jpg) and [phone](screens/preview/film-390.jpg) views side by side. The selector now starts at (364, 20) and (106, 12), matching the two public positions. Its width differs by one pixel for the local model name. The paid banner no longer occupies the work area.

The bottom composer follows the public [video guide](https://www.krea.ai/docs/user-guide/features/video) and offers the studio's local Wan panel. The signed-out page did not expose authenticated controls. The [text draft checks](../tests/film.spec.js) verify local setup, edits, switching to and from a paid draft, clearing a previous prompt and reaching the stills editor without sending a request.

## Image to video, 29 December

I compared the [public image-to-video app](https://www.krea.ai/apps/image-to-video) with the [desktop](screens/preview/animate-1440.jpg) and [phone](screens/preview/animate-390.jpg) entries. The previous route led directly to a paid banner. The new desktop page puts the 784 × 441 comparison at (592, 112) and the upload overlay at (876, 497). The heading starts at (64, 335) and the prompt action at (1133, 702). At 390 px the preview starts at (16, 266) and the upload button at (16, 483). Those landmarks now match the public page. Phone movement settings appear after a picture is selected.

The moving side of the comparison uses a local camera crop. The [browser checks](../tests/animate.spec.js) verify moving and paused frames, drag-and-drop on desktop, phone upload, review of a local reference, explicit handoff to a paid draft, preservation of the edited prompt and transfer to the sequence editor. No video model ran in these checks.
