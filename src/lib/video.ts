import type { Clip, Doc, Music, Said } from './types'
import { assetIdsIn, dehydrate, getAsset, kv, putAsset } from './db'
import { kept, lasts, levels, toSource } from './cuts'
/* A video on a page is a picture (its first frame) that also carries a clip. Crop, frames, looks, thumbnails and still
   exports use the picture. Only playing and MP4/GIF export read the video itself. Nothing leaves the device. */
export const MAX_SECONDS = 600
const ext = (f: File) => f.name.split('.').pop()!.toLowerCase()
export const isVideo = (f: File) => f.type.startsWith('video/') || /^(mp4|mov|webm|mkv|m4v)$/.test(ext(f))
export const isAudio = (f: File) => f.type.startsWith('audio/') || /^(mp3|m4a|wav|aac|ogg|flac)$/.test(ext(f))
const lib = () => import('mediabunny')
async function read(b: Blob) { const m = await lib(); return { m, input: new m.Input({ source: new m.BlobSource(b), formats: m.ALL_FORMATS }) } }
async function blobOf(src: string) { const id = assetIdsIn(dehydrate(`"${src}"`))[0], b = id && (await getAsset(id)); if (!b) throw new Error('This video could not be found'); return b }
const jpeg = (c: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> => 'convertToBlob' in c ? c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }) : new Promise((r, x) => c.toBlob(b => (b ? r(b) : x(new Error('This video could not be read'))), 'image/jpeg', 0.92))

/** Store a video and describe it. Frames are kept to 1920 px, which is what exports use. */
export async function importVideo(f: File): Promise<{ clip: Clip; poster: string }> {
  const { m, input } = await read(f)
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null); if (!track) throw new Error('This video could not be read.')
    if (!(await track.canDecode())) throw new Error('This device cannot play this kind of video. Convert it to MP4 (H.264) first.')
    const dw = await track.getDisplayWidth(), dh = await track.getDisplayHeight(), k = Math.min(1, 1920 / Math.max(dw, dh)), w = Math.max(2, Math.round((dw * k) / 2) * 2), h = Math.max(2, Math.round((dh * k) / 2) * 2)
    const length = await input.computeDuration(), first = Math.max(0, await track.getFirstTimestamp()), at = await new m.CanvasSink(track, { width: w, height: h, fit: 'fill' }).getCanvas(first); if (!at || !(length > 0)) throw new Error('This video could not be read.')
    const sound = await input.getPrimaryAudioTrack(), poster = await putAsset(await jpeg(at.canvas))
    // MOV and MP4 share a container; players accept it under the MP4 name.
    const src = await putAsset(new Blob([f], { type: ext(f) === 'webm' || ext(f) === 'mkv' ? 'video/webm' : 'video/mp4' }))
    return { poster, clip: { src: 'asset:' + src, poster: 'asset:' + poster, w, h, length, start: 0, end: Math.min(length, MAX_SECONDS), volume: 1, sound: !!sound && (await sound.canDecode()) } }
  } finally { input.dispose() }
}
export async function importMusic(f: File): Promise<Music> {
  const { input } = await read(f)
  try { const t = await input.getPrimaryAudioTrack().catch(() => null); if (!t || !(await t.canDecode())) throw new Error('This sound file could not be read.') } finally { input.dispose() }
  return { src: 'asset:' + (await putAsset(new Blob([f], { type: f.type.startsWith('audio/') ? f.type : 'audio/mpeg' }))), name: f.name.replace(/\.[^.]+$/, ''), volume: 0.6 }
}
export async function posterAt(c: Clip, t: number) {
  const { m, input } = await read(await blobOf(c.src))
  try { const track = (await input.getPrimaryVideoTrack())!, s = await new m.CanvasSink(track, { width: c.w, height: c.h, fit: 'fill' }).getCanvas(Math.max(t, await track.getFirstTimestamp())); return s && (await jpeg(s.canvas)) } finally { input.dispose() }
}
/** Small frames across the whole video, for the trim strip. */
export async function filmstrip(c: Clip, n: number, each: (i: number, url: string) => void, alive: () => boolean) {
  const { m, input } = await read(await blobOf(c.src))
  try {
    const track = (await input.getPrimaryVideoTrack())!, first = await track.getFirstTimestamp(), h = 88, w = Math.max(2, Math.round((h * c.w) / c.h)); let i = 0
    for await (const s of new m.CanvasSink(track, { width: w, height: h, fit: 'fill' }).canvasesAtTimestamps(Array.from({ length: n }, (_, k) => Math.max(first, ((k + 0.5) / n) * c.length)))) { if (!alive()) break; if (s) { const d = document.createElement('canvas'); d.width = w; d.height = h; d.getContext('2d')!.drawImage(s.canvas, 0, 0); each(i, d.toDataURL('image/jpeg', 0.7)) } i++ }
  } finally { input.dispose() }
}
/** Exact frames, in order, for export. After the trimmed end the last frame holds. */
export async function frames(c: Clip, times: number[]) {
  const { m, input } = await read(await blobOf(c.src)), track = (await input.getPrimaryVideoTrack())!, first = await track.getFirstTimestamp()
  const it = new m.CanvasSink(track, { width: c.w, height: c.h, fit: 'fill', poolSize: 3 }).canvasesAtTimestamps(times.map(t => Math.max(first, toSource(c, t))))
  return { next: async () => (await it.next()).value?.canvas as HTMLCanvasElement | undefined, close: async () => { await it.return(undefined as any); input.dispose() } }
}
/** Real-time playback for the editor and for presenting. */
export class Live {
  readonly el = document.createElement('video'); readonly canvas = document.createElement('canvas'); private g: CanvasRenderingContext2D
  constructor(readonly clip: Clip) { this.canvas.width = clip.w; this.canvas.height = clip.h; this.g = this.canvas.getContext('2d')!; this.loaded.catch(() => {}); this.el.playsInline = true; this.el.preload = 'auto'; this.el.volume = clip.volume; this.el.src = clip.src }
  /** False until the video has a frame to show, so the still picture stays up instead of a black flash. */
  paint() { if (this.el.readyState < 2) return false; this.g.drawImage(this.el, 0, 0, this.canvas.width, this.canvas.height); return true }
  private when(ev: string) { return new Promise<void>((r, x) => { this.el.addEventListener(ev, () => r(), { once: true }); this.el.addEventListener('error', () => x(new Error('This video could not be played')), { once: true }) }) }
  /** Reported once in a video's life, so it is noted from the start. Asking later, in the middle of a seek, would wait for ever. */
  private loaded = this.when('loadeddata')
  /** Before a video has loaded, asking for 0 seconds never reports back, so wait for it to load first. */
  async seek(t: number) {
    await this.loaded; if (Math.abs(this.el.currentTime - t) >= 0.001) this.el.currentTime = t
    if (this.el.seeking) await this.when('seeked')
  }
  /** Keep the video in step with the page clock. */
  sync(t: number) {
    if (t >= lasts(this.clip)) { this.el.pause(); return }
    const at = toSource(this.clip, t), now = this.el.currentTime, jump = this.clip.cuts?.some(([, b]) => now < b - 0.02 && at >= b)
    if ((jump || Math.abs(now - at) > 0.35) && !this.el.seeking) this.el.currentTime = at
    if (this.el.paused) this.el.play().catch(() => {})
  }
  close() { this.el.pause(); this.el.removeAttribute('src'); this.el.load() }
}

/* ---------- sound ---------- */
const RATE = 48000
/** One continuous stretch of sound at its own sample rate. Joining the pieces first avoids clicks. */
async function sound(src: string, from: number, to: number): Promise<AudioBuffer | null> {
  const { m, input } = await read(await blobOf(src))
  try {
    const t = await input.getPrimaryAudioTrack(); if (!t || !(await t.canDecode())) return null
    const end = Math.min(to, await input.computeDuration([t])); if (end <= from) return null
    const rate = await t.getSampleRate(), ch = Math.min(2, await t.getNumberOfChannels()), out = new AudioBuffer({ length: Math.ceil((end - from) * rate), numberOfChannels: ch, sampleRate: rate })
    for await (const { buffer, timestamp } of new m.AudioBufferSink(t).buffers(from, end)) {
      const at = Math.round((timestamp - from) * rate), skip = Math.max(0, -at), put = Math.max(0, at)
      for (let c = 0; c < ch; c++) { const d = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)).subarray(skip, skip + out.length - put); if (d.length) out.copyToChannel(d as Float32Array<ArrayBuffer>, c, put) }
    }
    return out
  } finally { input.dispose() }
}
/** Everything heard in the finished video, or null when it is silent. */
export async function mix(parts: { clip: Clip; at: number; seconds: number }[], total: number, music?: Music): Promise<AudioBuffer | null> {
  const x = new OfflineAudioContext(2, Math.max(1, Math.round(total * RATE)), RATE); let any = false
  const play = (b: AudioBuffer, volume: number, at: number, len: number, loop: boolean, fade: number, from = 0) => {
    const s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.loop = loop; s.connect(g).connect(x.destination)
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(volume, at + Math.min(0.01, len / 3)); g.gain.setValueAtTime(volume, Math.max(at + Math.min(0.01, len / 3), at + len - fade)); g.gain.linearRampToValueAtTime(0, at + len); s.start(at, from); s.stop(at + len); any = true
  }
  for (const { clip: c, at, seconds } of parts) if (c.sound && c.volume > 0) {
    const b = await sound(c.src, c.start, c.end); if (!b) continue; let t = 0
    for (const [x, y] of kept(c)) { const len = Math.min(y - x, seconds - t, c.start + b.duration - x); if (len > 0.005) play(b, c.volume, at + t, len, false, Math.min(0.01, len / 3), x - c.start); t += y - x; if (t >= seconds) break }
  }
  if (music && music.volume > 0) { const b = await sound(music.src, 0, total); if (b) play(b, music.volume, 0, total, b.duration < total - 0.05, Math.min(1.5, total / 4)) }
  return any ? x.startRendering() : null
}
export const hasVideo = (d: Doc) => d.pages.some(p => p.json.includes('"clip":{'))

/* ---------- listening ---------- */
/** The whole soundtrack as one 16 kHz channel. */
async function voice(src: string) {
  const b = await sound(src, 0, Infinity); if (!b) throw new Error('This video has no sound'); const x = new OfflineAudioContext(1, Math.ceil(b.duration * 16000), 16000), s = x.createBufferSource(); s.buffer = b; s.connect(x.destination); s.start(); return (await x.startRendering()).getChannelData(0)
}
const loud = new Map<string, Promise<Float32Array>>()
export function loudness(src: string) { let l = loud.get(src); if (!l) { l = voice(src).then(p => levels(p, 16000)); l.catch(() => loud.delete(src)); loud.set(src, l) } return l }
export interface Heard { note: string; done: Promise<Said[]>; hear: Set<(s: string) => void> }
const jobs = new Map<string, Heard>(); let ear: Worker | null = null
/** What is said and when. Runs once per video and is remembered. The sound never leaves this device. */
export function listen(src: string): Heard {
  const id = assetIdsIn(dehydrate(`"${src}"`))[0], old = jobs.get(id); if (old) return old
  const job: Heard = { note: 'Listening', hear: new Set(), done: null! }; jobs.set(id, job)
  job.done = (async () => {
    const had = await kv.get<Said[] | null>('said:' + id, null); if (had) return had
    const pcm = await voice(src), w = (ear ??= new Worker(new URL('./listen.worker.ts', import.meta.url), { type: 'module' }))
    const words = await new Promise<Said[]>((r, x) => {
      const on = ({ data: d }: MessageEvent) => { if (d.id !== id) return; if (d.note) { job.note = d.note; job.hear.forEach(f => f(d.note)); return } end(); d.words ? r(d.words) : x(new Error(/fetch|network|load/i.test(d.error) ? 'Connect to the internet once so Tintkite can learn to listen.' : 'The words could not be made out.')) }
      const bad = () => { end(); ear = null; x(new Error('The words could not be made out.')) }, end = () => { w.removeEventListener('message', on); w.removeEventListener('error', bad) }
      w.addEventListener('message', on); w.addEventListener('error', bad); w.postMessage({ id, pcm }, [pcm.buffer])
    })
    await kv.set('said:' + id, words); return words
  })(); job.done.catch(() => jobs.delete(id)); return job
}
/** Moments of a video as one picture, each marked with its time, so an assistant can watch it. */
export async function sheet(c: Clip, at: number[]) {
  const cols = Math.min(3, at.length), w = 420, h = Math.round((w * c.h) / c.w), out = document.createElement('canvas'), g = out.getContext('2d')!; out.width = cols * w; out.height = Math.ceil(at.length / cols) * h; g.font = '600 22px sans-serif'
  const { m, input } = await read(await blobOf(c.src))
  try {
    const track = (await input.getPrimaryVideoTrack())!, first = await track.getFirstTimestamp(); let i = 0
    for await (const s of new m.CanvasSink(track, { width: w, height: h, fit: 'fill' }).canvasesAtTimestamps(at.map(t => Math.max(first, Math.min(t, c.length - 0.05))))) { const x = (i % cols) * w, y = Math.floor(i / cols) * h; if (s) g.drawImage(s.canvas, x, y); g.fillStyle = '#000'; g.fillRect(x, y, 92, 30); g.fillStyle = '#fff'; g.fillText(at[i].toFixed(1) + 's', x + 8, y + 23); i++ }
  } finally { input.dispose() }
  return out.toDataURL('image/jpeg', 0.8)
}
