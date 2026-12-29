# Omniclip

[omni-media/omniclip](https://github.com/omni-media/omniclip/tree/cbe581a4a788d9982ffd4a10025c678f9e8707d6)
at cbe581a4a788d9982ffd4a10025c678f9e8707d6 (1.1.3), MIT per the repository LICENSE.
The icon sets keep their own licences in s/icons.

Copied the Lit timeline, track and clip views, editing controllers, state, actions,
time selection, shortcuts toolbar, filmstrip, waveforms, and their supporting files
from the pinned Git tree. The npm entry initializes PostHog and imports the
networked application. The source subset avoids shipping that entry, rooms,
landing pages, the example video, account links, WebRTC, CDN imports, GSAP,
the Pixi effects panels and the downloadable FFmpeg build.

The included patches are **already applied**. To refresh, copy the matching files
from the new Git tree, retaining the local s/context/context.ts Nexus entry,
then apply local.patch and media.patch with git apply from this directory.
local.patch connects edit actions to the local store and removes room and
compositor hooks. media.patch supplies browser-owned file URLs and native
decoding. The sole app adapter is src/tools/video-timeline.js. OpenKrea supplies
the clip inspector, WebCodecs renderer and Files storage.

Apply controls.patch last. It keeps trimming and ruler positions in sync with the
embedded scroll area, releases ruler listeners, respects locks, labels track
switches and uses the host typeface and import command.
