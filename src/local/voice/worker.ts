import { fetchVerified, withModel } from '../vendor/massless/model-runtime.js';
import { readDictionary, sentences } from './english.ts';
import { speechFiles, voices } from './files.ts';
import { blend, turns, type Direction } from './design.ts';
import { speakLine, wave } from './kokoro.ts';

let words: Map<string, string> | undefined;
const progress = (fraction: number, label: string) => self.postMessage({ status: label.startsWith('Downloading') ? `${label} · ${Math.round(fraction * 100)}%` : label });

self.onmessage = async ({ data }: MessageEvent<{ text: string; direction?: Direction; voice: string; speed: number; localFiles?: boolean }>) => {
  try {
    if (!Object.hasOwn(voices, data.voice)) throw new Error('Choose a voice first.');
    if (!/[a-z0-9]/i.test(data.text.normalize('NFKD'))) throw new Error('Enter English words or numbers.');
    const direction = data.direction;
    if (direction && (direction.authorized !== true || !['dialogue', 'design'].includes(direction.mode) ||
        !Object.hasOwn(voices, direction.other) || direction.other === data.voice))
      throw Error('Choose a different second voice and confirm permission.');
    const script = direction?.mode === 'dialogue' ? turns(data.text) : [data.text];
    const { dictionary, kokoro, voice: style } = speechFiles(data.voice as keyof typeof voices, data.localFiles);
    words ??= readDictionary(new TextDecoder().decode(await fetchVerified(dictionary, 'pronunciations', progress)));
    const base = new Float32Array(await fetchVerified(style, 'voice', progress));
    const other = direction
      ? new Float32Array(await fetchVerified(speechFiles(direction.other as keyof typeof voices, data.localFiles).voice, 'second voice', progress))
      : base;
    const primary = direction?.mode === 'design' ? blend(base, other, direction.percent) : base;
    const lines = script.flatMap((turn, i) =>
      sentences(turn, words!).map((line) => ({ line, voice: i % 2 ? other : primary })));
    const parts = [];
    for (const [i, { line, voice }] of lines.entries()) {
      parts.push(await withModel(kokoro, (entry) => {
        progress(0, `Speaking · ${i + 1} of ${lines.length}`);
        return speakLine(entry, line, voice, data.speed);
      }, progress));
    }
    self.postMessage({ blob: wave(parts) });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    const error = /^(Enter 2|Enter English|Choose a voice|Could not verify|Could not get this tool|The voice made)/.test(message) ? message
      : /memory|bad_alloc|Aborted|RangeError/i.test(message) ? 'Not enough memory. Try a shorter text.'
      : 'This browser could not make speech. Try a different browser.';
    self.postMessage({ error });
  }
};
