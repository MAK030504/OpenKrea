// Adapted for Canvas from Real-ESRGAN a4abfb29 (BSD-3-Clause) tile_process
// and Diffusers 487cf638 examples/community/tiled_upscaling.py (Apache-2.0).
// Copyright 2025 Peter Willemsen <peter@codebuffet.co>. All rights reserved.
// Notices and modifications in public/licenses/{Real-ESRGAN,enhancer}.txt.

// Compute the tiles in final pixels, with a small model context around each.
// Spread a partial last row or column over its neighbours to avoid slivers.
export function tilePlan(width, height, edge, pad = Math.floor(edge / 8)) {
  if (![width, height, edge, pad].every(Number.isSafeInteger) ||
      Math.min(width, height, edge) < 1 || pad < 0 || pad * 4 > edge)
    throw Error('Invalid image or tile dimensions.')
  const count = (n) => n <= edge ? 1 : Math.ceil(n / (edge - 2 * pad))
  const cols = count(width), rows = count(height)
  const cuts = (n, count) => Array.from({ length: count + 1 }, (_, i) => Math.floor(i * n / count))
  const xs = cuts(width, cols), ys = cuts(height, rows)
  const tiles = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = Math.max(xs[i] - pad, 0), y = Math.max(ys[j] - pad, 0)
      tiles.push({
        x, y,
        width: Math.min(xs[i + 1] + pad, width) - x,
        height: Math.min(ys[j + 1] + pad, height) - y,
        left: i ? 2 * pad : 0,
        top: j ? 2 * pad : 0,
      })
    }
  }
  return { tiles, xs: xs.slice(1, -1), ys: ys.slice(1, -1) }
}

// Linear overlap mask, like make_transparency_mask. Preserve outer borders.
// Only fade incoming edges. The outgoing tile stays opaque under the ramp.
// Horizontal neighbours are composited into a row before the vertical pass,
// so four-way intersections get the product of the two independent ramps.
export function fadeEdge(ctx, dx, dy) {
  if (!dx && !dy) return
  const gradient = ctx.createLinearGradient(0, 0, dx, dy)
  gradient.addColorStop(0, 'transparent')
  gradient.addColorStop(1, 'black')
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}
