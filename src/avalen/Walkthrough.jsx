// A short first-open walkthrough, one for clients and one for coaches. Each step lights up
// the part of the screen it's about (a soft spotlight around it) with a card explaining it;
// steps about something that isn't on screen show the card on its own. Skip ends it at
// any point; it can be replayed from More. Whether it has been seen is remembered on this
// device, per account and role.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useApp } from './context.js';
import { connection } from './ecosystem/connection.js';
import { haptic } from './haptics.js';
import { lockPageScroll, unlockPageScroll } from './ui.jsx';
import { useMotionReduced } from './motion.jsx';
import { t } from './i18n.js';
import './walkthrough.css';

// Tab bar on a phone, sidebar on a larger screen.
const tab = (id) => [`.bottom-nav [data-nav="${id}"]`, `.desktop-sidebar [data-nav="${id}"]`];

export const CLIENT_STEPS = [
  { title: 'Welcome to Avalen', body: 'Your coach, your plan and your progress in one place. Here’s a 30-second look around.' },
  { target: ['.home-today-session'], title: 'Today’s workout', body: 'Your session for today lives here. Tap Start Workout and log each set as you go; your coach sees it when you finish.' },
  { target: tab('plan'), title: 'Your training week', body: 'Train has every session in your plan, your habits and form checks. Record a set on video there and your coach can review your technique.' },
  { target: tab('nutrition'), title: 'Food and targets', body: 'Log meals by search, barcode or photo, and see how close you are to your coach’s targets.' },
  { target: ['.home-essentials > button:first-child', '.checkin-due-card'], title: 'Check-ins', body: 'When your coach’s check-in is due, it shows here. About a minute: your weight, how the week felt and optional photos.' },
  { target: tab('chat'), title: 'Message your coach', body: 'Chat with your coach any time: text, voice notes, photos and videos. Your check-ins and intake appear here too.' },
  { target: ['.header-more'], title: 'Settings and more', body: 'Your profile, appearance, privacy and this walkthrough, if you want to see it again.' },
];

export const COACH_STEPS = [
  { title: 'Welcome to Avalen', body: 'Everything for coaching your clients in one place. Here’s a 30-second look around.' },
  { target: ['.awaiting-plans', ...tab('clients')], title: 'New clients and plans', body: 'New clients and anyone still waiting for a plan are listed first. Tap one to build and send their training and nutrition.' },
  { target: tab('programs'), title: 'Programmes with videos', body: 'Build programmes and reusable templates. Each exercise can carry your own form video for clients to follow.' },
  { target: tab('clients'), title: 'Check-in schedules', body: 'Open a client, then Check-ins → Check-in settings to choose weekly, every two weeks or monthly, or ask for one today.' },
  { target: tab('inbox'), title: 'Client chats', body: 'Every client conversation in one list. Open one to reply, react or send a voice note; swipe from the edge to go back.' },
  { target: ['.coach-code-card', ...tab('more')], title: 'Invite clients', body: 'Share your coach code (on your welcome screen, and in More). Clients join with it and appear straight away. You can replay this walkthrough from More.' },
];

const seenKey = (role, data) => `avalen.walkthrough.${role}.${connection()?.user?.id || data.coach?.id || 'device'}`;
export const walkthroughSeen = (role, data) => { try { return localStorage.getItem(seenKey(role, data)) === '1'; } catch { return true; } };
const markSeen = (role, data) => { try { localStorage.setItem(seenKey(role, data), '1'); } catch {} };
export const REPLAY_EVENT = 'avalen:walkthrough';
export const replayWalkthrough = () => dispatchEvent(new Event(REPLAY_EVENT));

function findTarget(selectors) {
  for (const selector of selectors || []) {
    for (const el of document.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el;
    }
  }
  return null;
}

export function Walkthrough({ role, onDone }) {
  const { data } = useApp();
  const steps = role === 'coach' ? COACH_STEPS : CLIENT_STEPS;
  const [index, setIndex] = useState(0), [hole, setHole] = useState(null);
  const card = useRef(null), next = useRef(null), reduced = useMotionReduced();
  const step = steps[index], last = index === steps.length - 1;

  useEffect(() => { lockPageScroll(); return () => unlockPageScroll(); }, []);
  // Light up the step's target: bring it into view, then measure it (again on resize).
  useLayoutEffect(() => {
    let frame;
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) { setHole(null); return; }
      const box = el.getBoundingClientRect(), pad = 8;
      setHole({ top: Math.max(4, box.top - pad), left: Math.max(4, box.left - pad), width: Math.min(innerWidth - 8, box.width + pad * 2), height: box.height + pad * 2, radius: Math.min(22, (box.height + pad * 2) / 2) });
    };
    const el = findTarget(step.target);
    if (el && getComputedStyle(el).position !== 'fixed' && !el.closest('.bottom-nav, .desktop-sidebar, .app-header')) {
      const box = el.getBoundingClientRect();
      // Bring it near the top, leaving the rest of the screen for the card.
      if (box.top < 80 || box.bottom > innerHeight - 300) {
        const html = document.documentElement, overflow = document.body.style.overflow;
        document.body.style.overflow = ''; html.style.scrollBehavior = 'auto';
        scrollBy(0, box.top - 96);
        document.body.style.overflow = overflow; html.style.scrollBehavior = '';
      }
    }
    measure();
    frame = requestAnimationFrame(measure);
    addEventListener('resize', measure);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', measure); };
  }, [index]);
  // Focus the step's heading (screen readers read the step; no focus ring on a button).
  useEffect(() => { card.current?.querySelector('h2')?.focus({ preventScroll: true }); }, [index]);
  // Place the card below the spotlight, else above it, else along the bottom of the screen.
  const [place, setPlace] = useState(null);
  useLayoutEffect(() => {
    const height = card.current?.offsetHeight || 300;
    if (!hole) { setPlace(null); return; }
    if (hole.top + hole.height + 14 + height <= innerHeight - 16) setPlace({ top: hole.top + hole.height + 14 });
    else if (hole.top - 14 - height >= 16) setPlace({ top: hole.top - 14 - height });
    else setPlace({ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' });
  }, [hole, index]);

  function finish() { markSeen(role, data); onDone(); }
  function go(to) { haptic('select'); setIndex(Math.max(0, Math.min(steps.length - 1, to))); }
  const cardStyle = hole ? place || { visibility: 'hidden' } : null;

  return <div className="walkthrough" role="dialog" aria-modal="true" aria-labelledby="walkthrough-title" aria-describedby="walkthrough-body"
    onKeyDown={(e) => { if (e.key === 'Escape') finish(); if (e.key === 'ArrowRight' && !last) go(index + (document.dir === 'rtl' ? -1 : 1)); if (e.key === 'ArrowLeft' && index > 0) go(index - (document.dir === 'rtl' ? -1 : 1)); }}>
    {hole
      ? <div className="walkthrough-hole" aria-hidden="true" style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height, borderRadius: hole.radius }} />
      : <div className="walkthrough-dim" aria-hidden="true" />}
    <section ref={card} key={index} className={`walkthrough-card ${hole ? 'is-anchored' : 'is-centred'} ${reduced ? 'is-still' : ''}`} style={cardStyle || undefined}>
      <div className="walkthrough-top">
        <span className="eyebrow">{t('STEP {step} OF {total}', { step: index + 1, total: steps.length })}</span>
        <button type="button" className="text-link walkthrough-skip" onClick={finish}>{last ? t('Close') : t('Skip')}{!last && <X size={14} aria-hidden="true" />}</button>
      </div>
      <h2 id="walkthrough-title" tabIndex={-1}>{t(step.title)}</h2>
      <p id="walkthrough-body">{t(step.body)}</p>
      <div className="walkthrough-dots" aria-hidden="true">{steps.map((_, i) => <i key={i} className={i === index ? 'is-on' : ''} />)}</div>
      <div className="walkthrough-actions">
        {index > 0 ? <button type="button" className="icon-btn walkthrough-back" aria-label={t('Back')} onClick={() => go(index - 1)}><ArrowLeft size={18} className="walkthrough-arrow" /></button> : <span />}
        <button ref={next} type="button" className="primary walkthrough-next" onClick={() => (last ? finish() : go(index + 1))}>{last ? t('Get started') : t('Next')}{!last && <ArrowRight size={16} className="walkthrough-arrow" />}</button>
      </div>
    </section>
  </div>;
}

// Starts the walkthrough the first time someone opens their own account (a new coach or
// client), once nothing else is on screen; and again whenever it's replayed from More.
// The demo doesn't start it on its own, so exploring isn't interrupted.
export function useWalkthrough({ role, data, ready, navigate }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const replay = () => { navigate(role === 'coach' ? 'dashboard' : 'today'); setTimeout(() => setOpen(true), 350); };
    addEventListener(REPLAY_EVENT, replay);
    return () => removeEventListener(REPLAY_EVENT, replay);
  }, [role]);
  useEffect(() => {
    // Automated browsers (the test suite) don't get it on their own; real people do.
    if (!ready || open || data.demo || navigator.webdriver || walkthroughSeen(role, data)) return;
    const timer = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(timer);
  }, [ready, role, data.demo]);
  return [open, () => setOpen(false)];
}
