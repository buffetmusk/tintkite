export type Obj = Record<string, any>
export interface PageData { objects: Obj[]; background: any }
export interface Page { id: string; json: string; seconds: number }
export interface Doc { id: string; name: string; w: number; h: number; dpi: number; pages: Page[]; updated: number; thumb?: string }
export interface Brand { colors: string[]; heading: string; body: string; logos: string[] }
export type ChartKind = 'bar' | 'line' | 'pie' | 'donut' | 'table'
export interface ChartSpec { kind: ChartKind; rows: [string, number][]; colors: string[] }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export interface Format { id: string; name: string; group: string; w: number; h: number; dpi: number }
const f = (id: string, name: string, group: string, w: number, h: number, dpi = 96): Format => ({ id, name, group, w, h, dpi })
export const FORMATS: Format[] = [
  f('square', 'Square post', 'Social', 1080, 1080), f('portrait', 'Portrait post', 'Social', 1080, 1350),
  f('story', 'Story', 'Social', 1080, 1920), f('banner', 'Wide banner', 'Social', 1500, 500),
  f('thumb', 'Video thumbnail', 'Video', 1280, 720), f('slides', 'Slides', 'Work', 1920, 1080),
  f('a4', 'A4 page', 'Print', 2480, 3508, 300), f('letter', 'US Letter', 'Print', 2550, 3300, 300),
  f('poster', 'Poster 18 × 24', 'Print', 2700, 3600, 150), f('card', 'Business card', 'Print', 1050, 600, 300),
  f('logo', 'Logo', 'Work', 1000, 1000),
]
