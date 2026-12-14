// New members on coach Home (UX overhaul Phase 3.2): everyone who joined recently or is still
// waiting for a plan, with a four-step onboarding checklist the coach can work through right
// here — review the intake, send a welcome, send the plan, schedule the first check-in.
import React, { useState } from 'react';
import { ArrowRight, Check, Circle } from 'lucide-react';
import { useApp } from '../context.js';
import { useWorkspaceSave } from '../workspace-save.js';
import { MotionList } from '../motion.jsx';
import { newMembers, joinedLabel } from '../coach-today.js';
import { awaitingPlan } from '../plan-week.js';
import { IntakeCard } from '../IntakeFlow.jsx';
import { CheckinSettings } from '../checkins.jsx';
import { successHaptic } from '../haptics.js';
import { uid } from '../id.js';
import { Avatar, Badge, Button, Modal, SectionHead } from '../ui.jsx';
import { t } from '../i18n.js';

// A small ring: how many of the four onboarding steps are done.
export function StepRing({ done, total }) {
  const r = 16, c = 2 * Math.PI * r;
  return <span className="step-ring" role="img" aria-label={t('{done} of {total} onboarding steps done', { done, total })}>
    <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r={r} className="step-ring-track"/><circle cx="20" cy="20" r={r} className="step-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - done / total)}/></svg>
    <b>{done}/{total}</b>
  </span>;
}

// Sends one coach message to one client; success only after the save is acknowledged.
export function useSendMessage() {
  const { save, saving, error } = useWorkspaceSave();
  const send = (clientId, text) => save((d) => { d.messages.push({ id: uid(), clientId, from: 'coach', text: text.trim(), context: '', at: new Date().toISOString(), read: false }); });
  return { send, saving, error };
}

export function WelcomeSheet({ client, onClose }) {
  const { data, notify } = useApp();
  const first = client.name.split(' ')[0];
  const [text, setText] = useState(t('Welcome to the team, {name}! I’m glad you’re here. I’ll send your plan shortly — tell me anything I should know before your first session.', { name: first }));
  const { send, saving, error } = useSendMessage();
  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || saving) return;
    if (await send(client.id, text)) { successHaptic(); notify(t('Welcome sent to {name}', { name: first })); onClose(); }
  }
  return <Modal title={t('Welcome {name}', { name: first })} onClose={onClose} canClose={!saving}>
    <form onSubmit={submit} className="welcome-sheet">
      <label className="field"><span>{t('Message')}</span><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000}/></label>
      {data.savedReplies?.length > 0 && <div className="saved-reply-chips" aria-label={t('Saved replies')}>{data.savedReplies.slice(0, 4).map((reply) => <button type="button" key={reply} onClick={() => setText(reply)}>{reply}</button>)}</div>}
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" disabled={saving || !text.trim()}>{saving ? t('Sending…') : t('Send welcome')}</Button>
    </form>
  </Modal>;
}

function IntakeSheet({ client, onClose }) {
  return <Modal title={t('{name}’s intake', { name: client.name.split(' ')[0] })} onClose={onClose}>
    <IntakeCard client={client}/>
    {client.intake?.reviewedAt && <Button secondary onClick={onClose}>{t('Done')}</Button>}
  </Modal>;
}

function MemberCard({ member, onAct }) {
  const { client, joinedDays, steps, done, next } = member;
  const plan = awaitingPlan(client);
  return <article className="member-card" aria-label={client.name}>
    <header>
      <Avatar name={client.name} photo={client.photo}/>
      <span><b>{t(client.name)}</b><small>{joinedLabel(joinedDays)}{client.goal ? ` · ${t(client.goal)}` : ''}</small></span>
      <StepRing done={done} total={steps.length}/>
    </header>
    {plan && <Badge tone="accent" className={`plan-badge ${plan.isNew ? 'is-new is-solid' : ''}`}>{t(plan.label)}</Badge>}
    <ol className="member-steps">{steps.map((step) => <li key={step.key} className={step.done ? 'is-done' : ''}>
      <button type="button" onClick={() => onAct(step.key, client)} aria-label={`${step.label}${step.done ? ` · ${t('Done')}` : ''}`}>
        {step.done ? <Check size={16} aria-hidden="true"/> : <Circle size={16} aria-hidden="true"/>}
        <span>{step.label}{step.detail && !step.done && <small>{step.detail}</small>}</span>
      </button>
    </li>)}</ol>
    <div className="member-actions">
      {next && <Button small onClick={() => onAct(next.key, client)}>{t('Next: {step}', { step: next.label })}<ArrowRight size={15}/></Button>}
      <button type="button" className="text-link muted" onClick={() => onAct('onboarded', client)}>{t('Mark as onboarded')}</button>
    </div>
  </article>;
}

export function NewMembers() {
  const { data, selectClient, notify } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [sheet, setSheet] = useState(null);
  const members = newMembers(data);
  if (!members.length) return null;
  async function act(key, client) {
    if (key === 'intake') return client.intake ? setSheet({ key, client }) : selectClient(client.id, 'Overview');
    if (key === 'welcome' || key === 'checkin') return setSheet({ key, client });
    if (key === 'plan') { const plan = awaitingPlan(client); return selectClient(client.id, plan && !plan.training ? 'Nutrition' : 'Plan'); }
    if (key === 'onboarded' && !saving && await save((d) => { const row = d.clients.find((c) => c.id === client.id); if (row) row.onboardedAt = new Date().toISOString(); })) {
      successHaptic(); notify(t('{name} is onboarded', { name: client.name.split(' ')[0] }));
    }
  }
  const live = sheet && data.clients.find((c) => c.id === sheet.client.id);
  return <section className="new-members" aria-label={t('New members')}>
    <SectionHead title={t('New members')} action={<span className="muted">{members.length === 1 ? t('1 client') : t('{count} clients', { count: members.length })}</span>}/>
    <MotionList className="member-list">{members.slice(0, 4).map((member) => <MemberCard key={member.client.id} member={member} onAct={act}/>)}</MotionList>
    {error && <p className="error" role="alert">{error}</p>}
    {sheet?.key === 'welcome' && live && <WelcomeSheet client={live} onClose={() => setSheet(null)}/>}
    {sheet?.key === 'intake' && live && <IntakeSheet client={live} onClose={() => setSheet(null)}/>}
    {sheet?.key === 'checkin' && live && <CheckinSettings client={live} onClose={() => setSheet(null)}/>}
  </section>;
}
