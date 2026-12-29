// Keep ImageTracer in a replaceable worker so a large trace never blocks navigation.
import tracer from 'imagetracerjs'

function trace({ pixels, colors, detail, mode, threshold, clear }) {
  const { width, height, data } = pixels
  const options = {
    numberofcolors: colors,
    pathomit: 25 - detail,
    roundcoords: 2,
    viewbox: true,
    strokewidth: 0.5,
  }
  if (mode === 'ink') {
    // Quantization can wash out line art. Map to a fixed black and white palette
    // before tracing and reserve a transparent entry for existing cutouts.
    for (let i = 0; i < data.length; i += 4) {
      const light = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
      const visible = data[i + 3] >= 128 && !(clear && light >= threshold)
      const value = visible && light >= threshold ? 255 : 0
      data[i] = data[i + 1] = data[i + 2] = value
      data[i + 3] = visible ? 255 : 0
    }
    options.colorquantcycles = 1
    options.pal = [
      { r: 0, g: 0, b: 0, a: 0 },
      { r: 0, g: 0, b: 0, a: 255 },
      { r: 255, g: 255, b: 255, a: 255 },
    ]
  } else if (mode === 'smooth') {
    Object.assign(options, { ltres: 0.01, rightangleenhance: false, linefilter: true })
  }
  // A clear margin can fall between the initial color samples. Include a
  // transparent swatch so the margin is never guessed from an opaque color.
  if (mode !== 'ink') {
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) {
        options.pal = tracer.samplepalette2(colors - 1, pixels)
        options.pal.push({ r: 0, g: 0, b: 0, a: 0 })
        break
      }
    }
  }
  const drawing = tracer.imagedataToTracedata(pixels, options)
  // Transparent paths can still intercept selections in a vector editor.
  drawing.palette.forEach(({ a }, index) => {
    if (!a) drawing.layers[index] = []
  })
  const output = tracer.getsvgstring(drawing, options)
  // ImageTracer chooses either a viewBox or fixed intrinsic dimensions. Both
  // are useful when importing into a layout app or decoding for a PNG.
  return output.replace('<svg ', `<svg width="${width}" height="${height}" `)
}

self.onmessage = ({ data }) => {
  try {
    self.postMessage(trace(data))
  } catch {
    self.postMessage(null)
  }
}
