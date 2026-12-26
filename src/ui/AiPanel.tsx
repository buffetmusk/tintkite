import { useEffect, useReducer, useRef, useState } from 'react'
import { ArrowUp, FileText, Film, Music, Paperclip, Square, X } from 'lucide-react'
import { attach, linksIn, readLink, type Attached } from '../lib/attach'
import { desk, getKey, send, setKey, type Chat, type Provider } from '../lib/chat'
import { host } from '../lib/ai'
import { pick, useApp } from './bits'
/* Lives outside the panel, so closing it never loses a conversation or stops work in progress. */
const S = { chat: null as Chat | null, log: [] as { me: boolean; t: string; files?: Attached[] }[], next: [] as Attached[], busy: '', stop: null as AbortController | null, ping: () => {} }
export const aiBusy = () => S.busy
const WHO: Provider[] = ['Claude', 'ChatGPT', 'Gemini'], SITE = { Claude: 'platform.claude.com', ChatGPT: 'platform.openai.com', Gemini: 'aistudio.google.com' }
const Chip = ({ a, drop }: { a: Attached; drop?: () => void }) => <span className="chip" title={a.name}>{a.look ? <img src={a.look} alt="" /> : a.kind === 'video' ? <Film size={16} /> : a.kind === 'sound' ? <Music size={16} /> : <FileText size={16} />}<em>{a.name}</em>{drop && <button type="button" aria-label={'Remove ' + a.name} onClick={drop}><X size={14} /></button>}</span>
export function AiPanel() {
  const { toast } = useApp(), [, draw] = useReducer(n => n + 1, 0), [who, setWho] = useState<Provider | null>(null), [q, setQ] = useState(''), end = useRef<HTMLDivElement>(null), [info, setInfo] = useState<any>(null)
  const refresh = () => desk?.ai.info().then(setInfo)
  useEffect(() => { S.ping = draw; refresh(); desk?.ai.onStatus(refresh); return () => { S.ping = () => {} } }, []); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [S.log.length, S.busy])
  const go = async () => {
    const t = q.trim(), given = S.next; if (!t || S.busy || !S.chat) return; setQ(''); S.next = []; const mine = { me: true, t, files: given }; S.log.push(mine); S.busy = 'Thinking'; S.stop = new AbortController(); S.ping()
    try {
      for (const u of linksIn(t)) { if (host.files.some(f => f.from === u)) continue; S.busy = 'Reading the link'; S.ping(); const got = await readLink(u); S.stop.signal.throwIfAborted(); mine.files = [...mine.files, ...got]; host.files.push(...got) }
      S.busy = 'Thinking'; S.ping(); S.log.push({ me: false, t: await send(S.chat, t, n => { S.busy = n; S.ping() }, S.stop.signal, mine.files) })
    } catch (x: any) { S.log.push({ me: false, t: x.message }) } S.busy = ''; S.ping()
  }
  const take = async (l: File[]) => { for (const f of l) { if (S.next.length >= 12) { toast('That is plenty for one message.'); break } try { const got = await attach(f); S.next = [...S.next, ...got]; host.files.push(...got) } catch (x: any) { toast(x.message) } S.ping() } }
  const drop = (a: Attached) => { S.next = S.next.filter(x => x !== a); host.files = host.files.filter(x => x !== a); draw() }
  if (S.chat) return <><div className="log" aria-live="polite">{S.log.map((l, i) => <div key={i} className={l.me ? 'mine' : ''}>{!!l.files?.length && <div className="chips">{l.files.map(a => <Chip key={a.id} a={a} />)}</div>}<p className={l.me ? 'me' : ''}>{l.t}</p></div>)}{!S.log.length && <p className="empty">Lock anything you want left alone.</p>}{S.busy && <p className="work">{S.busy}</p>}<div ref={end} /></div>
    {!!S.next.length && <div className="chips">{S.next.map(a => <Chip key={a.id} a={a} drop={() => drop(a)} />)}</div>}
    <form className="ask" onSubmit={e => { e.preventDefault(); go() }} onDragOver={e => { e.preventDefault(); e.stopPropagation() }} onDrop={e => { e.preventDefault(); e.stopPropagation(); take([...e.dataTransfer.files]) }}><button type="button" className="ib" aria-label="Add pictures or files" title="Add pictures or files" onClick={async () => take(await pick('', true))}><Paperclip size={18} /></button><textarea rows={2} autoFocus onPaste={e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); take(f) } }} placeholder={host.engine?.clips().length ? 'Cut the retakes, add captions' : 'Ask, or paste a link'} aria-label="Ask for a design change" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go() } }} />{S.busy ? <button type="button" className="ib" aria-label="Stop" onClick={() => S.stop?.abort()}><Square size={16} /></button> : <button className="ib primary" aria-label="Send" disabled={!q.trim()}><ArrowUp size={18} /></button>}</form>
    <button className="text" disabled={!!S.busy} onClick={() => { S.chat = null; S.log = []; S.next = []; host.files = []; setWho(null); draw() }}>{S.chat.provider}. Switch</button></>
  const begin = (provider: Provider, via: 'key' | 'plan') => { S.chat = { provider, via, history: [] }; S.log = []; draw() }
  if (!who) return <><h3>Design with AI</h3><div className="stack">{WHO.map(p => <button key={p} onClick={() => setWho(p)}>{p}</button>)}</div>{info?.client && <p className="hint">{info.client} is connected</p>}</>
  return <Connect who={who} info={info} back={() => setWho(null)} begin={begin} toast={toast} refresh={refresh} />
}
function Connect({ who, info, back, begin, toast, refresh }: { who: Provider; info: any; back: () => void; begin: (p: Provider, v: 'key' | 'plan') => void; toast: (s: string) => void; refresh: () => void }) {
  const [key, setK] = useState(''), [has, setHas] = useState(false), [wait, setWait] = useState(false); useEffect(() => { getKey(who).then(k => setHas(!!k)) }, [who])
  const [plan, setPlan] = useState<'ready' | 'signedout' | 'missing' | null>(null); useEffect(() => { if (!desk || who !== 'Claude') return; const see = () => desk!.ai.claude().then(setPlan); see(); window.addEventListener('focus', see); return () => window.removeEventListener('focus', see) }, [who])
  const cmd = info && (who === 'Claude' ? `claude mcp add --transport http --scope user tintkite ${info.url} --header "Authorization: Bearer ${info.token}"` : `gemini mcp add -s user --transport http --header "Authorization: Bearer ${info.token}" tintkite ${info.url}`)
  const copy = async () => { await navigator.clipboard.writeText(cmd); toast('Copied') }
  return <><h3>{who}</h3>
    {desk && who === 'ChatGPT' && <>{info?.chatgpt ? <button className="primary wide" onClick={() => begin(who, 'plan')}>Start designing</button> : <button className="primary wide" disabled={wait} onClick={async () => { setWait(true); try { await desk!.ai.signIn(); begin(who, 'plan') } catch (x: any) { toast(x.message.replace(/^.*Error: /, '')) } setWait(false); refresh() }}>{wait ? 'Finish in your browser' : 'Sign in with ChatGPT'}</button>}<p className="hint">{info?.chatgpt || 'Uses your ChatGPT plan'}</p>{info?.chatgpt && <button className="text" onClick={async () => { const m = await desk!.ai.signOut(); if (m) toast(m); refresh() }}>Sign out</button>}</>}
    {desk && who === 'Claude' && <><button className="primary wide" disabled={wait || !plan} onClick={async () => { if (plan === 'ready') return begin(who, 'plan'); setWait(true); const r = await desk!.ai.claudeSignIn().catch(() => plan!); setPlan(r); setWait(false); if (r === 'ready') begin(who, 'plan') }}>{wait ? 'Finish in your browser' : !plan ? 'Checking' : plan === 'ready' ? 'Start designing' : plan === 'missing' ? 'Get Claude Code' : 'Sign in to Claude'}</button><p className="hint">{plan === 'missing' ? 'Install it once, then come back here' : 'Uses your Claude plan through Claude Code'}</p></>}
    <details open={!desk || who === 'Gemini'}><summary>Use an API key</summary>{has ? <div className="stack"><button onClick={() => begin(who, 'key')}>Start designing</button><button className="text" onClick={async () => { await setKey(who, ''); setHas(false) }}>Forget key</button></div>
      : <form className="inline" onSubmit={async e => { e.preventDefault(); await setKey(who, key.trim()); setK(''); begin(who, 'key') }}><input type="password" autoComplete="off" placeholder="Paste key" aria-label={who + ' API key'} value={key} onChange={e => setK(e.target.value)} /><button disabled={!key.trim()}>Start</button></form>}<p className="hint">From {SITE[who]}, billed per use{desk ? '' : '. Forgotten when Tintkite closes'}</p></details>
    {desk && who !== 'ChatGPT' && <details><summary>Use from another app</summary>{info?.error ? <p className="empty">{info.error}</p> : <><button className="wide" disabled={!info} onClick={copy}>Copy connect command</button><p className="hint">For {who === 'Claude' ? 'Claude Code' : 'Gemini CLI'} in a terminal</p></>}</details>}
    <button className="text" onClick={back}>Back</button></>
}
