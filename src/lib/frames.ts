import { putAsset } from './db'
/* Shapes a picture can be cut to. Each outline is stretched to fill the picture. */
export const OUTLINES: Record<string, string> = {
  hexagon: 'M25 0H75L100 50 75 100H25L0 50Z', heart: 'M50 92 C10 62 0 42 6 24 C13 4 40 4 50 26 C60 4 87 4 94 24 C100 42 90 62 50 92Z', star: 'M50 0 61.8 35.3 99 35.6 69 57.7 80.4 93 50 71.5 19.6 93 31 57.7 1 35.6 38.2 35.3Z',
  flower: 'M25 25A25 25 0 1 1 75 25A25 25 0 1 1 75 75A25 25 0 1 1 25 75A25 25 0 1 1 25 25Z', blob: 'M52 3C78 0 99 22 97 49C95 78 80 98 52 97C24 96 2 82 4 52C6 26 24 6 52 3Z',
}
export const MASKS = ['none', 'rounded', 'circle', 'pill', 'arch', ...Object.keys(OUTLINES)]
/** Name, width over height, how it is cut, and its button. */
export const FRAMES: [string, number, string, string][] = [
  ['Square', 1, 'none', 'M10 10h80v80H10z'], ['Portrait', 0.8, 'none', 'M18 10h64v80H18z'], ['Wide', 16 / 9, 'none', 'M5 25h90v50H5z'], ['Rounded', 1, 'rounded', 'M22 10h56a12 12 0 0 1 12 12v56a12 12 0 0 1-12 12H22a12 12 0 0 1-12-12V22a12 12 0 0 1 12-12z'],
  ['Circle', 1, 'circle', 'M50 10a40 40 0 1 0 .1 0z'], ['Pill', 0.55, 'pill', 'M28 32a22 22 0 0 1 44 0v36a22 22 0 0 1-44 0z'], ['Arch', 0.72, 'arch', 'M21 90V39a29 29 0 0 1 58 0v51z'], ...(['hexagon', 'heart', 'star', 'flower', 'blob'] as const).map(k => [k[0].toUpperCase() + k.slice(1), k === 'hexagon' ? 1.15 : 1, k, OUTLINES[k]] as [string, number, string, string])]
/** What an empty frame shows until a photo goes in. */
export async function blankPicture(ratio: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = Math.round(ratio >= 1 ? 900 : 900 * ratio); c.height = Math.round(c.width / ratio)
  g.fillStyle = '#D9E2DE'; g.fillRect(0, 0, c.width, c.height); const s = Math.min(c.width, c.height) * 0.3, x = (c.width - s) / 2, y = (c.height - s) / 2
  g.fillStyle = '#93A8A0'; g.beginPath(); g.arc(x + s * 0.24, y + s * 0.24, s * 0.12, 0, 7); g.moveTo(x, y + s * 0.9); g.lineTo(x + s * 0.34, y + s * 0.46); g.lineTo(x + s * 0.5, y + s * 0.66); g.lineTo(x + s * 0.7, y + s * 0.32); g.lineTo(x + s, y + s * 0.9); g.fill()
  return putAsset(await new Promise<Blob>((r, x) => c.toBlob(b => (b ? r(b) : x(new Error('No room to draw'))), 'image/png')))
}
