import { GUIDE, runTool, TOOLS } from './ai'
export type Provider = 'Claude' | 'ChatGPT' | 'Gemini'
interface Desk { files: { take(): Promise<{ name: string; data: Uint8Array }[]>; onNew(f: () => void): void }; ai: { info(): Promise<{ url: string; token: string; error?: string; client: string; chatgpt: string }>; tools(t: any): void; onCall(f: (n: string, a: any) => Promise<any>): void; onStatus(f: () => void): void; signIn(): Promise<string>; signOut(): Promise<string>; respond(body: any): Promise<any>; getKey(p: string): Promise<string>; setKey(p: string, k: string): Promise<void> } }
export const desk = (window as any).canwowDesktop as Desk | undefined
/* On Windows keys sit in the system's encrypted store. Elsewhere they last until the app closes and are never written down. */
const session = new Map<string, string>()
export const getKey = async (p: Provider) => (desk ? desk.ai.getKey(p) : session.get(p) ?? '')
export const setKey = async (p: Provider, k: string) => { if (desk) await desk.ai.setKey(p, k); else if (k) session.set(p, k); else session.delete(p) }
export interface Chat { provider: Provider; via: 'key' | 'plan'; history: any[] }
const MAX = 24
/** Runs one request to the end: the model calls design tools until it is done, then says what it changed. */
export async function send(c: Chat, prompt: string, note: (s: string) => void, signal: AbortSignal): Promise<string> {
  const start = c.history.length, call = async (n: string, a: any) => { signal.throwIfAborted(); note(n === 'look' ? 'Checking the page' : n === 'get_design' ? 'Reading the design' : 'Designing'); return runTool(n, a) }
  try { return c.provider === 'Claude' ? await claude(c, prompt, call, signal) : c.provider === 'Gemini' ? await gemini(c, prompt, call, signal) : await openai(c, prompt, call, signal) }
  catch (x: any) { c.history.length = start; if (signal.aborted) throw new Error('Stopped'); throw new Error(explain(c, x)) }
}
function explain(c: Chat, x: any) { const s = x?.status, m = String(x?.message ?? x)
  if (/usage_limit_exceeded/.test(m)) return 'Your ChatGPT plan has reached its limit for now.'; if (/usage_unavailable/.test(m)) return 'Your ChatGPT plan cannot be used here right now.'
  if (s === 401 || s === 403) return `${c.provider} did not accept this ${c.via === 'key' ? 'key' : 'sign-in'}.`; if (s === 429) return `${c.provider} is at its limit. Try again soon.`; if (s === 400 || s === 404) return `${c.provider} refused the request: ${m.slice(0, 160)}`
  return navigator.onLine ? m.slice(0, 160) : 'You are offline.' }
type Call = (n: string, a: any) => ReturnType<typeof runTool>
async function claude(c: Chat, prompt: string, call: Call, signal: AbortSignal) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk'), client = new Anthropic({ apiKey: await getKey('Claude'), dangerouslyAllowBrowser: true })
  const tools = TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })); c.history.push({ role: 'user', content: prompt })
  for (let i = 0; i < MAX; i++) {
    const m = await client.beta.messages.stream({ model: 'claude-opus-5-6', max_tokens: 64000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' }, system: GUIDE, tools, messages: c.history } as any, { signal }).finalMessage()
    if (m.stop_reason === 'refusal') throw new Error('Claude declined this request.')
    if (m.stop_reason === 'max_tokens') throw new Error('That was too much for one go. Ask for less at once.')
    c.history.push({ role: 'assistant', content: m.content }); if (m.stop_reason === 'pause_turn') continue
    const text = m.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim(); if (m.stop_reason !== 'tool_use') return text || 'Done.'
    const content: any[] = []; for (const b of m.content as any[]) if (b.type === 'tool_use') { const r = await call(b.name, b.input); content.push({ type: 'tool_result', tool_use_id: b.id, is_error: !!r.error, content: [{ type: 'text', text: r.text }, ...(r.image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: r.image.split(',')[1] } }] : [])] }) }
    c.history.push({ role: 'user', content })
  }
  return 'Paused after many steps. Say “carry on” to continue.'
}
async function openai(c: Chat, prompt: string, call: Call, signal: AbortSignal) {
  const tools = TOOLS.map(t => ({ type: 'function', name: t.name, description: t.description, parameters: t.inputSchema, strict: false }))
  let ask: (b: any) => Promise<any>
  if (c.via === 'plan') ask = async b => { const r = await desk!.ai.respond(b); if (r.error) throw Object.assign(new Error(r.error), { status: r.status }); return r }
  else { const { default: OpenAI } = await import('openai'), client = new OpenAI({ apiKey: await getKey('ChatGPT'), dangerouslyAllowBrowser: true }); ask = b => client.responses.create({ model: 'gpt-6.3-astra', ...b }, { signal }) }
  c.history.push({ role: 'user', content: prompt })
  for (let i = 0; i < MAX; i++) {
    // Nothing is stored on OpenAI's side, so reasoning travels back encrypted with the rest of the history.
    const r = await ask({ instructions: GUIDE, tools, input: c.history, store: false, include: ['reasoning.encrypted_content'] }); signal.throwIfAborted()
    if (r.status && r.status !== 'completed') throw new Error(r.error?.message ?? 'ChatGPT stopped early.')
    c.history.push(...r.output); const calls = r.output.filter((o: any) => o.type === 'function_call')
    if (!calls.length) return r.output.filter((o: any) => o.type === 'message').flatMap((o: any) => o.content).map((p: any) => p.text ?? p.refusal ?? '').join('\n').trim() || 'Done.'
    for (const f of calls) { let a: any; try { a = JSON.parse(f.arguments || '{}') } catch { a = null } const t = a ? await call(f.name, a) : { text: 'The arguments were not valid JSON', error: true } as any; c.history.push({ type: 'function_call_output', call_id: f.call_id, output: t.image ? [{ type: 'input_text', text: t.text }, { type: 'input_image', image_url: t.image, detail: 'auto' }] : t.text }) }
  }
  return 'Paused after many steps. Say “carry on” to continue.'
}
async function gemini(c: Chat, prompt: string, call: Call, signal: AbortSignal) {
  const { GoogleGenAI } = await import('@google/genai'), client: any = new GoogleGenAI({ apiKey: await getKey('Gemini') }), tools = TOOLS.map(t => ({ type: 'function', name: t.name, description: t.description, parameters: t.inputSchema }))
  let input: any = prompt, prev = c.history.at(-1)
  for (let i = 0; i < MAX; i++) {
    const r = await client.interactions.create({ model: 'gemini-3.6-flash', system_instruction: GUIDE, tools, input, ...(prev && { previous_interaction_id: prev }) }); signal.throwIfAborted(); prev = r.id
    const calls = (r.steps ?? []).filter((s: any) => s.type === 'function_call'); if (!calls.length) { c.history.push(prev); return (r.output_text ?? '').trim() || 'Done.' }
    input = []; for (const f of calls) { const t = await call(f.name, f.arguments ?? {}); input.push({ type: 'function_result', name: f.name, call_id: f.id, result: [{ type: 'text', text: t.text }, ...(t.image ? [{ type: 'image', data: t.image.split(',')[1], mime_type: 'image/jpeg' }] : [])] }) }
  }
  c.history.push(prev); return 'Paused after many steps. Say “carry on” to continue.'
}
