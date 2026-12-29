// @fal-ai/client 1.11.0, LipSyncV2Input / OmniV2VEditInput / FluxLoraInput.
// The SDK owns file uploads and the queue. No client-defined endpoint or request options.
export function lipSettings({ lipModel = 'lipsync-2', sync = 'cut_off' }) {
  if (!['lipsync-2', 'lipsync-2-pro'].includes(lipModel) ||
      !['cut_off', 'loop', 'bounce', 'silence', 'remap'].includes(sync))
    throw Error('Choose a lip sync model and a supported duration setting.')
  return { model: lipModel, sync_mode: sync }
}

export function styleSettings({ path, scale = 1, shape = 'landscape_4_3', seed, format = 'jpeg' }) {
  if (typeof path !== 'string' || !/^https:\/\/(?:[\w-]+\.)*fal\.media\/[^\s]+$/.test(path))
    throw Error('Choose a completed FLUX style or a fal.media weights link.')
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1.5)
    throw Error('Set style strength between 1% and 150%.')
  return { ...pictureSettings({ shape, seed, format }), loras: [{ path, scale }] }
}

export function pictureSettings({ shape, seed, format }) {
  if (!['square_hd', 'portrait_4_3', 'portrait_16_9', 'landscape_4_3', 'landscape_16_9'].includes(shape) ||
      !['jpeg', 'png'].includes(format)) throw Error('Choose an image shape and file type.')
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 2147483647))
    throw Error('Choose a seed from 0 to 2147483647.')
  return { image_size: shape, output_format: format, ...(seed !== undefined && { seed }) }
}
