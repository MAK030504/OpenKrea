import { wav } from '../src/tools/wave-file.js'

export async function fixture() {
  // One second of deterministic broadband noise between two silent intervals.
  const samples = new Float32Array(48000)
  let seed = 48
  for (let i = 4800; i < 38400; i++) {
    seed = (seed * 16807) % 2147483647
    samples[i] = (seed / 2147483647 - 0.5) * 0.6
  }
  const file = wav(
    {
      sampleRate: 48000,
      numberOfChannels: 1,
      length: samples.length,
      getChannelData: () => samples,
    },
    0,
    1,
    1,
    false,
  )
  return {
    name: 'sample.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(await file.arrayBuffer()),
  }
}
