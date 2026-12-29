// ImageToMask uses the red channel. The editor supplies a grayscale PNG with
// white for edits and black for the parts the person wants to keep.
import { imageSize } from 'image-size'

const maxMask = 4 * 1024 * 1024
function readImage(data, mask) {
  const error = mask ? 'Use a grayscale PNG selection up to 4 MiB.' : 'Choose a PNG, JPEG or WebP reference.'
  if (typeof data !== 'string' || !data.startsWith('data:image/')) throw Error(error)
  const match = /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(data)
  if (!match || (mask && match[1] !== 'png')) throw Error(error)
  const bytes = Buffer.from(match[2], 'base64')
  if (mask && bytes.length > maxMask) throw Error(error)
  let dims
  try {
    dims = imageSize(bytes)
  } catch {
    throw Error(error)
  }
  if (
    !dims.width ||
    !dims.height ||
    dims.width * dims.height > 24_000_000 ||
    (dims.type === 'jpg' ? 'jpeg' : dims.type) !== match[1]
  )
    throw Error(error)
  return { dims, bytes }
}

// Validate both images before uploading either of them.
export function selection({ image, mask }) {
  if (mask === undefined) return
  if (!image) throw Error('Choose a picture before adding a selection.')
  const original = readImage(image, false)
  const selected = readImage(mask, true)
  if (original.dims.width !== selected.dims.width || original.dims.height !== selected.dims.height)
    throw Error('The selection must match the size of the picture. Make a new selection and retry.')
  return selected.bytes
}

export function maskedGraph(graph, file) {
  if (!file) return graph
  const node = (name) => Object.entries(graph).find(([, n]) => n.class_type === name)
  const scale = node('ImageScale')
  const sampler = node('KSampler')?.[1].inputs
  const save = node('SaveImage')?.[1].inputs
  if (!scale || !sampler || !save) throw Error('Choose an image editing model and a reference.')
  const { width, height, crop } = scale[1].inputs
  graph['910'] = { class_type: 'LoadImage', inputs: { image: file } }
  graph['911'] = {
    class_type: 'ImageScale',
    inputs: {
      image: ['910', 0],
      upscale_method: 'nearest-exact',
      width,
      height,
      crop,
    },
  }
  graph['912'] = { class_type: 'ImageToMask', inputs: { image: ['911', 0], channel: 'red' } }
  graph['913'] = {
    class_type: 'SetLatentNoiseMask',
    inputs: {
      samples: sampler.latent_image,
      mask: ['912', 0],
    },
  }
  sampler.latent_image = ['913', 0]
  // Constrain both sampling and the final pixels. Decoding alone can shift
  // colours even where no noise was added.
  graph['914'] = {
    class_type: 'ImageCompositeMasked',
    inputs: {
      destination: [scale[0], 0],
      source: save.images,
      x: 0,
      y: 0,
      resize_source: false,
      mask: ['912', 0],
    },
  }
  save.images = ['914', 0]
  return graph
}
