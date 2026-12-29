// miniPaint's worker expects a fresh ImageData. JSManipulate edits in place.
import {
  BlurFilter, ContrastFilter, EdgeFilter, EmbossFilter, OilFilter,
  PixelationFilter, RGBAdjustFilter, SaturationFilter, SharpenFilter, SolarizeFilter,
} from '../../../../jsmanipulate/filters.js'
import { map_colors, dither_colors } from './quantize.js'

function copy({data, width, height}) {
  return new ImageData(new Uint8ClampedArray(data), width, height)
}
function apply(Filter, image, settings) {
  const result = copy(image)
  new Filter().filter(result, settings)
  return result
}
const blur = (image, amount) => apply(BlurFilter, image, { amount })
export default {
  GaussianBlur: blur,
  StackBlur: blur,
  BoxBlur(image, across, down, power) {
    const result = copy(image)
    const filter = new BlurFilter()
    const scale = Math.sqrt(power)
    if (+across) filter.filter(result, {amount: across * scale, horizontal: true})
    if (+down) filter.filter(result, {amount: down * scale, vertical: true})
    return result
  },
  Oil: (image, range, levels) => apply(OilFilter, image, {range, levels}),
  Mosaic: (image, size) => apply(PixelationFilter, image, {size}),
  Edge: image => apply(EdgeFilter, image),
  Emboss: image => apply(EmbossFilter, image),
  Solarize: image => apply(SolarizeFilter, image),
  Sharpen: (image, strength) => apply(SharpenFilter, image, {weight: strength / 5}),
  // The vintage and tilt-shift tools use only these three parameters.
  HSLAdjustment: (image, _, saturation) => apply(SaturationFilter, image, {amount: 1 + saturation / 100}),
  BrightnessContrastPhotoshop: (image, _, contrast) => apply(ContrastFilter, image, {amount: 1 + contrast / 100}),
  ColorTransformFilter: (image, r, g, b, _, red) => apply(RGBAdjustFilter, image, {red: r + red / 128, green: g, blue: b}),
  MapColors(image, palette, grey) {
    const output = copy(image)
    map_colors(output.data, palette, grey)
    return output
  },
  DitherColors(image, palette, grey) {
    const output = copy(image)
    dither_colors(output.data, output.width, output.height, palette, grey)
    return output
  },
}
