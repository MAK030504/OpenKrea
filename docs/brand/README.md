# OpenKrea Brand Kit

<p><img src="mark.svg" width="88" alt="OpenKrea mark"></p>

| File | Use |
| :--- | :--- |
| `mark.svg` / `mark.png` | Square app icon (`256×256` SVG / `512×512` PNG) |
| `logo-on-light.svg` / `logo-on-dark.svg` | Outlined dual-theme wordmarks |
| [studio-light.webp](studio-light.webp) / [studio-dark.webp](studio-dark.webp) | 1680 × 364 README banners with artwork from Home, Realtime and Video Editor |
| [hero-banner.webp](hero-banner.webp) | 1600 × 900 still life with a locally generated teapot |
| [canvas-showcase.webp](canvas-showcase.webp) | 1600 × 900 comparison of the Poppies drawing and three canvas effects |
| [social-preview.png](social-preview.png) | 1280 × 640 social preview using the teapot and pixel apple |

The [media inventory](../media-sources.md) lists each source and its terms. To rebuild the still life, print comparison and social preview, install dependencies with `npm ci` and run `node docs/brand/build.mjs` from the project root. The [renderer](build.mjs) uses a local Chromium or Chrome installation with networking disabled. It reads the saved image outputs and runs the same print effects as the editor.

Updating the file in this repository does not change a social preview uploaded separately to a hosting service.
