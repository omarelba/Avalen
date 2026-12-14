import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, X } from 'lucide-react';
import { useApp } from './context.js';
import { motionReduced } from './motion.jsx';
import { PROMPTS, answer, intentFor } from './assistant-answers.js';

import { t } from './i18n.js';
function Mark({ className = '' }) {
  return <svg className={`assistant-mark ${className}`} viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><path d="M29.5 72 50 33 70.5 72"/></svg>;
}

// Whether the floating button, centred at `center`, would cover a control or readable content:
// a small control (a button, link, chevron, field), or text, an icon or an image. Large
// tappable cards only count where their text or icons are, not their empty padding.
const CONTROL = 'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="link"]';
export function fabCovers(center, fab) {
  if (typeof document === 'undefined' || !document.elementsFromPoint) return false;
  // Sample the button's real rim (it is about 60 px), not a smaller inner circle.
  const R = Math.max(22, (fab?.getBoundingClientRect().width || 44) / 2);
  const D = R * 0.72; // diagonal points on the same rim
  for (const [dx, dy] of [[0, 0], [-D, -D], [D, -D], [-D, D], [D, D], [0, -R], [-R, 0], [R, 0], [0, R]]) {
    const el = document.elementsFromPoint(center.x + dx, center.y + dy).find((node) => !fab.contains(node));
    if (!el || el === document.documentElement || el === document.body) continue;
    if (el.closest('.bottom-nav, nav[aria-label]')) continue; // the tab bar sits below the button
    const control = el.closest(CONTROL);
    if (control) {
      const box = control.getBoundingClientRect();
      if (box.width * box.height < 240 * 90) return true;
    }
    if (el.closest('svg, img, video, canvas')) return true;
    if ([...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())) return true;
  }
  return false;
}

// A small floating Avalen mark. It opens a chat that answers from saved records,
// with preset questions for the signed-in role.
export function AvalenAssistant() {
  const { data, client, role, selectedClientId, navigate, selectClient } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState('');
  const fab = useRef(null), input = useRef(null), list = useRef(null), timer = useRef(null);
  const name = role === 'coach' ? data.coach?.name?.split(' ')[0] : client.name?.split(' ')[0];

  useEffect(() => () => clearTimeout(timer.current), []);
  // Step aside while the page scrolls down, so the button never sits on what you're reading.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = scrollY, frame = 0;
    const check = () => {
      frame = 0;
      const now = scrollY;
      if (now < 48 || now < last - 6) setTucked(false);
      else if (now > last + 6) setTucked(true);
      last = now;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    addEventListener('scroll', onScroll, { passive: true });
    return () => { removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);
  // Never sit on top of a control or text: when something is underneath, the button steps
  // aside and comes back once the space under it is clear (checked when scrolling stops, on
  // resize and every so often, since content changes without scrolling).
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    let center = null, idle = 0, clearSince = 0;
    const measure = () => {
      const el = fab.current;
      if (!el || el.classList.contains('is-open')) return;
      if (!el.classList.contains('is-tucked') && !el.classList.contains('is-covering')) {
        const r = el.getBoundingClientRect();
        if (r.width) center = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
      }
      if (!center || document.querySelector('dialog[open], .assistant-layer')) return;
      const hit = fabCovers(center, el);
      if (hit) { clearSince = 0; setCovering(true); }
      else if (!clearSince) clearSince = Date.now();
      else if (Date.now() - clearSince > 250) setCovering(false);
    };
    const onScroll = () => { clearTimeout(idle); idle = setTimeout(measure, 160); };
    const onResize = () => { center = null; setCovering(false); setTimeout(measure, 300); };
    const tick = setInterval(measure, 700);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize);
    setTimeout(measure, 900);
    return () => { clearInterval(tick); clearTimeout(idle); removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); };
  }, []);
  useEffect(() => { setMessages([]); setThinking(false); }, [role]);
  useEffect(() => {
    if (!open) return;
    const close = event => { if (event.key === 'Escape') shut(); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: motionReduced() ? 'instant' : 'smooth' }); }, [messages, thinking]);

  function shut() { setOpen(false); requestAnimationFrame(() => fab.current?.focus()); }
  function ask(question, intent = intentFor(role, question)) {
    if (thinking || !question.trim()) return;
    const reply = answer(intent, { data, client, role, selectedClientId });
    setMessages(rows => [...rows, { id: `${Date.now()}q`, from: 'you', text: question.trim() }]);
    setDraft('');
    setThinking(true);
    timer.current = setTimeout(() => {
      setThinking(false);
      setMessages(rows => [...rows, { id: `${Date.now()}a`, from: 'avalen', ...reply }]);
    }, motionReduced() ? 0 : 650);
  }
  function go(action) { shut(); navigate(action.screen, action.tab || ''); }
  function openClient(id) { shut(); selectClient(id); }

  return <>
    <button ref={fab} type="button" className={`assistant-fab ${open ? 'is-open' : ''} ${tucked && !open ? 'is-tucked' : ''} ${covering && !tucked && !open ? 'is-tucked is-covering' : ''}`} tabIndex={(tucked || covering) && !open ? -1 : undefined} aria-label={t('Ask Avalen')} aria-expanded={open} aria-haspopup="dialog" onClick={() => { setOpen(true); requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }}>
      <Mark/><span className="assistant-fab-halo" aria-hidden="true"/>
    </button>
    {open && <div className="assistant-layer" onClick={event => { if (event.target === event.currentTarget) shut(); }}>
      <section className="assistant-panel" role="dialog" aria-modal="true" aria-label={t('Avalen assistant')}>
        <header className="assistant-head">
          <Mark className={thinking ? 'is-live' : ''}/>
          <div><b>{t('Avalen')}</b><small>{t('Answers from your saved records')}</small></div>
          <button type="button" className="assistant-close" aria-label={t('Close assistant')} onClick={shut}><X size={20}/></button>
        </header>
        <div className="assistant-thread" ref={list} aria-live="polite">
          <div className="assistant-msg from-avalen"><p>{name ? t('Hi {name}. ', { name }) : ''}{role === 'coach' ? t('Ask about your clients: who needs you, check-ins, missed sessions and payments.') : t('Ask about your training, food and progress. I answer from what you’ve logged.')}</p></div>
          {messages.map(m => <div key={m.id} className={`assistant-msg from-${m.from}`}>
            <p>{m.text}</p>
            {m.points?.length > 0 && <ul>{m.points.map(([label, value, clientId], index) => <li key={index}>{clientId ? <button type="button" onClick={() => openClient(clientId)}><span>{label}</span><small>{value}</small><ArrowRight size={14}/></button> : <><span>{label}</span>{value && <small>{value}</small>}</>}</li>)}</ul>}
            {m.more && <p className="assistant-more">{m.more}</p>}
            {m.note && <p className="assistant-note">{m.note}</p>}
            {m.action && <button type="button" className="assistant-action" onClick={() => go(m.action)}>{t(m.action.label)}<ArrowRight size={15}/></button>}
            {m.clientId && <button type="button" className="assistant-action" onClick={() => openClient(m.clientId)}>{t('Open client')}<ArrowRight size={15}/></button>}
          </div>)}
          {thinking && <div className="assistant-msg from-avalen is-thinking" role="status" aria-label={t('Avalen is thinking')}><span/><span/><span/></div>}
        </div>
        <div className="assistant-prompts" role="group" aria-label={t('Suggested questions')}>
          {PROMPTS[role].map(([intent, label]) => <button key={intent} type="button" disabled={thinking} onClick={() => ask(label, intent)}>{label}</button>)}
        </div>
        <form className="assistant-input" onSubmit={event => { event.preventDefault(); ask(draft); }}>
          <input ref={input} value={draft} maxLength={300} onChange={event => setDraft(event.target.value)} placeholder={t('Ask Avalen…')} aria-label={t('Ask Avalen a question')}/>
          <button type="submit" aria-label={t('Send')} disabled={!draft.trim() || thinking}><ArrowUp size={18}/></button>
        </form>
      </section>
    </div>}
  </>;
}
