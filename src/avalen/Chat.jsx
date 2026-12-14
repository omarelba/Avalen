// The coach conversation. On a phone the client opens it full screen, like a messaging
// app: grouped bubbles, swipe a message to reply, press and hold for reactions and copy,
// hold the mic for a voice note, and attach photos, videos or a finished workout.
// Every message and reaction is shown as sent only once it is saved; a failed send keeps
// the draft. Sent messages never change, apart from read state and your own reaction.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, Check, CheckCheck, ChevronDown, ChevronRight, ChevronUp, CornerUpLeft, Copy, Dumbbell, FileText, Image as ImageIcon, Info, MessageCircle, Mic, Pause, Play, Plus, Search, Send, Star, Trash2, X } from 'lucide-react';
import { useApp } from './context.js';
import { dayKey, saveFile, uid, useFile } from './store.js';
import { Avatar, Empty, Field, IconButton, Media, Modal, Notice, lockPageScroll, unlockPageScroll } from './ui.jsx';
import { useEditDraft } from './edit-draft.jsx';
import { connection } from './ecosystem/connection.js';
import { useMotionReduced } from './motion.jsx';
import { language, locale, t, formatDate } from './i18n.js';
import { lightHaptic, mediumHaptic, tickHaptic, warningHaptic } from './haptics.js';
import { useVoiceRecorder, VOICE_MAX_SECONDS } from './voice-recorder.js';
import { IntakePdfButton } from './IntakePdf.jsx';
import './chat.css';
import { useWallpaper, wallpaperClass, wallpaperStyle, WallpaperSheet } from './chat-wallpaper.jsx';
import { useWorkspaceSave } from './workspace-save.js';
import { BellOff, Phone, Mail, Wallpaper } from 'lucide-react';
import { CheckinPdfButton } from './CheckinPdf.jsx';
import { checkinHighlights } from './ecosystem/checkin-service.js';
import { formatHeight, formatWeight } from './IntakeFlow.jsx';

export const REACTIONS = ['✓', '🔥', '💪', '👍'];
const GROUP_MS = 2 * 60 * 1000;
const rtl = () => language() === 'ar';
export const excerpt = (m) => (m.text ? m.text.slice(0, 140) : m.audio ? t('Voice note') : m.card ? t('Workout') : m.file ? (m.file.type?.startsWith('video') ? t('Video') : m.file.type === 'application/pdf' ? t('Document') : t('Photo')) : m.kind === 'intake' ? t('Intake') : m.kind === 'checkin' ? t('Check-in') : '');
const timeOf = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
const duration = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The client's intake as a structured card in the thread, with its PDF.
export function IntakeMessage({ intake, clientId }) {
  const { data } = useApp();
  const client = data.clients.find((row) => row.id === clientId) || { name: '' };
  const a = intake.answers || {};
  const rows = [
    ['Goal', a.goal && t(a.goal)],
    ['Body', [a.weightKg && formatWeight(a.weightKg, a.weightUnit), a.heightCm && formatHeight(a.heightCm, a.heightUnit), a.age && t('{age} yrs', { age: a.age })].filter(Boolean).join(' · ')],
    ['Schedule', [a.days && t('{days} days/wk', { days: a.days }), a.length && t(a.length)].filter(Boolean).join(' · ')],
    ['Where', [a.place && t(a.place), a.equipment?.length ? a.equipment.map((x) => t(x)).join(', ') : ''].filter(Boolean).join(' · ')],
    ['Injuries', (a.injuries || []).map((x) => t(x)).join(', ')],
    ['Nutrition', [(Array.isArray(a.food) ? a.food.map((x) => t(x)).join(', ') : a.food), a.foodNote].filter(Boolean).join(' · ')],
  ].filter(([, v]) => v);
  return <div className="intake-message">
    <span className="eyebrow">{t('INTAKE')} · {formatDate(new Date(intake.submittedAt), { day: 'numeric', month: 'short' })}</span>
    <b>{t(client.name)}</b>
    {intake.flagged && <span className="intake-message-flag">{t('Health answer to review')}</span>}
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
    <IntakePdfButton intake={intake} client={client}/>
  </div>;
}

// ---- A submitted check-in as a card; it reads the live record, so review status updates ----
function CheckinMessage({ checkinId, clientId }) {
  const { data } = useApp();
  const client = data.clients.find((c) => c.id === clientId), row = data.checkins.find((r) => r.id === checkinId);
  if (!client || !row) return <p>{t('My check-in is in.')}</p>;
  const h = checkinHighlights(data, client, row);
  return <div className="checkin-message">
    <span className="eyebrow">{t('CHECK-IN')} · {formatDate(new Date(`${row.date}T12:00:00`), { day: 'numeric', month: 'short' })}</span>
    <b>{t('Week {number} check-in', { number: h.number })}</b>
    <span className="checkin-message-stats">
      {h.weight != null && <span><b>{h.weight} kg</b>{h.delta != null && <small className={h.delta < 0 ? 'is-down' : h.delta > 0 ? 'is-up' : ''}>{h.delta > 0 ? '+' : ''}{h.delta}</small>}</span>}
      {h.adherence != null && <span><b>{h.adherence}%</b><small>{t('adherence')}</small></span>}
    </span>
    <span className={`checkin-message-status ${row.reviewed ? 'is-reviewed' : ''}`}>{row.reviewed ? t('Reviewed') : t('Pending review')}</span>
    <CheckinPdfButton client={client} row={row} />
  </div>;
}

// ---- Voice note bubble: play, a waveform that fills as it plays, and speed ----
function VoiceBubble({ file }) {
  const url = useFile(file.id);
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false), [progress, setProgress] = useState(0), [rate, setRate] = useState(1), [length, setLength] = useState(file.duration || 0);
  const bars = useMemo(() => { let seed = [...String(file.id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7); return Array.from({ length: 28 }, () => { seed = (seed * 1103515245 + 12345) >>> 0; return 0.25 + (seed % 1000) / 1333; }); }, [file.id]);
  useEffect(() => { if (audio.current) audio.current.playbackRate = rate; }, [rate]);
  return <div className="voice-bubble">
    <button type="button" className="voice-play" aria-label={playing ? t('Pause voice note') : t('Play voice note')} disabled={!url} onClick={() => { const a = audio.current; if (!a) return; if (a.paused) a.play().catch(() => {}); else a.pause(); }}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
    <span className="voice-wave" aria-hidden="true">{bars.map((h, i) => <i key={i} style={{ '--h': h }} className={i / bars.length < progress ? 'is-played' : ''} />)}</span>
    <span className="voice-time">{duration(playing || progress ? (audio.current?.currentTime || 0) : length)}</span>
    <button type="button" className="voice-rate" aria-label={t('Playback speed {rate}×', { rate })} onClick={() => { tickHaptic(); setRate(rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1); }}>{rate}×</button>
    <audio ref={audio} src={url || undefined} preload="metadata" onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration); e.currentTarget.playbackRate = rate; }}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setProgress(0); }}
      onTimeUpdate={(e) => setProgress(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)} />
  </div>;
}

// ---- A finished workout shared into the thread ----
function WorkoutCard({ card }) {
  const { data, openShare } = useApp();
  const session = data.sessions.find((s) => s.id === card.sessionId);
  return <button type="button" className="chat-workout-card" disabled={!session} onClick={() => session && openShare(session)}>
    <span className="eyebrow">{t('WORKOUT')} · {formatDate(new Date(`${card.date}T12:00:00`), { day: 'numeric', month: 'short' })}</span>
    <b>{t(card.title)}</b>
    <span className="chat-workout-stats"><span><b>{card.minutes}</b><small>{t('min')}</small></span><span><b>{card.sets}</b><small>{t('sets')}</small></span><span><b>{Number(card.volume).toLocaleString()}</b><small>{t('kg volume')}</small></span></span>
    {card.prs?.length > 0 && <span className="chat-workout-pr">{t('{count} personal records · {list}', { count: card.prs.length, list: card.prs.map((n) => t(n)).join(t(', ')) })}</span>}
  </button>;
}

// Web links in a message open in the browser; search matches are marked.
const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g;
function MessageText({ text, query }) {
  const mark = (part, key) => {
    if (!query) return <React.Fragment key={key}>{part}</React.Fragment>;
    const lower = part.toLowerCase(), q = query.toLowerCase(), out = [];
    let from = 0, at;
    while ((at = lower.indexOf(q, from)) >= 0) { out.push(part.slice(from, at), <mark key={`${key}-${at}`}>{part.slice(at, at + q.length)}</mark>); from = at + q.length; }
    out.push(part.slice(from));
    return <React.Fragment key={key}>{out}</React.Fragment>;
  };
  return <p>{text.split(LINK).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()}>{mark(part, i)}</a> : mark(part, i)))}</p>;
}

// A shared PDF: its name, opened in the browser's viewer.
function FileChip({ file }) {
  const url = useFile(file.id);
  return <a className={`chat-file ${url ? '' : 'is-loading'}`} href={url || undefined} target="_blank" rel="noreferrer" download={file.name} onPointerDown={(e) => e.stopPropagation()}>
    <FileText size={22} aria-hidden="true"/><span><b>{t(file.name) || t('Document')}</b><small>{file.size ? `PDF · ${Math.max(1, Math.round(file.size / 1024))} KB` : 'PDF'}</small></span>
  </a>;
}

// ---- One message: swipe sideways to reply, press and hold for the menu ----
function Bubble({ message, mine, ownRole, first, last, highlighted, query, onReply, onMenu, onQuote }) {
  const row = useRef(null), gesture = useRef(null), hold = useRef(null);
  const [dx, setDx] = useState(0), [pressing, setPressing] = useState(false);
  const dir = rtl() ? -1 : 1;
  const end = (reply) => { clearTimeout(hold.current); setPressing(false); const g = gesture.current; gesture.current = null; if (reply && g?.axis === 'x' && g.armed) onReply(message); setDx(0); };
  const reactions = Object.entries(message.reactions || {}).filter(([, v]) => v);
  return <div id={`msg-${message.id}`} ref={row} className={`chat-row ${mine ? 'is-mine' : ''} ${first ? 'is-first' : ''} ${last ? 'is-last' : ''} ${highlighted ? 'is-highlighted' : ''}`}
    onPointerDown={(e) => {
      if (e.button > 0 || e.target.closest('button, a, audio, video, input')) return;
      // A drag from the screen's leading edge is the swipe back, not a reply.
      if (e.pointerType === 'touch' && (rtl() ? innerWidth - e.clientX : e.clientX) <= 24) return;
      gesture.current = { x: e.clientX, y: e.clientY, axis: null, armed: false };
      setPressing(true);
      hold.current = setTimeout(() => { if (gesture.current && !gesture.current.axis) { gesture.current = null; setPressing(false); mediumHaptic(); onMenu(message, row.current); } }, 420);
    }}
    onPointerMove={(e) => {
      const g = gesture.current; if (!g) return;
      const mx = e.clientX - g.x, my = e.clientY - g.y;
      if (!g.axis && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { g.axis = Math.abs(mx) > Math.abs(my) && mx * dir > 0 ? 'x' : 'y'; clearTimeout(hold.current); setPressing(false); if (g.axis === 'x') e.currentTarget.setPointerCapture?.(e.pointerId); }
      if (g.axis !== 'x') return;
      const pull = Math.max(0, mx * dir), eased = pull < 56 ? pull : 56 + (pull - 56) * 0.3;
      if (eased >= 56 && !g.armed) { g.armed = true; lightHaptic(); } else if (eased < 50) g.armed = false;
      setDx(Math.min(84, eased) * dir);
    }}
    onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onPointerLeave={() => { if (gesture.current?.axis !== 'x') end(false); }}
    onContextMenu={(e) => { e.preventDefault(); onMenu(message, row.current); }}>
    <span className="chat-reply-hint" aria-hidden="true" style={{ opacity: Math.min(1, Math.abs(dx) / 56) }}><CornerUpLeft size={18} /></span>
    <div className={`chat-bubble ${pressing ? 'is-pressing' : ''} ${message.kind === 'intake' || message.kind === 'checkin' || message.card ? 'is-card' : ''}`} style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : undefined }}
      tabIndex={0} aria-label={t('Message from {name} at {time}', { name: mine ? t('you') : t(message.from === 'coach' ? 'your coach' : 'the client'), time: timeOf(message.at) })}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ContextMenu') { e.preventDefault(); onMenu(message, row.current); } }}>
      {message.replyTo && <button type="button" className="chat-quote" onClick={() => onQuote(message.replyTo.id)}><b>{message.replyTo.from === ownRole ? t('You') : message.replyTo.from === 'coach' ? t('Coach') : t('Client')}</b><span>{message.replyTo.text}</span></button>}
      {message.context && <blockquote className="chat-context">{t(message.context)}</blockquote>}
      {message.kind === 'intake' && message.intake ? <IntakeMessage intake={message.intake} clientId={message.clientId} /> : message.kind === 'checkin' ? <CheckinMessage checkinId={message.checkinId} clientId={message.clientId} /> : message.card?.type === 'workout' ? <WorkoutCard card={message.card} /> : message.text ? <MessageText text={message.text} query={query} /> : null}
      {message.audio && <VoiceBubble file={message.audio} />}
      {message.file && <ChatMedia file={message.file} />}
      <small className="chat-meta">{message.starred?.[ownRole] && <Star size={11} className="chat-star" aria-label={t('Starred')} />}<time dateTime={message.at}>{timeOf(message.at)}</time>{mine && (message.read ? <CheckCheck size={13} aria-label={t('Read')} /> : <Check size={13} aria-label={t('Saved')} />)}</small>
    </div>
    {reactions.length > 0 && <span className="chat-reactions" aria-label={t('Reactions: {list}', { list: reactions.map(([, v]) => v).join(' ') })}>{reactions.map(([who, v]) => <i key={who}>{v}</i>)}</span>}
  </div>;
}

function ChatMedia({ file }) {
  const url = useFile(file.id);
  if (file.type?.startsWith('video')) return url ? <video className="chat-media" src={url} muted loop playsInline autoPlay controls aria-label={t(file.name)} /> : <div className="chat-media is-loading" />;
  if (file.type?.startsWith('audio')) return <VoiceBubble file={file} />;
  if (file.type === 'application/pdf') return <FileChip file={file} />;
  return <Media fileId={file.id} type={file.type} alt={file.name} className="chat-media" />;
}

// ---- Press-and-hold menu: quick reactions, reply, copy ----
function MessageMenu({ message, mine, ownRole, onClose, onReact, onReply, onStar }) {
  const first = useRef(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { first.current?.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key); }, []);
  const mineReaction = message.reactions?.[ownRole];
  return <div className="chat-menu-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`chat-menu ${mine ? 'is-mine' : ''}`} role="menu" aria-label={t('Message options')}>
      <div className="chat-menu-reactions" role="group" aria-label={t('React')}>
        {REACTIONS.map((emoji, i) => <button ref={i === 0 ? first : undefined} type="button" key={emoji} aria-pressed={mineReaction === emoji} aria-label={t('React with {emoji}', { emoji })} onClick={() => onReact(message, mineReaction === emoji ? null : emoji)}>{emoji}</button>)}
      </div>
      {excerpt(message) && <p className="chat-menu-preview">{excerpt(message)}</p>}
      <button type="button" role="menuitem" onClick={() => { onReply(message); onClose(); }}><CornerUpLeft size={18} />{t('Reply')}</button>
      <button type="button" role="menuitem" onClick={() => onStar(message, !message.starred?.[ownRole])}><Star size={18} />{message.starred?.[ownRole] ? t('Unstar') : t('Star')}</button>
      {message.text && <button type="button" role="menuitem" onClick={async () => { try { await navigator.clipboard.writeText(message.text); setCopied(true); lightHaptic(); setTimeout(onClose, 500); } catch { setCopied(false); } }}><Copy size={18} />{copied ? t('Copied') : t('Copy')}</button>}
    </div>
  </div>;
}

// ---- Attach: a photo or video, or one of your finished workouts ----
function AttachSheet({ coach, clientId, busy, onFile, onWorkout, onClose }) {
  const { data } = useApp();
  const sessions = coach ? [] : data.sessions.filter((s) => s.clientId === clientId).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  return <Modal title={t('Attach')} onClose={onClose} className="chat-attach-sheet">
    <label className="chat-attach-option"><ImageIcon size={20} /><span><b>{t('Photo or video')}</b><small>{t('Meals, progress or a form check')}</small></span><input type="file" accept="image/*,video/*" disabled={busy} aria-label={t('Attach photo, video or audio')} onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) { onFile(f); onClose(); } }} /></label>
    <label className="chat-attach-option"><FileText size={20} /><span><b>{t('Document')}</b><small>{t('A PDF, up to 20 MB')}</small></span><input type="file" accept="application/pdf" disabled={busy} aria-label={t('Attach a PDF document')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { onFile(f); onClose(); } }} /></label>
    {!coach && <>
      <h3 className="section-label">{t('Share a workout')}</h3>
      {sessions.length ? sessions.map((s) => <button type="button" key={s.id} className="chat-attach-option" disabled={busy} onClick={() => { onWorkout(s); onClose(); }}><Dumbbell size={20} /><span><b>{t(s.title)}</b><small>{formatDate(new Date(`${s.date}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short' })} · {s.sets.filter((x) => !x.skipped).length} {t('sets')}</small></span><ChevronRight size={16} /></button>)
        : <p className="muted">{t('Finished workouts appear here to share.')}</p>}
    </>}
  </Modal>;
}

export function Conversation({ clientId, coach = false, full = false, searching = false, onCloseSearch, jumpTo }) {
  const { data, update, messageContext, setMessageContext } = useApp();
  const draft = useEditDraft(`message.${connection()?.user?.id || 'device'}.${coach ? 'coach' : 'client'}.${clientId}`, { text: '', file: null, replyTo: null });
  const { text, file, replyTo } = draft.value;
  const [error, setError] = useState(''), [uploading, setUploading] = useState(false), [sending, setSending] = useState(false), [newMessages, setNewMessages] = useState(false);
  const [menu, setMenu] = useState(null), [attach, setAttach] = useState(false), [highlight, setHighlight] = useState(null), [hint, setHint] = useState('');
  const uploadLock = useRef(false), sendLock = useRef(false), thread = useRef(null), composer = useRef(null), nearBottom = useRef(true), previousThread = useRef(''), touchY = useRef(null);
  const reduced = useMotionReduced();
  const ownRole = coach ? 'coach' : 'client';
  const person = coach ? data.clients.find((client) => client.id === clientId)?.name : data.coach.name;
  const messages = data.messages.filter((message) => message.clientId === clientId).sort((a, b) => a.at.localeCompare(b.at));
  const { wallpaper } = useWallpaper(clientId);
  // Where unread messages began when the thread opened; the divider stays while it's open.
  const [unreadFrom] = useState(() => { const first = messages.find((m) => m.from !== ownRole && !m.read); return first ? { id: first.id, count: messages.filter((m) => m.from !== ownRole && !m.read).length } : null; });
  const [arrived, setArrived] = useState(0);
  const seen = useRef(messages.length);
  // Search in this conversation: matches, newest first, stepping with the arrows.
  const [query, setQuery] = useState(''), [hit, setHit] = useState(0);
  const q = query.trim().toLowerCase();
  const matches = q.length > 1 ? messages.filter((m) => (m.text || '').toLowerCase().includes(q)).map((m) => m.id).reverse() : [];
  const setText = (value) => draft.setValue((previous) => ({ ...previous, text: value }));
  const setFile = (value) => draft.setValue((previous) => ({ ...previous, file: value }));
  const setReply = (value) => draft.setValue((previous) => ({ ...previous, replyTo: value }));
  useEffect(() => {
    if (messages.some((message) => message.from !== ownRole && !message.read))
      update((workspace) => workspace.messages.filter((message) => message.clientId === clientId && message.from !== ownRole).forEach((message) => { message.read = true; }));
  }, [clientId, coach, messages.length]);
  useEffect(() => {
    if (messageContext && (!messageContext.clientId || messageContext.clientId === clientId) && messageContext.text)
      draft.setValue((previous) => ({ ...previous, text: previous.text || messageContext.text }));
  }, [messageContext]);
  useLayoutEffect(() => { const element = composer.current; if (element) { element.style.height = 'auto'; element.style.height = `${Math.min(120, element.scrollHeight)}px`; } }, [text]);
  function latest(instant = false) { thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: instant || reduced ? 'instant' : 'smooth' }); nearBottom.current = true; setNewMessages(false); setArrived(0); seen.current = messages.length; }
  useLayoutEffect(() => {
    const key = `${clientId}:${ownRole}`, initial = previousThread.current !== key;
    // Opening a thread with unread messages starts at the first one, under the divider.
    if (initial && unreadFrom) {
      // Done now, before paint, so it never lands after the reader has started scrolling.
      const divider = document.getElementById(`unread-${clientId}`), box = thread.current;
      if (divider && box) box.scrollTop += divider.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
      nearBottom.current = false;
    }
    else if (initial || nearBottom.current || messages.at(-1)?.from === ownRole) latest(initial);
    else { setNewMessages(true); setArrived(Math.max(0, messages.length - seen.current)); }
    previousThread.current = key;
  }, [clientId, coach, messages.length]);
  // When the keyboard opens the thread gets shorter; if you were reading the latest
  // messages, keep them in view right above the composer.
  useEffect(() => {
    const element = thread.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let height = element.clientHeight;
    const observer = new ResizeObserver(() => {
      if (element.clientHeight < height && nearBottom.current) element.scrollTop = element.scrollHeight;
      height = element.clientHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  async function push(fields) {
    const context = !messageContext?.clientId || messageContext.clientId === clientId ? messageContext?.title || '' : '';
    const message = { id: uid(), clientId, from: ownRole, text: '', context, at: new Date().toISOString(), read: false, ...(replyTo ? { replyTo } : {}), ...fields };
    const result = await update((workspace) => workspace.messages.push(message));
    if (result?.error) throw new Error(result.error);
    mediumHaptic();
    setMessageContext(null);
    latest();
  }
  async function send(event) {
    event?.preventDefault();
    if (uploadLock.current || sendLock.current || (!text.trim() && !file)) return;
    sendLock.current = true; setSending(true); setError('');
    const sent = text;
    try {
      await push({ text: text.trim(), file });
      // The box stays editable while sending (so the keyboard stays up); keep anything
      // typed after pressing Send.
      const now = composer.current?.value ?? sent;
      if (now === sent) draft.clear();
      else draft.setValue((previous) => ({ ...previous, text: (previous.text || '').startsWith(sent) ? previous.text.slice(sent.length).replace(/^\s+/, '') : previous.text }));
      composer.current?.focus();
    }
    catch (issue) { setError(issue.message || t('Your message was not sent. Your draft is still here.')); }
    finally { sendLock.current = false; setSending(false); }
  }
  async function sendOnce(fields, failMessage) {
    if (sendLock.current) return false;
    sendLock.current = true; setSending(true); setError('');
    try { await push(fields); setReply(null); return true; }
    catch (issue) { setError(issue.message || failMessage); return false; }
    finally { sendLock.current = false; setSending(false); }
  }
  async function upload(selected) {
    if (uploadLock.current) return;
    uploadLock.current = true; setUploading(true); setError('');
    try { setFile(await saveFile(selected, { types: ['image/', 'video/', 'audio/', 'application/pdf'], maxMB: selected.type === 'application/pdf' ? 20 : 30, clientId })); }
    catch (issue) { setError(issue.message); } finally { uploadLock.current = false; setUploading(false); }
  }
  async function shareWorkout(session) {
    const done = session.sets.filter((s) => !s.skipped);
    const card = { type: 'workout', sessionId: session.id, title: session.title, date: session.date, minutes: Math.max(1, Math.round((session.duration || 60) / 60)), sets: done.length, volume: Math.round(done.reduce((n, s) => n + (s.kind === 'Duration' ? 0 : s.weight * s.reps), 0)), prs: session.prs || [] };
    await sendOnce({ card, text: '' }, t('The workout was not shared. Try again.'));
  }
  async function react(message, emoji) {
    const result = await update((workspace) => { const row = workspace.messages.find((m) => m.id === message.id); if (!row) return; const next = { ...(row.reactions || {}) }; if (emoji) next[ownRole] = emoji; else delete next[ownRole]; if (Object.keys(next).length) row.reactions = next; else delete row.reactions; });
    if (result?.error) { setError(result.error); warningHaptic(); return; }
    lightHaptic(); setMenu(null);
  }
  async function star(message, on) {
    const result = await update((workspace) => { const row = workspace.messages.find((m) => m.id === message.id); if (!row) return; const next = { ...(row.starred || {}) }; if (on) next[ownRole] = true; else delete next[ownRole]; if (Object.keys(next).length) row.starred = next; else delete row.starred; });
    if (result?.error) { setError(result.error); warningHaptic(); return; }
    lightHaptic(); setMenu(null);
  }
  // Search and "jump to a starred message" land on the message and flash it.
  useEffect(() => { if (matches.length) quote(matches[Math.min(hit, matches.length - 1)]); }, [q, hit]);
  useEffect(() => { if (jumpTo?.id) setTimeout(() => quote(jumpTo.id), 60); }, [jumpTo]);
  useEffect(() => { if (!searching) { setQuery(''); setHit(0); } }, [searching]);
  function quote(id) {
    const target = document.getElementById(`msg-${id}`);
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
    setHighlight(id); setTimeout(() => setHighlight(null), 1200);
  }
  const startReply = (message) => { setReply({ id: message.id, from: message.from, text: excerpt(message) }); composer.current?.focus(); };

  const rows = messages.map((m, i) => {
    const prev = messages[i - 1], next = messages[i + 1];
    const close = (a, b) => a && b && a.from === b.from && Math.abs(Date.parse(b.at) - Date.parse(a.at)) < GROUP_MS && dayKey(new Date(a.at)) === dayKey(new Date(b.at));
    return { m, first: !close(prev, m), last: !close(m, next), newDay: !prev || dayKey(new Date(prev.at)) !== dayKey(new Date(m.at)) };
  });

  return <section className={`card messages refined-messages chat ${full ? 'is-full' : ''}`} aria-label={t('Conversation with {person}', { person })}>
    {!full && <div className="conversation-heading"><Avatar name={person || 'Coach'} photo={coach ? data.clients.find((c) => c.id === clientId)?.photo : data.coach.photo} /><span><h2>{person}</h2><small>{coach ? t('Client conversation') : t('Your coach')}</small></span><span className="conversation-privacy">{t('Private')}</span></div>}
    {searching && <div className="chat-search" role="search">
      <Search size={17} aria-hidden="true"/>
      <input autoFocus type="search" value={query} onChange={(e) => { setQuery(e.target.value); setHit(0); }} placeholder={t('Search this chat')} aria-label={t('Search this chat')} enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setHit((h) => (matches.length ? (h + 1) % matches.length : 0)); } if (e.key === 'Escape') onCloseSearch?.(); }}/>
      <small aria-live="polite">{q.length > 1 ? (matches.length ? t('{n} of {total}', { n: Math.min(hit, matches.length - 1) + 1, total: matches.length }) : t('No matches')) : ''}</small>
      <IconButton label={t('Older match')} disabled={matches.length < 2} onClick={() => setHit((h) => (h + 1) % matches.length)}><ChevronUp size={18}/></IconButton>
      <IconButton label={t('Newer match')} disabled={matches.length < 2} onClick={() => setHit((h) => (h - 1 + matches.length) % matches.length)}><ChevronDown size={18}/></IconButton>
      <IconButton label={t('Close search')} onClick={onCloseSearch}><X size={18}/></IconButton>
    </div>}
    <div ref={thread} className={`message-thread chat-thread ${wallpaperClass(wallpaper)}`} style={wallpaperStyle(wallpaper)} role="log" aria-label={t('Conversation history')} aria-relevant="additions"
      onScroll={() => { const element = thread.current; nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60; if (nearBottom.current) setNewMessages(false); }}
      onLoadCapture={() => { if (nearBottom.current) latest(true); }}
      onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
      onTouchMove={(e) => { if (touchY.current != null && e.touches[0].clientY - touchY.current > 14 && document.activeElement === composer.current) { composer.current.blur(); touchY.current = null; } }}>
      {rows.map(({ m, first, last, newDay }) => <React.Fragment key={m.id}>
        {newDay && <div className="message-date"><span>{dayKey(new Date(m.at)) === dayKey() ? t('Today') : dayKey(new Date(m.at)) === dayKey(new Date(Date.now() - 864e5)) ? t('Yesterday') : new Date(m.at).toLocaleDateString(locale(), { month: 'short', day: 'numeric' })}</span></div>}
        {unreadFrom?.id === m.id && <div className="chat-unread-divider" id={`unread-${clientId}`} role="separator"><span>{unreadFrom.count === 1 ? t('1 unread message') : t('{count} unread messages', { count: unreadFrom.count })}</span></div>}
        <Bubble message={m} mine={m.from === ownRole} ownRole={ownRole} first={first} last={last} highlighted={highlight === m.id} query={matches.includes(m.id) ? q : ''} onReply={startReply} onQuote={quote} onMenu={(message) => setMenu(message)} />
      </React.Fragment>)}
      {!messages.length && <Empty art="chat-start" icon={MessageCircle} title={t('Start the conversation')} detail={t('Questions, small wins, or a technique check—send it here.')} />}
    </div>
    {newMessages && <button className="message-jump" onClick={() => latest()}><ArrowDown size={15} />{t('Jump to latest')}{arrived > 0 && <i className="message-jump-count" aria-hidden="true">{arrived}</i>}</button>}
    {coach && <details className="saved-replies"><summary>{t('Saved replies')}<ChevronRight size={14} /></summary><Field label={t('Quick reply')}><select defaultValue="" onChange={(event) => { setText(event.target.value); event.target.value = ''; composer.current?.focus(); }}><option value="" disabled>{t('Choose a saved reply')}</option>{data.savedReplies.map((reply) => <option key={reply}>{reply}</option>)}</select></Field></details>}
    {messageContext?.title && (!messageContext.clientId || messageContext.clientId === clientId) && <Notice>{t('About:')} {t(messageContext.title)} <button className="text-link" onClick={() => setMessageContext(null)}>{t('Remove')}</button></Notice>}
    {replyTo && <div className="chat-reply-bar"><CornerUpLeft size={16} aria-hidden="true" /><span><b>{t('Replying to {name}', { name: replyTo.from === ownRole ? t('yourself') : replyTo.from === 'coach' ? t('your coach') : t(person || 'the client') })}</b><small>{replyTo.text}</small></span><IconButton label={t('Cancel reply')} onClick={() => setReply(null)}><X size={17} /></IconButton></div>}
    {file && <div className="message-attachment chat-attachment"><ImageIcon size={16} /><span>{t(file.name)}</span><IconButton label={t('Remove attachment')} disabled={sending} onClick={() => setFile(null)}><X size={17} /></IconButton></div>}
    <Composer coach={coach} composer={composer} text={text} file={file} sending={sending} uploading={uploading} onText={setText} onSend={send} onAttach={() => setAttach(true)} clientId={clientId}
      onVoice={async (recording) => {
        setUploading(true); setError('');
        try { const saved = await saveFile(recording.file, { types: ['audio/'], maxMB: 12, clientId, purpose: 'voice' }); setUploading(false); await sendOnce({ audio: { ...saved, duration: recording.duration } }, t('The voice note was not sent. Try again.')); }
        catch (issue) { setUploading(false); setError(issue.message); }
      }} onHint={setHint} />
    <div className="message-status" role="status">{uploading ? t('Saving attachment…') : sending ? t('Saving message…') : hint || (text || file ? t('Draft saved on this device') : full ? '' : connection() ? t('Saved to your private coaching account') : t('Device preview · messages stay on this device'))}</div>
    {(error || draft.error) && <p className="error" role="alert">{error || draft.error}</p>}
    {menu && <MessageMenu message={menu} mine={menu.from === ownRole} ownRole={ownRole} onClose={() => setMenu(null)} onReact={react} onReply={startReply} onStar={star} />}
    {attach && <AttachSheet coach={coach} clientId={clientId} busy={sending || uploading} onClose={() => setAttach(false)} onFile={upload} onWorkout={shareWorkout} />}
  </section>;
}

// ---- Composer: attach, write, then send, or hold the mic for a voice note ----
function Composer({ coach, composer, text, file, sending, uploading, onText, onSend, onAttach, onVoice, onHint }) {
  const hold = useRef(null);
  const [cancelArmed, setCancelArmed] = useState(false), [locked, setLocked] = useState(false);
  const recorder = useVoiceRecorder({ onLimit: () => finish(false) });
  const recording = recorder.state !== 'idle';
  const canSend = Boolean(text.trim() || file);
  async function finish(cancel) {
    hold.current = null; setLocked(false); setCancelArmed(false);
    const result = await recorder.stop(cancel);
    if (result) onVoice(result);
    else if (!cancel) onHint(t('Hold the mic to record, release to send.'));
  }
  useEffect(() => { if (recorder.error) onHint(recorder.error); }, [recorder.error]);
  const dir = rtl() ? 1 : -1;
  return <form className={`message-compose chat-compose ${recording ? 'is-recording' : ''}`} onSubmit={onSend} aria-busy={sending}>
    {!recording && <IconButton label={t('Attach')} disabled={uploading || sending} onClick={onAttach}><Plus size={20} /></IconButton>}
    {recording
      ? <div className="chat-recording" role="status" aria-live="polite">
          <span className="chat-recording-dot" aria-hidden="true" />
          <span className="chat-recording-time">{duration(recorder.seconds)}</span>
          <span className="chat-recording-wave" aria-hidden="true">{recorder.levels.map((v, i) => <i key={i} style={{ '--h': Math.max(0.12, v) }} />)}</span>
          {locked ? <IconButton label={t('Cancel voice note')} onClick={() => finish(true)}><Trash2 size={18} /></IconButton>
            : <span className={`chat-recording-cancel ${cancelArmed ? 'is-armed' : ''}`}>{cancelArmed ? t('Release to cancel') : t('‹ Slide to cancel')}</span>}
        </div>
      : <textarea ref={composer} aria-label={t('Message')} rows={1} value={text} maxLength={4000} aria-busy={sending || undefined} placeholder={t('Write a message…')} onChange={(event) => onText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) onSend(event); }} />}
    {canSend && !recording
      ? <IconButton label={sending ? t('Sending message') : t('Send message')} type="submit" disabled={uploading || sending} onPointerDown={(e) => { if (e.pointerType !== 'mouse') e.preventDefault(); }}><Send size={19} /></IconButton>
      : locked
        ? <IconButton label={t('Send voice note')} onClick={() => finish(false)}><Send size={19} /></IconButton>
        : <button type="button" className={`chat-mic ${recording ? 'is-live' : ''}`} aria-label={t('Hold to record a voice note')} disabled={uploading || sending}
            onPointerDown={async (e) => {
              if (e.button > 0) return;
              e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId);
              hold.current = { x: e.clientX, at: performance.now(), released: false };
              onHint('');
              const ok = await recorder.start();
              if (ok) lightHaptic();
              if (ok && hold.current?.released) finish(hold.current.cancel || performance.now() - hold.current.at < 350);
            }}
            onPointerMove={(e) => { const h = hold.current; if (!h || locked) return; const armed = (e.clientX - h.x) * dir > 90; if (armed !== cancelArmed) { setCancelArmed(armed); if (armed) warningHaptic(); } h.cancel = armed; }}
            onPointerUp={() => { const h = hold.current; if (!h || locked) return; h.released = true; if (recorder.state === 'recording') finish(h.cancel || performance.now() - h.at < 350); }}
            onPointerCancel={() => { if (hold.current && !locked) finish(true); }}
            onKeyDown={async (e) => { if ((e.key === 'Enter' || e.key === ' ') && !recording) { e.preventDefault(); if (await recorder.start()) setLocked(true); } }}
            onContextMenu={(e) => e.preventDefault()}>
            <Mic size={20} />
          </button>}
  </form>;
}

// ---- The client's full-screen chat ----
// Swipe from the leading screen edge to go back, like WhatsApp: the chat follows the finger
// 1:1 and the screen underneath shows through. Past a third of the width (or a quick
// flick) it slides away and goes back; otherwise it springs back. Mirrored in Arabic.
// Only touches that start within 24 px of the edge count, so swipe-to-reply on a message
// bubble keeps working everywhere else.
function useEdgeSwipeBack(ref, onBack) {
  const reduced = useMotionReduced();
  const back = useRef(onBack), still = useRef(reduced);
  back.current = onBack; still.current = reduced;
  // Touch events, not pointer events: iOS cancels pointer events as soon as it decides a
  // drag is a page pan, while a touchmove can be claimed (preventDefault) once the swipe
  // is clearly sideways.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let g = null;
    const root = document.documentElement;
    const finish = () => { delete root.dataset.chatSwiping; };
    function start(e) {
      if (e.touches.length !== 1) { g = null; return; }
      const touch = e.touches[0], rtl = language() === 'ar', box = el.getBoundingClientRect();
      const fromEdge = rtl ? box.right - touch.clientX : touch.clientX - box.left;
      if (fromEdge > 24) { g = null; return; }
      e.stopPropagation(); // a message bubble under the finger doesn't start a reply
      g = { x: touch.clientX, y: touch.clientY, at: performance.now(), dx: 0, rtl, width: el.clientWidth, passed: false, horizontal: null };
    }
    function move(e) {
      if (!g) return;
      const touch = e.touches[0], raw = (touch.clientX - g.x) * (g.rtl ? -1 : 1), dy = touch.clientY - g.y;
      if (g.horizontal === null) {
        if (Math.abs(raw) < 8 && Math.abs(dy) < 8) return;
        g.horizontal = raw > 0 && Math.abs(raw) > Math.abs(dy);
        if (!g.horizontal) { g = null; return; }
        root.dataset.chatSwiping = 'true';
      }
      e.preventDefault();
      e.stopPropagation();
      g.dx = Math.max(0, raw);
      const passed = g.dx > g.width / 3;
      if (passed !== g.passed) { g.passed = passed; if (passed) lightHaptic(); }
      el.style.transition = 'none';
      el.style.transform = `translateX(${g.rtl ? -g.dx : g.dx}px)`;
    }
    function end() {
      const gesture = g;
      g = null;
      if (!gesture?.horizontal) return;
      const speed = gesture.dx / Math.max(1, performance.now() - gesture.at);
      const leave = gesture.dx > gesture.width / 3 || (speed > 0.6 && gesture.dx > 40);
      if (leave) {
        if (still.current) { finish(); back.current(); return; }
        el.style.transition = 'transform 220ms cubic-bezier(.2,.8,.2,1)';
        el.style.transform = `translateX(${gesture.rtl ? '-' : ''}100%)`;
        setTimeout(() => { finish(); back.current(); }, 200);
      } else {
        el.style.transition = still.current ? 'none' : 'transform 260ms cubic-bezier(.16,1.08,.32,1)';
        el.style.transform = '';
        setTimeout(finish, still.current ? 0 : 260);
      }
    }
    el.addEventListener('touchstart', start, { capture: true, passive: true });
    el.addEventListener('touchmove', move, { capture: true, passive: false });
    el.addEventListener('touchend', end, { capture: true });
    el.addEventListener('touchcancel', end, { capture: true });
    return () => {
      el.removeEventListener('touchstart', start, { capture: true });
      el.removeEventListener('touchmove', move, { capture: true });
      el.removeEventListener('touchend', end, { capture: true });
      el.removeEventListener('touchcancel', end, { capture: true });
      finish();
    };
  }, []);
  return {};
}

// The full-screen conversation. Clients see their coach; on a phone, coaches open each
// client's thread here from their Chats list. The tab bar and the screen underneath are
// hidden while it is open.
export function ChatScreen({ onBack, clientId, coach = false, onProfile }) {
  const { data, client: own } = useApp();
  const client = clientId ? data.clients.find((c) => c.id === clientId) || own : own;
  const [info, setInfo] = useState(false), [searching, setSearching] = useState(false), [jumpTo, setJumpTo] = useState(null);
  const ref = useRef(null);
  const swipe = useEdgeSwipeBack(ref, onBack);
  useEffect(() => {
    lockPageScroll();
    const root = document.documentElement;
    root.dataset.chatOpen = 'true';
    return () => { unlockPageScroll(); delete root.dataset.chatOpen; };
  }, []);
  const person = coach ? client.name : data.coach.name;
  const photo = coach ? client.photo : data.coach.photo;
  const muted = coach && data.coach.chatPrefs?.muted?.includes(client.id);
  return <section ref={ref} className={`chat-screen ${coach ? 'is-coach' : ''}`} aria-label={t('Chat with {person}', { person: t(person) })} {...swipe}>
    <header className="chat-header">
      <IconButton label={coach ? t('Back to chats') : t('Back')} className="icon-btn chat-back" onClick={onBack}><ArrowLeft size={24} className="chat-back-icon" /></IconButton>
      <button type="button" className="chat-header-person" onClick={() => setInfo(true)} aria-label={t('Contact info for {person}', { person: t(person) })}>
        <Avatar name={person} photo={photo} />
        <span className="chat-title"><b>{t(person)}{muted && <BellOff size={13} className="chat-muted" aria-label={t('Muted')} />}</b><small>{coach ? t('Client · Tap for contact info') : t('Your coach · Tap for contact info')}</small></span>
      </button>
      <IconButton label={t('Search this chat')} onClick={() => setSearching(true)}><Search size={20} /></IconButton>
      <IconButton label={t('Contact info')} onClick={() => setInfo(true)}><Info size={21} /></IconButton>
    </header>
    <Conversation clientId={client.id} coach={coach} full searching={searching} onCloseSearch={() => setSearching(false)} jumpTo={jumpTo} />
    {info && <ContactInfo client={client} coach={coach} onClose={() => setInfo(false)} onSearch={() => { setInfo(false); setSearching(true); }} onJump={(id) => { setInfo(false); setJumpTo({ id, at: Date.now() }); }} onProfile={onProfile} />}
  </section>;
}

// Contact info: who this is and how to reach them, what you've shared, starred messages,
// search, wallpaper and (for coaches) mute and the full client profile.
function ContactInfo({ client, coach, onClose, onSearch, onJump, onProfile }) {
  const { data, navigate, notify } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [wallpaper, setWallpaper] = useState(false), [viewer, setViewer] = useState(null);
  const ownRole = coach ? 'coach' : 'client';
  const person = coach ? client.name : data.coach.name;
  const photo = coach ? client.photo : data.coach.photo;
  const phone = coach ? client.phone : data.coach.phone;
  const email = coach ? client.email : data.coach.email;
  const thread = data.messages.filter((m) => m.clientId === client.id).sort((a, b) => b.at.localeCompare(a.at));
  const media = thread.filter((m) => m.file && /^(image|video)\//.test(m.file.type || ''));
  const files = thread.filter((m) => m.file?.type === 'application/pdf');
  const starred = thread.filter((m) => m.starred?.[ownRole]);
  const links = thread.filter((m) => /https?:\/\//.test(m.text || ''));
  const checkins = data.checkins.filter((c) => c.clientId === client.id);
  const prefs = data.coach.chatPrefs || {};
  const muted = coach && prefs.muted?.includes(client.id);
  const toggleMute = () => save((d) => { const p = d.coach.chatPrefs ||= {}; const list = new Set(p.muted || []); if (list.has(client.id)) list.delete(client.id); else list.add(client.id); p.muted = [...list]; });
  async function copy(value) { try { await navigator.clipboard.writeText(value); lightHaptic(); notify(t('Copied')); } catch {} }
  return <Modal title={t('Contact info')} onClose={onClose} className="contact-info">
    <div className="contact-hero">
      <button type="button" className="contact-photo" disabled={!photo} onClick={() => setViewer(photo)} aria-label={photo ? t('View photo') : undefined}><Avatar name={person} photo={photo} size="large" /></button>
      <h2>{t(person)}</h2>
      <p className="muted">{coach ? t('Client') : t('Your coach')}{coach && client.goal ? ` · ${t(client.goal)}` : ''}</p>
    </div>
    <div className="contact-actions">
      <button type="button" onClick={onClose}><MessageCircle size={20}/>{t('Message')}</button>
      <button type="button" onClick={onSearch}><Search size={20}/>{t('Search')}</button>
      <button type="button" onClick={() => setWallpaper(true)}><Wallpaper size={20}/>{t('Wallpaper')}</button>
      {coach && <button type="button" aria-pressed={muted} disabled={saving} onClick={toggleMute}><BellOff size={20}/>{muted ? t('Unmute') : t('Mute')}</button>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {(phone || email) && <div className="card list contact-details">
      {phone && <div className="contact-line"><Phone size={18} aria-hidden="true"/><a href={`tel:${phone.replace(/[^+\d]/g, '')}`} dir="ltr">{phone}</a><button type="button" className="text-link" onClick={() => copy(phone)}>{t('Copy')}</button></div>}
      {email && <div className="contact-line"><Mail size={18} aria-hidden="true"/><a href={`mailto:${email}`} dir="ltr">{email}</a><button type="button" className="text-link" onClick={() => copy(email)}>{t('Copy')}</button></div>}
    </div>}
    {coach && <button type="button" className="chat-attach-option" onClick={() => { onClose(); onProfile?.('Overview'); }}><FileText size={20} /><span><b>{t('Open {name}’s profile', { name: t(client.name.split(' ')[0]) })}</b><small>{t('Plan, nutrition, progress and notes')}</small></span><ChevronRight size={18} /></button>}
    <h3 className="section-label">{t('Photos and videos')} · {media.length}</h3>
    {media.length ? <div className="contact-media">{media.slice(0, 12).map((m) => <button type="button" key={m.id} onClick={() => onJump(m.id)} aria-label={t('Show in chat')}><ChatThumb file={m.file}/></button>)}</div> : <p className="muted">{t('Nothing shared yet.')}</p>}
    {files.length > 0 && <><h3 className="section-label">{t('Documents')} · {files.length}</h3>{files.map((m) => <FileChip key={m.id} file={m.file}/>)}</>}
    {links.length > 0 && <><h3 className="section-label">{t('Links')} · {links.length}</h3>{links.slice(0, 8).map((m) => <button type="button" key={m.id} className="contact-starred" onClick={() => onJump(m.id)}><span>{m.text.match(/https?:\/\/[^\s]+/)[0]}</span></button>)}</>}
    <h3 className="section-label">{t('Starred')} · {starred.length}</h3>
    {starred.length ? starred.map((m) => <button type="button" key={m.id} className="contact-starred" onClick={() => onJump(m.id)}><Star size={15} aria-hidden="true"/><span>{excerpt(m) || t('Message')}</span><small>{shortTime(m.at)}</small></button>) : <p className="muted">{t('Press and hold a message, then Star, to keep it here.')}</p>}
    <h3 className="section-label">{t('Shared documents')}</h3>
    <p className="muted">{coach ? t('What {client} has shared with you. Only the two of you can open these.', { client: t(client.name.split(' ')[0]) }) : t('What you’ve shared with {coach}. Only the two of you can open these.', { coach: t(data.coach.name.split(' ')[0]) })}</p>
    {client.intake ? <IntakePdfButton intake={client.intake} client={client} /> : <p className="muted">{t('Intake not sent yet.')}</p>}
    {coach
      ? <button type="button" className="chat-attach-option" onClick={() => { onClose(); onProfile?.('Check-ins'); }}><FileText size={20} /><span><b>{t('{count} check-ins', { count: checkins.length })}</b><small>{t('Open {client}’s check-ins', { client: t(client.name.split(' ')[0]) })}</small></span><ChevronRight size={18} /></button>
      : <button type="button" className="chat-attach-option" onClick={() => { onClose(); navigate('coach', 'Check-in'); }}><FileText size={20} /><span><b>{t('{count} check-ins', { count: checkins.length })}</b><small>{t('Open your check-in history')}</small></span><ChevronRight size={18} /></button>}
    {wallpaper && <WallpaperSheet chatId={client.id} name={person} onClose={() => setWallpaper(false)} />}
    {viewer && <Modal title={t(person)} onClose={() => setViewer(null)} className="contact-photo-viewer"><Media fileId={viewer.id} type={viewer.type} alt={t(person)} /></Modal>}
  </Modal>;
}
function ChatThumb({ file }) {
  const url = useFile(file.id);
  if (!url) return <span className="contact-thumb is-loading" />;
  return file.type.startsWith('video') ? <video className="contact-thumb" src={url} muted playsInline preload="metadata" /> : <img className="contact-thumb" src={url} alt="" />;
}
const shortTime = (iso) => new Date(iso).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
