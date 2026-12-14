// Review mode (UX overhaul Phase 3.0): work through the to-do list one item at a time,
// act on it right here (reply, mark a check-in reviewed, mark done), then move to the next
// until everything is caught up. The list is fixed when review mode opens, so items don't
// jump around while the coach works; anything already resolved elsewhere shows as done.
import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { useApp } from '../context.js';
import { useWorkspaceSave } from '../workspace-save.js';
import { todayTasks } from '../coach-today.js';
import { reviewAction, dismissFlag } from '../coach-review.js';
import { metrics, shortDate } from '../store.js';
import { IntakeCard } from '../IntakeFlow.jsx';
import { useWearableSummary } from '../wearables.jsx';
import { celebrateHaptic, successHaptic } from '../haptics.js';
import { uid } from '../id.js';
import { Avatar, Button, Modal } from '../ui.jsx';
import { t } from '../i18n.js';

function ClientContext({ client }) {
  const { data } = useApp();
  const m = metrics(data, client.id);
  const lastCheckin = data.checkins.filter((row) => row.clientId === client.id).map((row) => row.date).sort().at(-1);
  return <dl className="review-context" aria-label={t('Recent numbers')}>
    <div><dt>{t('Training')}</dt><dd>{m.training == null ? '—' : `${m.training}%`}</dd></div>
    <div><dt>{t('Nutrition')}</dt><dd>{m.nutrition == null ? '—' : `${m.nutrition}%`}</dd></div>
    <div><dt>{t('Weight · kg')}</dt><dd>{m.lastWeight ?? '—'}</dd></div>
    <div><dt>{t('Last check-in')}</dt><dd>{lastCheckin ? shortDate(lastCheckin) : '—'}</dd></div>
  </dl>;
}

export function ReviewMode({ onClose }) {
  const { data, runAction, selectClient, ask } = useApp();
  const wearables = useWearableSummary();
  const { save, saving, error } = useWorkspaceSave();
  // Fixed when opened.
  const [queue] = useState(() => todayTasks(data, wearables).map((task) => task.id));
  const [index, setIndex] = useState(0);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false), [actionError, setActionError] = useState('');
  const [doneFlash, setDoneFlash] = useState(false);
  const live = useMemo(() => new Map(todayTasks(data, wearables).map((task) => [task.id, task])), [data, wearables]);
  const finished = index >= queue.length;
  const id = queue[index];
  const task = live.get(id);
  const left = queue.length - index;

  function next() { setReply(''); setActionError(''); setIndex((i) => i + 1); if (index + 1 >= queue.length) celebrateHaptic(); }
  async function completed(ok) {
    if (!ok) return;
    successHaptic(); setDoneFlash(true);
    setTimeout(() => { setDoneFlash(false); next(); }, 420);
  }
  async function guard(work) {
    if (busy || saving) return;
    setBusy(true); setActionError('');
    try { await completed(await work()); } catch (issue) { setActionError(issue.message || t('This change could not be saved. Please try again.')); } finally { setBusy(false); }
  }
  const pendingCheckin = task && data.checkins.filter((row) => row.clientId === task.client.id && !row.reviewed).sort((a, b) => a.date.localeCompare(b.date))[0];
  const unread = task ? data.messages.filter((row) => row.clientId === task.client.id && row.from === 'client' && !row.read) : [];
  const markRead = (d) => d.messages.filter((m) => m.clientId === task.client.id && m.from === 'client').forEach((m) => { m.read = true; });

  const open = () => { onClose(); task.flag.tab === 'Messages' ? ask('', '', task.client.id) : selectClient(task.client.id, task.flag.tab); };

  return <Modal title={finished ? t('Review') : t('Review · {count} left', { count: left })} onClose={onClose} canClose={!busy && !saving} wide className="review-mode">
    {!finished && <div className="review-progress" aria-hidden="true">{queue.map((q, i) => <i key={q} className={i < index ? 'is-done' : i === index ? 'is-current' : ''}/>)}</div>}
    {finished ? <div className="review-caught-up" role="status">
      <span className="review-check is-big" aria-hidden="true"><Check size={34}/></span>
      <h2>{t('You’re all caught up.')}</h2>
      <p className="muted">{queue.length ? t('{count} items reviewed. Nice work.', { count: queue.length }) : t('Nothing needs you right now.')}</p>
      <Button onClick={onClose}>{t('Back to Home')}</Button>
    </div> : <div className={`review-step ${doneFlash ? 'is-done' : ''}`} key={id}>
      {doneFlash && <span className="review-check" aria-hidden="true"><Check size={26}/></span>}
      {!task ? <>
        <p className="review-resolved">{t('Already done.')}</p>
        <Button onClick={next}>{t('Next')}<ArrowRight size={16}/></Button>
      </> : <>
        <header className="review-person"><Avatar name={task.client.name} photo={task.client.photo}/><span><b>{t(task.client.name)}</b><small>{t(task.client.program?.name || '')}</small></span></header>
        <h2 className={`review-title ${task.flag.tone || ''}`}>{t(task.flag.title)}</h2>
        {task.flag.detail && <p className="muted">{t(task.flag.detail)}</p>}
        <ClientContext client={task.client}/>
        {task.flag.key === 'review' && pendingCheckin && <form className="review-act" onSubmit={(e) => { e.preventDefault(); guard(async () => { await runAction('checkin.review', task.client.id, { id: pendingCheckin.id, response: reply, audio: null, followUp: false }); return true; }); }}>
          <p className="muted">{t('Check-in from {date}', { date: shortDate(pendingCheckin.date) })}</p>
          <label className="field"><span>{t('Your feedback (optional)')}</span><textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000}/></label>
          <Button type="submit" disabled={busy}>{busy ? t('Saving…') : t('Mark reviewed')}<Check size={16}/></Button>
        </form>}
        {task.flag.key === 'message' && <form className="review-act" onSubmit={(e) => { e.preventDefault(); if (!reply.trim()) return; guard(() => save((d) => { markRead(d); d.messages.push({ id: uid(), clientId: task.client.id, from: 'coach', text: reply.trim(), context: '', at: new Date().toISOString(), read: false }); })); }}>
          <ul className="review-messages">{unread.slice(-3).map((m) => <li key={m.id}>{m.text || t('Client sent an attachment')}</li>)}</ul>
          <label className="field"><span>{t('Reply to {name}', { name: task.client.name.split(' ')[0] })}</span><textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000}/></label>
          <div className="button-row"><Button type="submit" disabled={busy || saving || !reply.trim()}>{t('Send reply')}</Button><Button secondary disabled={busy || saving} onClick={() => guard(() => save(markRead))}>{t('Mark as read')}</Button></div>
        </form>}
        {task.flag.key === 'intake' && <IntakeCard client={task.client}/>}
        {!['review', 'message'].includes(task.flag.key) && <div className="button-row review-act">
          <Button secondary onClick={open}>{t(reviewAction(task.flag))}<ArrowRight size={16}/></Button>
          <Button disabled={busy || saving} onClick={() => guard(() => save((d) => dismissFlag(d, task.client.id, task.flag.key, { days: 1, title: 'Reviewed', detail: `${task.flag.title}. Done for today.` })))}>{t('Done for today')}<Check size={16}/></Button>
        </div>}
        {(actionError || error) && <p className="error" role="alert">{actionError || error}</p>}
        <div className="review-skip">
          {['review', 'message'].includes(task.flag.key) && <button type="button" className="text-link" onClick={open}>{t('Open full view')}</button>}
          <button type="button" className="text-link muted" disabled={busy} onClick={next}>{t('Skip')}<X size={14}/></button>
        </div>
      </>}
    </div>}
  </Modal>;
}
