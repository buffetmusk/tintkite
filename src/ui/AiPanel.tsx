import { useEffect, useReducer, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import { desk, getKey, send, setKey, type Chat, type Provider } from '../lib/chat'
import { useApp } from './bits'
/* Lives outside the panel, so closing it never loses a conversation or stops work in progress. */
const S = { chat: null as Chat | null, log: [] as { me: boolean; t: string }[], busy: '', stop: null as AbortController | null, ping: () => {} }
export const aiBusy = () => S.busy
const WHO: Provider[] = ['Claude', 'ChatGPT', 'Gemini'], SITE = { Claude: 'platform.claude.com', ChatGPT: 'platform.openai.com', Gemini: 'aistudio.google.com' }
export function AiPanel() {
  const { toast } = useApp(), [, draw] = useReducer(n => n + 1, 0), [who, setWho] = useState<Provider | null>(null), [q, setQ] = useState(''), end = useRef<HTMLDivElement>(null), [info, setInfo] = useState<any>(null)
  const refresh = () => desk?.ai.info().then(setInfo)
  useEffect(() => { S.ping = draw; refresh(); desk?.ai.onStatus(refresh); return () => { S.ping = () => {} } }, []); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [S.log.length, S.busy])
  const go = async () => {
    const t = q.trim(); if (!t || S.busy || !S.chat) return; setQ(''); S.log.push({ me: true, t }); S.busy = 'Thinking'; S.stop = new AbortController(); S.ping()
    try { S.log.push({ me: false, t: await send(S.chat, t, n => { S.busy = n; S.ping() }, S.stop.signal) }) } catch (x: any) { S.log.push({ me: false, t: x.message }) } S.busy = ''; S.ping()
  }
  if (S.chat) return <><div className="log" aria-live="polite">{S.log.map((l, i) => <p key={i} className={l.me ? 'me' : ''}>{l.t}</p>)}{!S.log.length && <p className="empty">Lock anything you want left alone.</p>}{S.busy && <p className="work">{S.busy}</p>}<div ref={end} /></div>
    <form className="ask" onSubmit={e => { e.preventDefault(); go() }}><textarea rows={2} autoFocus placeholder="What should we make?" aria-label="Ask for a design change" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go() } }} />{S.busy ? <button type="button" className="ib" aria-label="Stop" onClick={() => S.stop?.abort()}><Square size={16} /></button> : <button className="ib primary" aria-label="Send" disabled={!q.trim()}><ArrowUp size={18} /></button>}</form>
    <button className="text" disabled={!!S.busy} onClick={() => { S.chat = null; S.log = []; draw() }}>{S.chat.provider}. Switch</button></>
  const begin = (provider: Provider, via: 'key' | 'plan') => { S.chat = { provider, via, history: [] }; S.log = []; draw() }
  if (!who) return <><h3>Design with AI</h3><div className="stack">{WHO.map(p => <button key={p} onClick={() => setWho(p)}>{p}</button>)}</div>{info?.client && <p className="hint">{info.client} is connected</p>}</>
  return <Connect who={who} info={info} back={() => setWho(null)} begin={begin} toast={toast} refresh={refresh} />
}
function Connect({ who, info, back, begin, toast, refresh }: { who: Provider; info: any; back: () => void; begin: (p: Provider, v: 'key' | 'plan') => void; toast: (s: string) => void; refresh: () => void }) {
  const [key, setK] = useState(''), [has, setHas] = useState(false), [wait, setWait] = useState(false); useEffect(() => { getKey(who).then(k => setHas(!!k)) }, [who])
  const cmd = info && (who === 'Claude' ? `claude mcp add --transport http --scope user canwow ${info.url} --header "Authorization: Bearer ${info.token}"` : `gemini mcp add -s user --transport http --header "Authorization: Bearer ${info.token}" canwow ${info.url}`)
  const copy = async () => { await navigator.clipboard.writeText(cmd); toast('Copied') }
  return <><h3>{who}</h3>
    {desk && who === 'ChatGPT' && <>{info?.chatgpt ? <button className="primary wide" onClick={() => begin(who, 'plan')}>Start designing</button> : <button className="primary wide" disabled={wait} onClick={async () => { setWait(true); try { await desk!.ai.signIn(); begin(who, 'plan') } catch (x: any) { toast(x.message.replace(/^.*Error: /, '')) } setWait(false); refresh() }}>{wait ? 'Finish in your browser' : 'Sign in with ChatGPT'}</button>}<p className="hint">{info?.chatgpt || 'Uses your ChatGPT plan'}</p>{info?.chatgpt && <button className="text" onClick={async () => { const m = await desk!.ai.signOut(); if (m) toast(m); refresh() }}>Sign out</button>}</>}
    {desk && who !== 'ChatGPT' && <>{info?.error ? <p className="empty">{info.error}</p> : <><button className="primary wide" disabled={!info} onClick={copy}>Copy connect command</button><p className="hint">Paste it in a terminal once. Then ask {who === 'Claude' ? 'Claude Code' : 'Gemini CLI'} to design in Canwow, on your plan.</p></>}</>}
    <details open={!desk}><summary>Use an API key</summary>{has ? <div className="stack"><button onClick={() => begin(who, 'key')}>Start designing</button><button className="text" onClick={async () => { await setKey(who, ''); setHas(false) }}>Forget key</button></div>
      : <form className="inline" onSubmit={async e => { e.preventDefault(); await setKey(who, key.trim()); setK(''); begin(who, 'key') }}><input type="password" autoComplete="off" placeholder="Paste key" aria-label={who + ' API key'} value={key} onChange={e => setK(e.target.value)} /><button disabled={!key.trim()}>Start</button></form>}<p className="hint">From {SITE[who]}, billed per use{desk ? '' : '. Forgotten when Canwow closes'}</p></details>
    <button className="text" onClick={back}>Back</button></>
}
