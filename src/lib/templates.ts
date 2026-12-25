import type { Obj, PageData } from './types'
import { circle, path, rect, text } from './shapes'
import { FITNESS } from './templates-fitness'
/* Original layouts, written as code so every one stays fully editable. */
const D = 'Bricolage Grotesque Variable'
const arch = (x: number, y: number, w: number, h: number, fill: any, o: Obj = {}) => path(`M 0 ${h} L 0 ${w / 2} A ${w / 2} ${w / 2} 0 0 1 ${w} ${w / 2} L ${w} ${h} Z`, x, y, w, h, fill, o)
const half = (x: number, y: number, r: number, fill: any, o: Obj = {}) => path(`M 0 ${r} A ${r} ${r} 0 0 1 ${2 * r} ${r} Z`, x, y, 2 * r, r, fill, o)
export interface Template { id: string; name: string; w: number; h: number; tag: string; pages: PageData[] }
const TAGS: Record<string, string> = { deck: 'Work', resume: 'Work', card: 'Work', mark: 'Work', invite: 'Events', market: 'Events', gallery: 'Events' }
const t = (id: string, name: string, w: number, h: number, ...pages: [any, Obj[]][]): Template => ({ id, name, w, h, tag: TAGS[id] ?? 'Social', pages: pages.map(([background, objects]) => ({ background, objects })) })
const rays = (cx: number, cy: number, r: number, n: number, fill: string) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, b = a + Math.PI / n, p = [[cx, cy], [cx + r * Math.cos(a), cy + r * Math.sin(a)], [cx + r * Math.cos(b), cy + r * Math.sin(b)]]
  const l = Math.min(...p.map(q => q[0])), u = Math.min(...p.map(q => q[1]))
  return path('M ' + p.map(q => `${q[0]} ${q[1]}`).join(' L ') + ' Z', l, u, Math.max(...p.map(q => q[0])) - l, Math.max(...p.map(q => q[1])) - u, fill)
})
export const TEMPLATES: Template[] = [
  t('market', 'Market day', 1080, 1350, ['#F7D9C8', [
    ...rays(540, 1350, 1250, 14, '#F3C4AC'), half(140, 950, 400, '#D8432B'), circle(540, 880, 120, '#F2B544'),
    text('Sunday\nMarket', 80, 90, 920, 230, '#3B1220', { fontFamily: D, fontWeight: 800, lineHeight: 0.86, charSpacing: -30 }),
    text('Bread, flowers, records\nand very good coffee', 84, 560, 700, 44, '#3B1220', { fontWeight: 500, lineHeight: 1.25 }),
    text('9 to 2, Mill Lane', 80, 1240, 920, 48, '#FFF4EC', { fontWeight: 700, textAlign: 'center' }) ]]),
  t('gallery', 'Gallery night', 1080, 1350, ['#101418', [
    arch(90, 90, 280, 760, '#E8E3D6'), arch(400, 290, 280, 560, '#5B7CFA'), arch(710, 490, 280, 360, '#FF6B4A'),
    text('Forms in\nquiet rooms', 90, 920, 900, 128, '#E8E3D6', { fontFamily: 'Fraunces Variable', fontWeight: 400, lineHeight: 0.95 }),
    text('New sculpture', 90, 1220, 500, 34, '#E8E3D6'), text('12 to 30 March', 590, 1220, 400, 34, '#E8E3D6', { textAlign: 'right' }) ]]),
  t('sale', 'Big sale', 1080, 1080, ['#D9F25A', [
    text('50', 20, 40, 900, 760, '#17230E', { fontFamily: 'Archivo Variable', fontWeight: 900, charSpacing: -70, lineHeight: 0.9 }),
    circle(890, 190, 130, '#17230E'), text('%', 760, 105, 260, 150, '#D9F25A', { fontFamily: 'Archivo Variable', fontWeight: 900, textAlign: 'center' }),
    rect(60, 830, 960, 6, '#17230E'), text('Off everything', 60, 870, 640, 64, '#17230E', { fontWeight: 700 }), text('Ends Friday', 620, 882, 400, 44, '#17230E', { textAlign: 'right' }) ]]),
  t('quote', 'Quote', 1080, 1080, ['#24443A', [
    text('“', 70, 40, 300, 420, '#F2B544', { fontFamily: 'DM Serif Display', lineHeight: 1 }),
    text('Make it simple, then make it yours.', 90, 360, 860, 118, '#F5F1E6', { fontFamily: 'DM Serif Display', lineHeight: 1.02, height: 400 }),
    rect(90, 890, 70, 4, '#F2B544'), text('Your name', 90, 920, 700, 38, '#F5F1E6', { fontWeight: 500 }) ]]),
  t('launch', 'Launch', 1080, 1920, [{ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: 1920 }, colorStops: [{ offset: 0, color: '#2B1BD8' }, { offset: 0.6, color: '#7A5CFF' }, { offset: 1, color: '#FFB199' }] }, [
    circle(540, 1130, 380, '#FFD9CC', { opacity: 0.25 }), circle(540, 1130, 280, '#FFD9CC', { opacity: 0.4 }), circle(540, 1130, 180, '#FFF6F0'),
    text('It’s\nhere.', 90, 200, 940, 232, '#FFFFFF', { fontFamily: 'Syne Variable', fontWeight: 800, lineHeight: 0.9 }),
    text('The new app is out today', 90, 1660, 900, 56, '#1B1060', { textAlign: 'center', fontWeight: 600 }) ]]),
  t('recipe', 'Recipe card', 1080, 1350, ['#FFF9E8', [
    rect(0, 0, 1080, 560, '#F28C38'), circle(540, 420, 300, '#FFF9E8'), circle(540, 420, 240, '#C93A2B'), circle(470, 360, 50, '#F4C95D'), circle(610, 400, 38, '#F4C95D'), circle(530, 500, 44, '#5E8C4A'), circle(640, 510, 26, '#5E8C4A'),
    text('Roast tomato soup', 80, 770, 920, 104, '#3A1A12', { fontFamily: 'Fraunces Variable', fontWeight: 700, textAlign: 'center' }),
    text('1 kg tomatoes\n1 red onion\n4 garlic cloves', 130, 960, 400, 40, '#3A1A12', { lineHeight: 1.5 }), text('Olive oil\nBasil\n500 ml stock', 610, 960, 360, 40, '#3A1A12', { lineHeight: 1.5 }),
    text('40 minutes, serves 4', 80, 1240, 920, 36, '#C93A2B', { textAlign: 'center', fontWeight: 600 }) ]]),
  t('deck', 'Pitch deck', 1920, 1080,
    ['#F4F6F4', [rect(1240, 0, 680, 1080, '#0B6B4F'), half(1240, 740, 340, '#F2B544'), circle(1580, 380, 170, '#F4F6F4'),
      text('Company\nname', 120, 300, 1060, 190, '#12241D', { fontFamily: D, fontWeight: 700, lineHeight: 0.92 }), text('What you do, in one line', 124, 740, 960, 48, '#4C5E56')]],
    ['#12241D', [text('The problem', 120, 110, 900, 44, '#F2B544', { fontWeight: 600 }), text('Say the pain in one plain sentence people nod at.', 120, 330, 1560, 128, '#F4F6F4', { fontFamily: D, fontWeight: 600, lineHeight: 1.02, height: 290 })]],
    ['#F4F6F4', [text('Traction', 120, 110, 900, 44, '#0B6B4F', { fontWeight: 600 }), ...[['3×', 'Growth this year'], ['12k', 'People each week'], ['94%', 'Stay after a month']].flatMap(([a, b], i) => [
      text(a, 120 + i * 580, 400, 520, 220, '#12241D', { fontFamily: D, fontWeight: 700 }), text(b, 128 + i * 580, 680, 500, 42, '#4C5E56')])]],
    ['#0B6B4F', [text('Let’s talk', 120, 360, 1400, 240, '#F4F6F4', { fontFamily: D, fontWeight: 700 }), text('hello@example.com', 130, 680, 1000, 54, '#F2B544')]]),
  t('thumb', 'Thumbnail', 1280, 720, ['#FF4F2E', [
    rect(720, -80, 700, 900, '#1C1330', { angle: 8 }), circle(1010, 360, 210, '#FFD23F'), path('M 0 0 L 130 80 L 0 160 Z', 955, 280, 130, 160, '#1C1330'),
    text('I tried it\nfor 30\ndays', 60, 90, 700, 170, '#FFFFFF', { fontFamily: 'Archivo Variable', fontWeight: 900, lineHeight: 0.92, charSpacing: -20 }) ]]),
  t('invite', 'Invitation', 1080, 1350, ['#EFE7F5', [
    rect(60, 60, 960, 1230, 'transparent', { stroke: '#4B2A63', strokeWidth: 3, rx: 480, ry: 480 }), circle(540, 300, 70, '#E2725B'), circle(470, 330, 46, '#4B2A63'), circle(612, 336, 34, '#F0B67F'),
    text('Together with their families', 190, 440, 700, 34, '#4B2A63', { textAlign: 'center' }),
    text('Ada\n& Noor', 140, 520, 800, 190, '#4B2A63', { fontFamily: 'Playfair Display Variable', fontStyle: 'italic', textAlign: 'center', lineHeight: 0.98 }),
    text('Saturday 14 June, 3 pm\nThe Old Orchard', 190, 980, 700, 42, '#4B2A63', { textAlign: 'center', lineHeight: 1.4 }) ]]),
  t('resume', 'Résumé', 2480, 3508, ['#FFFFFF', [
    rect(0, 0, 820, 3508, '#EDF1EE'), text('Your\nName', 940, 200, 1400, 260, '#12241D', { fontFamily: D, fontWeight: 700, lineHeight: 0.95 }), text('Product designer', 950, 800, 1300, 64, '#0B6B4F', { fontWeight: 600 }),
    ...['Contact', 'Skills', 'Education'].flatMap((h, i) => [text(h, 160, 260 + i * 760, 560, 54, '#12241D', { fontWeight: 700 }), text(['you@example.com\n+00 000 000\nYour city', 'Research\nPrototyping\nWriting', 'Degree\nSchool, year'][i], 160, 360 + i * 760, 560, 46, '#4C5E56', { lineHeight: 1.5 })]),
    ...[0, 1, 2].flatMap(i => [rect(950, 1080 + i * 740, 1370, 3, '#C9D3CD'), text('Role, Company', 950, 1140 + i * 740, 900, 62, '#12241D', { fontWeight: 700 }), text('2022 to 2025', 1840, 1150 + i * 740, 480, 44, '#4C5E56', { textAlign: 'right' }), text('Say what changed because of you, with a number.\nThen one thing you are proud of.', 950, 1260 + i * 740, 1370, 48, '#4C5E56', { lineHeight: 1.5 })]) ]]),
  t('card', 'Business card', 1050, 600, ['#16302A', [
    circle(860, 150, 190, '#F2B544'), half(670, 150, 190, '#E5573F', { angle: 0, flipY: true }), text('Your Name', 70, 380, 700, 72, '#F4F6F4', { fontFamily: D, fontWeight: 700 }), text('hello@example.com', 72, 480, 700, 34, '#B9C9C1') ]]),
  t('mark', 'Logo mark', 1000, 1000, ['#FFFFFF', [
    half(260, 220, 240, '#0B6B4F'), half(260, 460, 240, '#F2B544', { flipY: true }), circle(500, 460, 90, '#FFFFFF'), text('northfold', 100, 740, 800, 120, '#12241D', { fontFamily: 'Outfit Variable', fontWeight: 600, textAlign: 'center' }) ]]),
  ...FITNESS.map(([id, name, w, h, pages]) => ({ id, name, w, h, tag: 'Fitness', pages })),
]
export const TEMPLATE_TAGS = ['All', 'Fitness', 'Social', 'Events', 'Work']
export const PALETTES: [string, string[]][] = [
  ['Orchard', ['#3B1220', '#D8432B', '#F2B544', '#FFF4EC']], ['Tide', ['#0B2545', '#13678A', '#45C4B0', '#F1FAF4']], ['Neon dusk', ['#1B1060', '#7A5CFF', '#FF8A73', '#FFF6F0']],
  ['Moss', ['#17230E', '#4F7332', '#D9F25A', '#F8FBEF']], ['Clay', ['#2E1F1A', '#A4553A', '#E0B08F', '#FAF3EC']], ['Ink', ['#101418', '#4A5560', '#B4BEC6', '#FFFFFF']],
]
