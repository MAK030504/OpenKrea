// Parse uploaded MP4 and MOV containers locally without uploading or remuxing them.
export async function inspectTracks(blob) {
  const { createFile, MP4BoxBuffer } = await import('mp4box')
  const file = createFile(false)
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(await blob.arrayBuffer(), 0), true)
  file.flush()
  const { videoTracks, audioTracks } = file.getInfo()
  const track = videoTracks?.[0]
  const seconds = track?.samples_duration / track?.timescale
  if (!track?.nb_samples || !(seconds > 0)) throw Error('Choose a video with readable frame timing.')
  return {
    fps: track.nb_samples / seconds,
    audio: audioTracks.some((item) => item.nb_samples > 0),
  }
}
