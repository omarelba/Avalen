// The coach's home screen (UX overhaul Phase 3.1): one calm page that answers "what do I
// need to do right now?" — a one-line summary, new members first, one to-do list in order of
// urgency with review mode, and three quick actions. Customize shows or hides the sections.
import React, { useState } from 'react';
import { Photo } from '../photo.jsx';
import { ChevronRight, ArrowRight, Check, MessageCircle, Play, Plus, Share2, Wallet } from 'lucide-react';
import { MotionList, MotionDetails } from '../motion.jsx';
import { reviewQueue, reviewAction, matchesReview, dismissFlag } from '../coach-review.js';
import { Intelligence } from '../ecosystem/intelligence.jsx';
import { useApp } from '../context.js';
import { metrics } from '../store.js';
import { summaryParts, todayTasks } from '../coach-today.js';
import { NewMembers } from './NewMembers.jsx';
import { ReviewMode } from './ReviewMode.jsx';
import { ClientRecoveryWidget, useWearableSummary } from '../wearables.jsx';
import { COACH_WIDGETS, availableWidgets, resolveLayout } from '../home-layout.js';
import { wearablesEnabled } from '../features.js';
import { CustomiseHome, EditHomeButton } from '../HomeEditor.jsx';
import { Avatar, Button, Empty, Heading, SectionHead, Tabs, mountain } from '../ui.jsx';
import { asWritten, t } from '../i18n.js';

// `quiet`: the to-do list above already has the one Start review button, so the queue's own
// actions stay secondary instead of competing with it.
function ReviewQueue({category = 'All', quiet = false}) {
  const {data, update, selectClient, ask} = useApp();
  const wearables = useWearableSummary();
  const rows = reviewQueue(data, wearables).map(row => ({...row, flags: row.flags.filter(flag => matchesReview(flag, category))})).filter(row => row.flags.length);
  const review = (client, flag) => flag.tab === 'Messages' ? ask('', '', client.id) : selectClient(client.id, flag.tab);
  return <MotionList className="review-queue">{rows.length ? rows.map(({client, flags},index) => <article className={`review-queue-item ${index===0?'review-queue-next':''}`} key={client.id}>
    {index===0 && <span className="review-next-label">{t('UP NEXT')} <span>{rows.length === 1 ? t('1 client in this view') : t('{count} clients in this view', { count: rows.length })}</span></span>}
    <div className="review-queue-person"><Avatar name={client.name} photo={client.photo}/><span><b>{t(client.name)}</b><small>{t(client.program.name)}</small></span><button className="icon-btn" aria-label={t('Open {name}', { name: client.name })} onClick={() => selectClient(client.id)}><ChevronRight size={18}/></button></div>
    <h3>{t(flags[0].title)}</h3><p>{t(flags[0].detail)}</p>
    <div className="button-row"><Button small secondary={quiet} onClick={() => review(client, flags[0])}>{reviewAction(flags[0])}<ArrowRight size={15}/></Button>{flags[0].key !== 'message' && <Button small secondary className="review-message" aria-label={t('Message {name}', { name: t(client.name) })} onClick={() => ask('', '', client.id)}><MessageCircle size={15}/><span className="review-message-text">{t('Message')}</span></Button>}</div>
    <details><summary>{flags.length > 1 ? t('{count} more items & options', { count: flags.length - 1 }) : t('Review options')}</summary>{flags.slice(1).map(flag => <button className="simple-row" key={flag.key} onClick={() => review(client, flag)}><span>{t(flag.title)}</span><ChevronRight size={15}/></button>)}<button className="text-link muted" onClick={() => update(d => dismissFlag(d, client.id, flags[0].key, { days: 0, title: 'Review snoozed', detail: `${flags[0].title}. Snoozed until tomorrow.` }))}>{t('Snooze until tomorrow')}</button></details>
  </article>) : <Empty key="caught-up" art="caught-up" icon={Check} title={t('You’re all caught up')} detail={category === 'All' ? t('No active review items across your clients.') : t('No {value} waiting. Choose All to see other coaching tasks.', { value: t(category).toLowerCase() })}/>}</MotionList>;
}


// The to-do list: one row per item, most urgent first, each with the one button that goes to
// the exact place to act. Items disappear once they're resolved or done for today.
function TodayList({ onReview }) {
  const { data, selectClient, ask } = useApp();
  const wearables = useWearableSummary();
  const [all, setAll] = useState(false);
  const tasks = todayTasks(data, wearables);
  const open = ({ client, flag }) => flag.tab === 'Messages' ? ask('', '', client.id) : selectClient(client.id, flag.tab);
  return <section className="today-list" aria-label={t('To do today')}>
    <SectionHead title={t('To do today')} action={tasks.length > 0 && <span className="muted">{tasks.length === 1 ? t('1 item') : t('{count} items', { count: tasks.length })}</span>}/>
    {tasks.length ? <>
      <Button className="review-start" onClick={onReview}><Play size={16}/>{t('Start review')}<small>{t('{count} left', { count: tasks.length })}</small></Button>
      <MotionList className="today-rows">{(all ? tasks : tasks.slice(0, 6)).map((task) => <article key={task.id} className="today-row">
        <Avatar name={task.client.name} photo={task.client.photo}/>
        <span><b>{t(task.client.name)}</b><small className={task.flag.tone}>{t(task.flag.title)}</small></span>
        <Button small secondary onClick={() => open(task)}>{t(reviewAction(task.flag))}</Button>
      </article>)}</MotionList>
      {tasks.length > 6 && <button type="button" className="text-link" onClick={() => setAll(!all)}>{all ? t('Show less') : t('Show all {count}', { count: tasks.length })}</button>}
    </> : <div className="caught-up-card">
      <Photo src={mountain} alt=""/>
      <div><Check size={22} aria-hidden="true"/><h3>{t('You’re all caught up.')}</h3><p>{t('Nothing needs you right now. New check-ins and messages will appear here.')}</p></div>
    </div>}
  </section>;
}

function QuickActions() {
  const { navigate } = useApp();
  return <section className="quick-actions" aria-label={t('Quick actions')}>
    <button type="button" onClick={() => navigate('more')}><Share2 size={19}/><span>{t('Share coach code')}</span></button>
    <button type="button" onClick={() => navigate('programs', 'Create')}><Plus size={19}/><span>{t('Create program')}</span></button>
    <button type="button" onClick={() => navigate('business', 'Payments')}><Wallet size={19}/><span>{t('Request payments')}</span></button>
  </section>;
}

export function Dashboard() {
  const {data, selectClient} = useApp();
  const [category, setCategory] = useState('All');
  const wearables = useWearableSummary();
  const flagged = reviewQueue(data, wearables);
  const [editingHome, setEditingHome] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const { parts } = summaryParts(data, wearables);
  const layout = resolveLayout(data.coach.homeLayout, availableWidgets(COACH_WIDGETS, 'coach', wearablesEnabled()), 'coach').filter((w) => w.visible);
  const todayShown = layout.some((w) => w.id === 'today');
  const homeWidgets = {
    today: <TodayList onReview={() => setReviewing(true)}/>,
    quick: <QuickActions/>,
    queue: <>
    <section className="coach-task-workspace" aria-label={t('Your review queue')}>
      <SectionHead title={t('Your review queue')} action={<span className="muted">{flagged.length === 1 ? t('1 client') : t('{count} clients', { count: flagged.length })}</span>}/>
      <Tabs label={t('Review type')} items={['All', 'Check-ins', 'Messages', 'Technique'].map(name => [name, <React.Fragment key={name}>{t(name)}<small>{flagged.filter(row => row.flags.some(flag => matchesReview(flag, name))).length}</small></React.Fragment>])} value={category} onChange={setCategory}/>
      <ReviewQueue category={category} quiet={todayShown}/>
    </section>
    </>,
    recovery: <ClientRecoveryWidget summary={wearables}/>,
    insights: <MotionDetails className="coach-secondary-section"><summary>{t('Coaching insights')} <ChevronRight size={17}/></summary><Intelligence compact/></MotionDetails>,
    progress: <MotionDetails className="coach-secondary-section"><summary>{t('Client progress')} <ChevronRight size={17}/></summary>{data.clients.filter(client => !client.paused).slice(0, 3).map(client => <button className="simple-row" key={client.id} onClick={() => selectClient(client.id, 'Progress')}><Avatar name={client.name} photo={client.photo}/><span><b>{t(client.name)}</b><small>{t('{length} sessions completed in 28 days', { length: metrics(data, client.id).sessions.length })}</small></span><ArrowRight size={15}/></button>)}</MotionDetails>,
  };
  const first = data.coach.name.split(' ')[0];
  return <>
    <div className="home-top-actions"><EditHomeButton onClick={() => setEditingHome(true)}/></div>
    <Heading className="coach-home-heading" title={(new Date().getHours() < 12 ? t('Good morning, {name}.', { name: asWritten(first) }) : t('Good afternoon, {name}.', { name: asWritten(first) }))} subtitle={parts.length ? parts.join(' · ') : t('You’re all caught up.')}/>
    <NewMembers/>
    {layout.map((w) => <React.Fragment key={w.id}>{homeWidgets[w.id]}</React.Fragment>)}
    {editingHome && <CustomiseHome widgets={availableWidgets(COACH_WIDGETS, 'coach', wearablesEnabled())} saved={data.coach.homeLayout} role="coach" onClose={() => setEditingHome(false)} write={(d, layout) => { if (layout) d.coach.homeLayout = layout; else delete d.coach.homeLayout; }}/>}
    {reviewing && <ReviewMode onClose={() => setReviewing(false)}/>}
  </>;
}
