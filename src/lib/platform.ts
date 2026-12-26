import { Capacitor } from '@capacitor/core'
export const android = Capacitor.getPlatform() === 'android'
const mac = /Mac|iPhone|iPad/.test(navigator.platform)
/** Shortcuts are written the Mac way in code and shown the way the person's own keyboard says it. */
export const keys = (s: string) => mac ? s : s.replace(/^([⇧⌥]?)⌘/, (_, m) => 'Ctrl+' + (m === '⇧' ? 'Shift+' : m === '⌥' ? 'Alt+' : ''))
/** Android's Back closes whatever is on top. The open screen says what that is. */
export const screen: { back: (() => boolean) | null } = { back: null }
export function goBack() {
  const d = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].pop()
  if (d) { d.close(); return true }
  return screen.back?.() ?? false
}
if (android) import('@capacitor/app').then(({ App }) => App.addListener('backButton', () => { if (!goBack()) App.minimizeApp() }))
;(window as any).tintkiteBack = goBack
