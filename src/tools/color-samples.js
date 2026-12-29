/** Group nearby colors without letting a transparent border dominate the brand palette. */
export function palette(image) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 100
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, 100, 100)
  const data = ctx.getImageData(0, 0, 100, 100).data
  const bins = new Map()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 127) continue
    const key = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5)
    const entry = bins.get(key) || [0, 0, 0, 0]
    for (let c = 0; c < 3; c++) entry[c] += data[i + c]
    entry[3]++
    bins.set(key, entry)
  }
  const colors = []
  for (const entry of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    const color = entry.slice(0, 3).map((c) => Math.round(c / entry[3]))
    if (colors.some((p) => Math.hypot(...p.map((c, i) => c - color[i])) < 69)) continue
    colors.push(color)
    if (colors.length === 6) break
  }
  return colors.map((color) => '#' + color.map((c) => c.toString(16).padStart(2, '0')).join(''))
}
