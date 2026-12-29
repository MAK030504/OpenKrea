// Adapted from Gokhan Egri's VisualHull.ipynb, dcf00947, MIT (public/LICENSE-visual-hull.txt).
// Use orthographic front, right and top projections instead of calibrated intrinsics.
// Accept an alpha channel or a light backdrop, and accumulate directly into the
// three.js scalar field. Two empty cells at the boundaries close each surface.
export function silhouette(rgba, cutoff = 20) {
  const mask = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < mask.length; i++) {
    const at = 4 * i
    const foreground = Math.max(255 - rgba[at], 255 - rgba[at + 1], 255 - rgba[at + 2]) > cutoff
    mask[i] = rgba[at + 3] >= 128 && foreground ? 1 : 0
  }
  return mask
}

export function accumulate(field, size, front, right, top) {
  const n = size - 4
  let index = 0
  for (let z = 0; z < n; z++) {
    for (let y = 0; y < n; y++) {
      const row = (n - 1 - y) * n
      const offset = ((z + 2) * size + y + 2) * size + 2
      const side = right ? right[row + n - 1 - z] : 0
      for (let x = 0; x < n; x++) {
        const votes = front[row + x] + side + (top ? top[z * n + x] : 0)
        field[offset + x] = votes
        index = Math.max(index, votes)
      }
    }
  }
  // With up to three aligned views every silhouette must agree.
  const required = 1 + Number(!!right) + Number(!!top)
  if (index < required) throw Error('The outlines do not overlap. Center each subject on a white or transparent background.')
  return required - 0.5
}
