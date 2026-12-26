<h1 align="center">OpenKrea</h1>

<p align="center">
  <strong>An open-source Krea AI alternative for real-time drawing and image generation.</strong><br>
  Sketch the composition, explore different styles, and refine the image on one canvas.
</p>

<p align="center">
  <a href="#one-sketch-two-finishes">Canvas example</a> ·
  <a href="#planned-workflows">Planned workflows</a> ·
  <a href="https://github.com/imagine-art/OpenKrea/issues/new">Suggest a use case</a> ·
  <a href="https://discord.gg/ETFn9MzWvG">ImagineArt Discord</a>
</p>

![A blue vase and a red poppy on yellow, shown as a rough crayon sketch, a painted illustration, and a studio photograph.](docs/images/poppy.jpg)

*Concept art for the proposed canvas. These images were made separately from OpenKrea.*

**Project status: Planning.** [ImagineArt](https://oss.imagine.art) is designing OpenKrea. This repository contains the project outline and visual example. There’s no app or model download yet.

## One sketch, two finishes

Draw a blue curve for a vase, a green stroke for a stem, and a red circle for a poppy. The sketch tells the model where everything goes. The prompt describes how it should look.

| Try this direction | Keep from the sketch | Change in the preview |
| --- | --- | --- |
| **Gouache poster** | The curve of the vase and the angle of the stem | Flat cobalt paint, visible brushstrokes, a crisp shadow |
| **Product photograph** | The same silhouette and yellow backdrop | Glazed ceramic, translucent petals, hard afternoon sunlight |

The test for a useful live canvas is simple. Drag the flower to the left. The preview should follow your stroke without turning the vase into a different object.

## Planned workflows

- **Real-time canvas.** Draw, erase, or move shapes while an image preview updates alongside the sketch.
- **Image-to-image editing.** Start from an existing photo or illustration and adjust how closely the result follows it.
- **Style and detail.** Compare variations, enhance texture, and upscale the version you choose.
- **Image-to-video.** Use a finished frame as the starting point for motion.

We plan to support local models and hosted providers with your own API keys. Model support, hardware requirements, and preview speed still need testing.

## Help shape the canvas

[Share a drawing task](https://github.com/imagine-art/OpenKrea/issues/new) and tell us which details should stay fixed when you edit. If you already use a local model, include its name, your GPU, and the canvas size you work at.

To follow releases, choose **Watch → Custom → Releases** on GitHub.

---

OpenKrea is an independent ImagineArt project. It has no affiliation with Krea AI.
