import type { Obj, PageData } from './types'
import { circle, path, rect, text } from './shapes'
/* Gym and fitness layouts. All artwork is drawn here in code, so it recolours and resizes like everything else. */
const B = 'Bebas Neue', A = 'Archivo Variable', heavy = { fontFamily: A, fontWeight: 900 }
const rr = (x: number, y: number, w: number, h: number, r: number) => `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`
const dumbbell = (cx: number, cy: number, w: number, fill: string, angle = 0): Obj => {
  const d = [rr(0, 60, 24, 80, 10), rr(30, 22, 46, 156, 14), rr(82, 0, 54, 200, 16), rr(136, 82, 228, 36, 4), rr(364, 0, 54, 200, 16), rr(424, 22, 46, 156, 14), rr(476, 60, 24, 80, 10)].join(' '), k = w / 500, a = (angle * Math.PI) / 180
  return path(d, cx - (250 * k * Math.cos(a) - 100 * k * Math.sin(a)), cy - (250 * k * Math.sin(a) + 100 * k * Math.cos(a)), 500, 200, fill, { angle, scaleX: k, scaleY: k, name: 'Dumbbell' })
}
const kettlebell = (cx: number, cy: number, w: number, fill: string): Obj => { const k = w / 200
  return path('M 50 92 C 26 40 44 0 100 0 C 156 0 174 40 150 92 C 182 112 200 140 200 172 C 200 206 184 232 164 246 L 36 246 C 16 232 0 206 0 172 C 0 140 18 112 50 92 Z M 76 80 C 90 74 110 74 124 80 C 136 46 128 28 100 28 C 72 28 64 46 76 80 Z', cx - w / 2, cy - 123 * k, 200, 246, fill, { scaleX: k, scaleY: k, fillRule: 'evenodd', name: 'Kettlebell' }) }
export type Raw = [id: string, name: string, w: number, h: number, pages: PageData[]]
const one = (id: string, name: string, w: number, h: number, background: any, objects: Obj[]): Raw => [id, name, w, h, [{ background, objects }]]
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const FITNESS: Raw[] = [
  one('gym-free', 'First week free', 1080, 1080, '#E8FF3C', [
    rect(0, 640, 1080, 440, '#121212'), text('First\nweek\nfree', 60, 48, 900, 196, '#121212', { ...heavy, lineHeight: 0.84, charSpacing: -40 }), dumbbell(800, 640, 430, '#FF5A36', -24),
    text('Bring trainers and water.\nWe’ll sort the rest.', 64, 800, 620, 42, '#FFFFFF', { lineHeight: 1.3 }), text('Your Gym, Station Road', 64, 970, 700, 34, '#E8FF3C', { fontWeight: 700 }) ]),
  one('gym-timetable', 'Class timetable', 1080, 1350, '#F3F1EC', [
    rect(0, 0, 1080, 350, '#1E3BFF'), text('This week\nin the studio', 70, 82, 780, 98, '#FFFFFF', { ...heavy, lineHeight: 0.94, charSpacing: -20 }), kettlebell(920, 180, 170, '#FFD13B'),
    ...[['Mon', 'Strength', '06:30'], ['Tue', 'Spin', '18:00'], ['Wed', 'Mobility', '07:15'], ['Thu', 'Boxing', '19:00'], ['Fri', 'Circuits', '06:30'], ['Sat', 'Long run', '08:00']].flatMap(([d, c, t], i) => [
      text(d, 70, 420 + i * 134, 160, 44, '#1E3BFF', { fontWeight: 700 }), text(c, 250, 408 + i * 134, 520, 66, '#16181D', { fontFamily: A, fontWeight: 700 }), text(t, 790, 420 + i * 134, 220, 44, '#16181D', { textAlign: 'right' }), rect(70, 510 + i * 134, 940, 3, '#D8D3C8')]),
    text('Book at the desk', 70, 1250, 940, 40, '#16181D', { fontWeight: 600 }) ]),
  one('gym-challenge', '30-day challenge', 1080, 1350, '#241446', [
    text('30 days of moving', 60, 70, 960, 142, '#FFFFFF', { fontFamily: B, lineHeight: 0.9 }), text('Tick one off every day', 64, 226, 900, 38, '#C9B8F5'),
    ...range(30).flatMap(i => { const x = 146 + (i % 5) * 197, y = 390 + Math.floor(i / 5) * 154, hot = i % 7 === 6; return [circle(x, y, 62, hot ? '#FF7A59' : '#3A2468'), text(String(i + 1), x - 60, y - 30, 120, 52, hot ? '#241446' : '#FFFFFF', { fontWeight: 700, textAlign: 'center' })] }),
    circle(84, 1274, 16, '#FF7A59'), text('Rest day', 116, 1254, 500, 34, '#C9B8F5') ]),
  one('gym-wod', 'Workout of the day', 1080, 1920, '#101010', [
    rect(0, 0, 1080, 16, '#FF4438'), text('Today’s\nworkout', 80, 170, 920, 250, '#FFFFFF', { fontFamily: B, lineHeight: 0.82 }), text('4 rounds, 60 seconds rest', 84, 672, 900, 46, '#FF4438', { fontWeight: 600 }),
    ...[['12', 'Goblet squats'], ['10', 'Push-ups'], ['12', 'Dumbbell rows'], ['40 s', 'Plank'], ['200 m', 'Easy run']].flatMap(([n, m], i) => [text(n, 80, 780 + i * 158, 330, 110, '#FF4438', { fontFamily: B }), text(m, 420, 804 + i * 158, 600, 58, '#FFFFFF', { fontWeight: 500 }), rect(80, 912 + i * 158, 920, 2, '#3A3A3A')]),
    dumbbell(540, 1720, 300, '#FFFFFF') ]),
  one('gym-trainer', 'Trainer card', 1050, 600, '#FF5A36', [
    rect(690, -80, 460, 800, '#17120F', { angle: 10 }), kettlebell(875, 300, 210, '#FF5A36'), text('Your\nName', 60, 60, 600, 120, '#17120F', { ...heavy, lineHeight: 0.88, charSpacing: -20 }), text('Personal trainer', 64, 330, 540, 38, '#17120F', { fontWeight: 700 }), text('you@example.com\n+00 000 000', 64, 450, 540, 31, '#17120F', { lineHeight: 1.4 }) ]),
  one('gym-progress', 'Then and now', 1080, 1080, '#ECEFF1', [
    rect(60, 60, 470, 700, '#B7C1C8', { rx: 24, ry: 24, name: 'Then photo' }), rect(550, 60, 470, 700, '#0F8B7E', { rx: 24, ry: 24, name: 'Now photo' }), text('Then', 90, 680, 400, 44, '#17323A', { fontWeight: 700 }), text('Now', 580, 680, 400, 44, '#FFFFFF', { fontWeight: 700 }),
    text('16 weeks of showing up', 60, 830, 960, 74, '#17323A', { fontFamily: A, fontWeight: 800, lineHeight: 0.98 }), text('Name, member since 2024', 64, 990, 900, 32, '#50656D') ]),
  one('gym-quote', 'Gym quote', 1080, 1080, '#0F8B7E', [
    circle(930, 160, 330, '#0B6F65'), text('Lift the\nday you\nhave.', 70, 200, 940, 216, '#F6F3E8', { ...heavy, lineHeight: 0.88, charSpacing: -30 }), rect(76, 900, 120, 10, '#FFCF4A'), text('Your Gym', 76, 940, 700, 38, '#F6F3E8', { fontWeight: 600 }) ]),
  one('gym-video', 'Workout video', 1280, 720, '#FFD13B', [
    circle(1010, 380, 330, '#17120F'), dumbbell(1010, 380, 500, '#FFD13B', -30), text('10 minute\ncore', 56, 170, 640, 124, '#17120F', { ...heavy, lineHeight: 0.88, charSpacing: -30 }), rect(60, 500, 330, 92, '#FF4438', { rx: 46, ry: 46 }), text('No equipment', 60, 526, 330, 36, '#FFFFFF', { fontWeight: 700, textAlign: 'center' }) ]),
  one('gym-prices', 'Membership prices', 2480, 3508, '#FFFFFF', [
    rect(0, 0, 2480, 1120, '#17120F'), text('Join us', 180, 260, 1500, 420, '#FFFFFF', { ...heavy, charSpacing: -40 }), text('No joining fee. Leave any time.', 190, 780, 1500, 84, '#FFB199'), dumbbell(1990, 540, 640, '#FF5A36', -35),
    ...[['Off-peak', 'Weekdays, 9 to 4', '00'], ['Anytime', 'Gym floor and pool', '00'], ['Everything', 'All classes included', '00']].flatMap(([n, d, p], i) => [text(n, 190, 1360 + i * 580, 1300, 180, '#17120F', { fontFamily: A, fontWeight: 800 }), text(d, 196, 1590 + i * 580, 1300, 76, '#6D625C'), text('£' + p, 1590, 1350 + i * 580, 700, 260, '#FF5A36', { ...heavy, textAlign: 'right' }), rect(190, 1800 + i * 580, 2100, 5, '#E5DED9')]),
    text('Ask at the desk or visit example.com', 190, 3180, 2100, 76, '#17120F', { fontWeight: 600 }) ]),
  one('gym-planner', 'Training planner', 2480, 3508, '#FBFAF6', [
    text('Training week', 170, 170, 1700, 230, '#1C2B4A', { ...heavy, charSpacing: -20 }), text('Goal', 180, 480, 300, 64, '#1C2B4A', { fontWeight: 700 }), rect(400, 550, 1910, 4, '#1C2B4A'), ...['Main lift', 'Sets', 'How it felt'].map((h, i) => text(h, [560, 1330, 1720][i], 690, 600, 54, '#6A7690')),
    ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((d, i) => [rect(170, 790 + i * 360, 2140, 330, i % 2 ? '#EEF1F8' : '#FFFFFF', { rx: 24, ry: 24, stroke: '#D5DBEA', strokeWidth: 3 }), text(d, 230, 890 + i * 360, 300, 110, i > 4 ? '#E2572B' : '#1C2B4A', { fontFamily: A, fontWeight: 800 })]) ]),
  one('gym-run', 'Run club', 2700, 3600, '#FF7A59', [
    ...range(6).map(i => path(`M 0 ${900 + i * 150} C 700 ${300 + i * 150} 1500 ${1700 + i * 150} 2700 ${700 + i * 150}`, 0, 0, 2700, 900, '', { stroke: i % 2 ? '#FFE3D6' : '#241446', strokeWidth: 60 })).map(o => ({ ...o, left: -30, top: 1480 + Number((o.path as string).match(/M 0 (\d+)/)![1]) - 900 })),
    text('Run\nclub', 160, 130, 2300, 680, '#241446', { ...heavy, lineHeight: 0.8, charSpacing: -50 }), text('Every Tuesday, 7 pm', 180, 2900, 2300, 170, '#241446', { fontFamily: A, fontWeight: 800 }), text('5 km, all paces, back by eight', 186, 3140, 2300, 100, '#241446') ]),
  one('gym-yoga', 'Morning yoga', 1080, 1350, '#F2E6DA', [
    circle(540, 560, 330, '#E9A27C'), path('M 0 170 C 120 40 240 0 380 90 C 540 190 700 60 1080 130 L 1080 420 L 0 420 Z', 0, 650, 1080, 420, '#5D6F5B'), rect(0, 1000, 1080, 350, '#5D6F5B'), text('Morning yoga', 60, 70, 960, 128, '#3B4A3A', { fontFamily: 'Fraunces Variable', fontWeight: 400, textAlign: 'center' }),
    text('Slow flow for stiff backs', 60, 1080, 960, 44, '#F2E6DA', { textAlign: 'center' }), text('Sundays, 8 am', 60, 1170, 960, 64, '#F2E6DA', { textAlign: 'center', fontWeight: 600 }) ]),
]
