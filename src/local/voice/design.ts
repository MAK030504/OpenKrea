// Kokoro style-vector blend ported from examples/with_blending.py at
// thewh1teagle/kokoro-onnx@7b80126c. MIT, see public/licenses/kokoro-onnx.txt.
// The entire length-indexed table is blended before Kokoro selects a row.
export type Direction = {
  mode: 'dialogue' | 'design'
  other: string
  percent: number
  authorized: boolean
}

export function blend(base: Float32Array, other: Float32Array, percent: number) {
  if (base.length !== other.length || !Number.isInteger(percent) || percent < 1 || percent > 99)
    throw Error('Choose a voice blend between 1 and 99 percent.')
  const weight = percent / 100
  return base.map((sample, index) => sample * (1 - weight) + other[index]! * weight)
}

export function turns(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length < 2 || lines.length > 24 || lines.some((line) => !/[a-z0-9]/i.test(line.normalize('NFKD'))))
    throw Error('Enter 2 to 24 lines of dialogue, one turn per line.')
  return lines
}
