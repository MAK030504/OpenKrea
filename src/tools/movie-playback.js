import { readMovie, readSound } from './movie-reader.js'
import { encodeFrames } from './media-export.js'
import { timeline } from './restore-frames.js'
import { surface } from './references.js'

// Clip in/out belong to the source. Only "at" is on the project clock.
const finish = (clip) => clip.at + (clip.end - clip.start)
const local = (clip, time) => clip.start + Math.max(0, time - clip.at)
const covers = (clip, time) => time + 1e-9 >= clip.at && time + 1e-9 < finish(clip)
const picture = (clips, time) => clips.find((clip) => clip.visible && covers(clip, time))

async function soundtrack(settings, total, open, signal) {
  const { clips, start, end, mute, speed = 1, repeats = 1 } = settings
  if (mute) return
  // A split or duplicated video shares one decode. Each occurrence has its
  // own start and stop, including when both are audible at the same time.
  const groups = new Map()
  for (const clip of clips) {
    const from = Math.max(start, clip.at)
    const to = Math.min(end, finish(clip))
    if (clip.muted || to <= from) continue
    if (!groups.has(clip.key)) groups.set(clip.key, [])
    groups.get(clip.key).push({ at: from - start, in: local(clip, from), out: local(clip, to) })
  }
  let mix
  for (const [key, parts] of groups) {
    const { video, blob } = await open(key)
    const range = {
      start: Math.min(...parts.map((part) => part.in)),
      end: Math.max(...parts.map((part) => part.out)),
    }
    const buffer = await readSound(video, blob, range, signal)
    if (!buffer) continue
    const rate = buffer.sampleRate
    mix ??= new OfflineAudioContext(2, Math.max(1, Math.round(total * rate)), rate)
    for (const part of parts) {
      for (let pass = 0; pass < repeats; pass++) {
        const source = mix.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = speed
        source.connect(mix.destination)
        const when = (pass * (end - start) + part.at) / speed
        source.start(when, part.in - range.start, part.out - part.in)
      }
    }
  }
  const audio = await mix?.startRendering()
  signal.throwIfAborted()
  return audio
}

async function exportMovie(files, settings, render, progress, signal) {
  const { clips, width, height, start, format, frameRate } = settings
  const canvas = surface(width, height)
  const clock = timeline(settings)
  // Keep frame-by-frame export seeks independent of the preview and its
  // saved playhead. Never open a decoder for an unused file.
  const readers = new Map()
  async function open(key) {
    signal.throwIfAborted()
    if (!readers.has(key)) {
      const blob = files.get(key)?.blob
      if (!blob) throw Error('A clip is missing. Add the video again and retry.')
      readers.set(key, { blob, ...(await readMovie(blob, signal)) })
    }
    return readers.get(key)
  }
  try {
    const audio = await soundtrack(settings, clock.total, open, signal)
    const movie = await encodeFrames({
      canvas, audio, format, frameRate, signal, total: clock.total,
      progress: (percent) => progress(percent / 100),
      async draw(elapsed) {
        const time = start + clock.position(elapsed).offset
        const clip = picture(clips, time)
        const reader = clip && (await open(clip.key))
        const frame = reader ? await reader.seek(local(clip, time)) : null
        render(frame, settings, canvas, time)
      },
    })
    progress(1)
    return movie
  } finally {
    for (const reader of readers.values()) reader.close()
  }
}

export function moviePlayback({ signal, render, note, changed, options }) {
  const lifetime = new AbortController()
  const active = lifetime.signal
  let files = new Map(), playing = false, time = 0, source = null
  let animation, loading = 0, revision = 0, players = new Map()

  async function load(next) {
    active.throwIfAborted()
    const turn = ++loading
    const opened = new Map()
    stop()
    try {
      for (const [key, { blob }] of next) {
        const cached = files.get(key)
        opened.set(key, cached?.blob === blob ? cached : { blob, ...(await readMovie(blob, active)) })
        active.throwIfAborted()
        if (turn !== loading) throw new DOMException('Another video was opened.', 'AbortError')
      }
    } catch (error) {
      for (const [key, reader] of opened) if (files.get(key) !== reader) reader.close()
      throw error
    }
    pause()
    for (const [key, reader] of files) {
      if (opened.get(key) === reader) continue
      if (source === reader.video) source = null
      reader.close()
    }
    files = opened
  }

  function release(video, clip) {
    video.pause()
    if (files.get(clip.key)?.video !== video) {
      video.removeAttribute('src')
      video.load()
    }
  }
  function pause() {
    revision++
    playing = false
    cancelAnimationFrame(animation)
    for (const [video, clip] of players) release(video, clip)
    players.clear()
  }
  function stop() {
    if (!playing) return
    pause()
    changed()
  }
  function input(clip) {
    const reader = files.get(clip.key)
    if (!reader) throw Error('A clip is missing. Add the video again.')
    return reader
  }
  async function seek(seconds, atEnd = false) {
    pause()
    if (active.aborted) return
    const turn = revision
    const { clips } = options()
    const duration = Math.max(0, ...clips.map(finish))
    time = Math.max(0, Math.min(seconds, duration))
    // At the right edge keep the last frame available for stills.
    const position = atEnd || time === duration ? Math.max(0, time - 1e-6) : time
    const clip = picture(clips, position)
    let frame = null
    try {
      if (clip) frame = await input(clip).seek(local(clip, position))
    } catch (error) {
      if (turn === revision) note(error.message)
    }
    if (turn !== revision) return
    source = frame
    changed()
  }

  function sync({ clips, mute, speed = 1 }) {
    const top = picture(clips, time)
    const next = new Map()
    source = top ? input(top).video : null
    if (top) next.set(source, top)
    for (const clip of clips) {
      if (mute || clip.muted || clip === top || !covers(clip, time)) continue
      // Overlapping copies can play different offsets of the same source.
      // Reserve the preloaded element for the picture.
      const video = input(clip).video
      if (next.has(video)) {
        const copy = [...players].find(([v, other]) => v !== video && other.id === clip.id)
        next.set(copy?.[0] ?? video.cloneNode(), clip)
      } else next.set(video, clip)
    }
    const previous = players
    players = next
    for (const [video, clip] of previous) if (!next.has(video)) release(video, clip)
    for (const [video, clip] of next) {
      const last = previous.get(video)
      const offset = local(clip, time)
      // A plain split has continuous source time and needs no new seek.
      const cut = !last || Math.abs(clip.start - clip.at - (last.start - last.at)) > 1e-6
      video.muted = mute || clip.muted
      video.preservesPitch = false
      if (video.playbackRate !== speed) video.playbackRate = speed
      if (cut || (!video.seeking && Math.abs(video.currentTime - offset) > 0.08)) {
        video.currentTime = offset
      }
      if (video.paused) {
        const turn = revision
        video.play().catch((error) => {
          if (turn !== revision || !players.has(video)) return
          stop()
          note(error.message)
        })
      }
    }
  }

  function play() {
    if (playing || active.aborted) return
    const { start, end } = options()
    if (end <= start) return note('End must be after start.')
    if (time < start || time >= end) time = start
    revision++
    playing = true
    let previous = performance.now(), pass = 0
    function tick(now) {
      const settings = options()
      const { start, end, speed = 1, repeats = 1 } = settings
      time = Math.max(start, time + Math.max(0, now - previous) * speed / 1000)
      previous = now
      while (time >= end) {
        if (++pass >= repeats || end <= start) return seek(end, true)
        time -= end - start
      }
      try {
        sync(settings)
        animation = requestAnimationFrame(tick)
        changed()
      } catch (error) {
        stop()
        note(error.message)
      }
    }
    tick(previous)
  }

  function close() {
    lifetime.abort()
    pause()
    for (const reader of files.values()) reader.close()
    files.clear()
    source = null
  }
  signal.addEventListener('abort', close, { once: true, signal: active })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  }, { signal: active })
  if (signal.aborted) close()

  return {
    load, seek, play, stop, close,
    get playing() { return playing },
    get time() { return time },
    get source() { return source },
    export(settings, progress, cancel) {
      return exportMovie(files, settings, render, progress, AbortSignal.any([active, cancel]))
    },
  }
}
