// Milestones: a summary card (Home and Progress), the Milestones locker (Progress →
// Milestones) and the 100-workout celebration. Everything is worked out from the
// client's records (milestones.js); only "this celebration was shown on this device" is
// remembered, locally.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, Lock, Share2, X } from 'lucide-react';
import { useApp } from './context.js';
import { clientMilestones, MEGA_MILESTONE } from './milestones.js';
import { Confetti } from './Confetti.jsx';
import { download } from './store.js';
import { Button } from './ui.jsx';
import { useMotionReduced } from './motion.jsx';
import { haptic } from './haptics.js';
import { milestoneTestButton } from './features.js';
import { formatDate, language, t } from './i18n.js';
import './milestones.css';

const longDate = (d) => (d === 'now' ? t('right now') : formatDate(new Date(`${d}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }));

// A trophy that draws itself in, then fills with gold.
export function Trophy({ size = 72, earned = true, animate = true }) {
  return <svg className={`trophy ${earned ? 'is-earned' : ''} ${animate ? 'is-animated' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path className="trophy-cup" pathLength="1" d="M20 10h24v12c0 7-5.4 13-12 13s-12-6-12-13V10z" />
    <path className="trophy-handles" pathLength="1" d="M20 14h-6c0 7 3 11 7 12M44 14h6c0 7-3 11-7 12" />
    <path className="trophy-stem" pathLength="1" d="M32 35v9M24 52h16l-2-8H26l-2 8z" />
  </svg>;
}

export function MilestonesCard({ client, onOpen }) {
  const { data } = useApp();
  const m = clientMilestones(data, client.id);
  return <button type="button" className="milestones-card" onClick={onOpen} aria-label={t('Milestones: {earned} of {total} earned. Open the locker', { earned: m.earned, total: m.total })}>
    <span className="milestones-card-trophy"><Trophy size={44} earned={m.earned > 0} animate={false} /></span>
    <span className="milestones-card-body">
      <span className="eyebrow">{t('MILESTONES')}</span>
      <b>{t('{earned} of {total} earned', { earned: m.earned, total: m.total })}</b>
      {m.next ? <>
        <small>{t('Next: {label}', { label: t(m.next.label, { count: m.next.count }) })}</small>
        <span className="milestone-bar" aria-hidden="true"><i style={{ transform: `scaleX(${m.next.progress})` }} /></span>
      </> : <small>{t('Every milestone earned.')}</small>}
    </span>
    <ArrowRight size={18} aria-hidden="true" className="milestones-card-arrow" />
  </button>;
}

export function MilestonesLocker({ client }) {
  const { data } = useApp();
  const m = clientMilestones(data, client.id);
  const [celebrate, setCelebrate] = useState(false);
  return <section className="milestones-locker" aria-label={t('Milestones locker')}>
    <header className="milestones-head">
      <Trophy size={56} earned={m.earned > 0} />
      <div><span className="eyebrow">{t('MILESTONES')}</span><h2>{t('{earned} of {total} earned', { earned: m.earned, total: m.total })}</h2>
        <p className="muted">{m.latest ? t('Latest: {label}, {date}', { label: t(m.latest.label, { count: m.latest.count }), date: longDate(m.latest.earned) }) : t('Your first workout unlocks the first one.')}</p></div>
    </header>
    {m.groups.map((group) => <div className="milestone-group" key={group.id}>
      <h3 className="section-label">{t(group.title)}</h3>
      <ul className="milestone-grid">
        {group.items.map((item) => <li key={item.id} className={`milestone-tile ${item.earned ? 'is-earned' : 'is-locked'} ${item.mega ? 'is-mega' : ''}`}>
          <span className="milestone-icon" aria-hidden="true">{item.earned ? <Trophy size={item.mega ? 40 : 28} animate={item.mega} /> : <Lock size={18} />}</span>
          <b>{t(item.label, { count: item.count })}</b>
          {item.earned
            ? <small>{item.earned === 'now' ? t('Right now') : t('Earned {date}', { date: longDate(item.earned) })}</small>
            : <>
              <span className="milestone-bar" role="progressbar" aria-label={t('{label} progress', { label: t(item.label, { count: item.count }) })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(item.progress * 100)}><i style={{ transform: `scaleX(${item.progress})` }} /></span>
              <small>{t('{percent}% there', { percent: Math.round(item.progress * 100) })}</small>
            </>}
        </li>)}
      </ul>
    </div>)}
    {milestoneTestButton() && <button type="button" className="text-link milestone-test" onClick={() => setCelebrate(true)}>{t('Test 100-workout milestone')}</button>}
    {celebrate && <MegaCelebration client={client} onClose={() => setCelebrate(false)} />}
  </section>;
}

// A shareable card for the 100th workout, drawn on a canvas (1080 × 1350).
async function milestoneCard(client, brand) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d'), rtl = language() === 'ar';
  const bg = ctx.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, '#0b120e'); bg.addColorStop(1, '#000000');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = '#c9b898'; ctx.lineWidth = 14; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.save(); ctx.translate(540 - 192, 250); ctx.scale(6, 6);
  ctx.stroke(new Path2D('M20 10h24v12c0 7-5.4 13-12 13s-12-6-12-13V10z'));
  ctx.stroke(new Path2D('M20 14h-6c0 7 3 11 7 12M44 14h6c0 7-3 11-7 12'));
  ctx.stroke(new Path2D('M32 35v9M24 52h16l-2-8H26l-2 8z'));
  ctx.restore();
  ctx.textAlign = 'center'; ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.fillStyle = '#c9b898'; ctx.font = '600 34px ui-monospace, Menlo, monospace';
  ctx.fillText(t('MEGA MILESTONE'), 540, 760);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 150px Manrope, Arial, sans-serif';
  ctx.fillText('100', 540, 920);
  ctx.font = '700 64px Manrope, Arial, sans-serif';
  ctx.fillText(t('workouts logged'), 540, 1010);
  ctx.fillStyle = '#a7a79f'; ctx.font = '400 40px Manrope, Arial, sans-serif';
  ctx.fillText(t(client.name), 540, 1100);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 34px Manrope, Arial, sans-serif';
  ctx.fillText((brand || 'AVALEN').toUpperCase().split('').join(' '), 540, 1270);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

// The 100-workout moment: gold and emerald confetti (it never blocks touches), a trophy
// that draws itself in, a celebratory haptic sequence and a card to share.
export function MegaCelebration({ client, onClose }) {
  const { data } = useApp();
  const reduced = useMotionReduced();
  const close = useRef(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  useEffect(() => {
    close.current?.focus();
    haptic('record');
    const timers = reduced ? [] : [180, 360, 540].map((ms) => setTimeout(() => haptic('log'), ms));
    return () => timers.forEach(clearTimeout);
  }, []);
  async function share(asFile) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const blob = await milestoneCard(client, data.coach.brand);
      const file = new File([blob], 'avalen-100-workouts.png', { type: 'image/png' });
      if (asFile && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t('100 workouts') });
      else { download(blob, file.name); setMessage(t('Image saved.')); }
    } catch (e) { if (e?.name !== 'AbortError') setMessage(t('Could not create the image. Please try again.')); }
    finally { setBusy(false); }
  }
  return <div className="mega-celebration" role="dialog" aria-modal="true" aria-labelledby="mega-title">
    <Confetti burst={160} />
    <div className="mega-card">
      <button ref={close} type="button" className="icon-btn mega-close" aria-label={t('Close')} onClick={onClose}><X size={20} /></button>
      <Trophy size={112} />
      <span className="eyebrow">{t('MEGA MILESTONE')}</span>
      <h2 id="mega-title">{t('100 workouts.')}</h2>
      <p>{t('A hundred times you showed up. That is what changes things.')}</p>
      <div className="mega-actions">
        <Button disabled={busy} onClick={() => share(true)}><Share2 size={16} />{t('Share milestone')}</Button>
        <Button secondary disabled={busy} onClick={() => share(false)}><Download size={16} />{t('Save image')}</Button>
      </div>
      {message && <p className="muted" role="status">{message}</p>}
    </div>
  </div>;
}

// Shows the celebration once per device when the client's workout count crosses 100.
const SEEN = (id) => `avalen.milestone.${MEGA_MILESTONE}.${id}`;
export function useMegaMilestone(data, client, enabled) {
  const [show, setShow] = useState(false);
  const count = client ? data.sessions.filter((s) => s.clientId === client.id).length : 0;
  useEffect(() => {
    if (!enabled || !client || count < 100) return;
    let seen = true;
    try { seen = localStorage.getItem(SEEN(client.id)) === '1'; } catch {}
    if (seen) return;
    try { localStorage.setItem(SEEN(client.id), '1'); } catch {}
    setShow(true);
  }, [enabled, client?.id, count]);
  return [show, () => setShow(false)];
}
