import { pipeline, Tensor } from '@huggingface/transformers'
import { levels, pieces } from './cuts'
/* Speech to words, on this device and off the main thread so the editor stays smooth. Whisper base (Apache 2.0) downloads once. */
const RATE = 16000, MODEL = 'onnx-community/whisper-base_timestamped', say = (m: any) => (self as any).postMessage(m)
let pipe: Promise<any> | null = null
self.onmessage = async ({ data: { id, pcm } }: MessageEvent<{ id: string; pcm: Float32Array }>) => {
  try {
    const got: Record<string, [number, number]> = {}
    pipe ??= pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm', progress_callback: (p: any) => { if (p.status === 'progress' && p.total) { got[p.file] = [p.loaded, p.total]; const v = Object.values(got); say({ id, note: `Getting ready ${Math.round((100 * v.reduce((n, x) => n + x[0], 0)) / Math.max(77e6, v.reduce((n, x) => n + x[1], 0)))}%` }) } } } as any)
    pipe.catch(() => { pipe = null }); const hear = await pipe, l = levels(pcm, RATE), parts = pieces(l), words: any[] = []; let language = ''
    for (const [i, [a, b]] of parts.entries()) {
      say({ id, note: `Listening ${Math.round((100 * i) / parts.length)}%` }); const part = pcm.slice(a * RATE, b * RATE); if (levels(part, RATE).every(v => v < 0.003)) continue
      language ||= await tongue(hear, part)
      const r = await hear(part, { return_timestamps: 'word', language, task: 'transcribe' })
      for (const c of r.chunks ?? []) { const [x, y] = c.timestamp, from = a + (x ?? 0), to = Math.min(b, a + (y ?? (x ?? 0) + 0.3)); if (c.text.trim() && !/^\s*[[(♪*]/.test(c.text) && from < b) words.push({ t: c.text, a: Math.round(from * 100) / 100, b: Math.round(Math.max(to, from + 0.05) * 100) / 100 }) }
    }
    say({ id, words })
  } catch (x: any) { console.error(x); say({ id, error: String(x?.message ?? x) }) }
}
/** The model's first guess names the language: compare only the language marks. */
async function tongue(hear: any, part: Float32Array) {
  const { input_features } = await hear.processor(part), g = hear.model.generation_config, { logits } = await hear.model({ input_features, decoder_input_ids: new Tensor('int64', BigInt64Array.of(BigInt(g.decoder_start_token_id)), [1, 1]) })
  const best = Object.entries(g.lang_to_id as Record<string, number>).reduce((x, y) => (logits.data[y[1]] > logits.data[x[1]] ? y : x)); return best[0].replace(/[<|>]/g, '')
}
