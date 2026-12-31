import { ExerciseMedia, hasFilm } from './ExerciseMedia.jsx';
import { MotionNumber, WeeklyProgress, motionReduced } from './motion.jsx';
import { SessionPhoto } from './SessionPhoto.jsx';
import { PaymentDueNotice } from './payments.jsx';
import { checkinSchedule } from './checkin-model.js';
import React, { useEffect, useRef, useState } from 'react';
import { useHomeReorder } from './home-reorder.js';
import { useWorkspaceSave } from './workspace-save.js';
import { ArrowLeft, ArrowRight, CirclePlay, CalendarDays, Flame, Check, ChevronDown, ChevronRight, Clock3, Dumbbell, Footprints, MessageCircle, Play, Search, Share2, Star, Target } from 'lucide-react';
import { useApp } from './context.js';
import { dayKey, download, historyFor, offsetDay, scheduleDay, shortDate, sum } from './store.js';
import { hasProgram } from './plan-week.js';
import { bootWait, leaveBoot, nameBoot } from './BrandMark.jsx';
import { Avatar, Button, Empty, Field, IconButton, Modal } from './ui.jsx';
import { ResumeWorkout } from './resume.jsx';
import {CoachNutritionHome, NutritionGlance} from './nutrition-home.jsx';
import {RecoveryGlance, RecoveryMap} from './RecoveryMap.jsx';
import { WeekRhythm } from './WeekRhythm.jsx';
import {ClientWearableHome} from './wearables.jsx';
import {CLIENT_WIDGETS, availableWidgets, resolveLayout} from './home-layout.js';
import {wearablesEnabled} from './features.js';
import { asWritten, formatDate, matchesSearch, t} from './i18n.js';
import {groupLabel} from './exercise-catalogue.js';
import {CustomiseHome, EditHomeButton} from './HomeEditor.jsx';
import {MilestonesCard} from './Milestones.jsx';
import {CheckinDueCard} from './checkin-due.jsx';
import {ExerciseThumbnail, FoodLogger} from './client.jsx';
import {PhotoMealLogger} from './meal-photo.jsx';
import {CoachingUpdates} from './ecosystem/updates.jsx';
let connectedHero = null;

export function sessionCategory(day) {
  const name = `${day?.category || ''} ${day?.name || ''}`.toLowerCase();
  if (/movement|pilates|yoga|mobility/.test(name)) return 'Movement';
  if (/conditioning|cardio|running/.test(name)) return 'Conditioning';
  return 'Strength';
}
export function Splash({ onLift, onDone, preview = false }) {
  const [lifting, setLifting] = useState(false);
  function lift() {
    leaveBoot();
    if (motionReduced()) { onDone(); return; }
    setLifting(true);
    onLift();
    setTimeout(onDone, 400);
  }
  useEffect(() => {
    if (preview) return;
    document.fonts?.load('750 30px Manrope').catch(() => {});
    const timers = [setTimeout(() => {
      timers.push(nameBoot() ? setTimeout(lift, motionReduced() ? 700 : 1500) : setTimeout(lift, 0));
    }, bootWait())];
    return () => timers.forEach(clearTimeout);
  }, [preview]);
  return <button className={`brand-splash ${lifting ? 'is-lifting' : ''}`} onClick={lifting ? undefined : lift} aria-label={t('Enter Avalen')}/>;
}

function Goal({ title, value, target, unit, onClick }) {
  const n = Math.min(7, Math.max(1, target));
  return <button className="editorial-goal" onClick={onClick}>
    <span>{title}<ChevronRight size={14}/></span>
    <div className="editorial-goal-track" aria-hidden="true">{Array.from({length:n}, (_, i) => <i key={i} className={target > 0 && i < Math.floor(value / target * n) ? 'filled' : ''}/>)}</div>
    <small>{value.toLocaleString()}{target > 0 ? ` / ${target.toLocaleString()}` : ''} {unit}</small>
  </button>;
}

export function SessionCard({ day, date, index = 0, onSelect, saved = false }) {
  return <button className="editorial-session" aria-label={t('View {name}', {name: day.name})} onClick={event => { document.querySelectorAll('[data-session-hero]').forEach(el => { el.style.viewTransitionName = 'none'; }); const image = event.currentTarget.querySelector('img'); if (image) { image.style.viewTransitionName = 'session-hero'; image.dataset.sessionSource = day.id; connectedHero = `${day.id}:${date}`; } onSelect(); }}>
    <span className="session-vertical">{date === dayKey() ? t('TODAY’S SESSION') : t('YOUR PROGRAM')}</span>
    <span className="editorial-session-photo"><SessionPhoto data-session-hero="" style={{viewTransitionName: connectedHero === `${day.id}:${date}` ? 'session-hero' : undefined}} day={day} date={date} alt="" eager={!index}/>{saved && <Star className="session-saved" size={17} fill="currentColor"/>}</span>
    <span className="editorial-session-title">{t(day.name)}</span>
    <span className="editorial-session-meta"><span>{t(sessionCategory(day))}</span><i/> {day.exercises.length} {t('exercises')}</span>
    <span className="editorial-session-duration">{day.minutes} {t('mins')}{date && date !== dayKey() && <> · {shortDate(date)}</>}</span>
  </button>;
}

const CARD_STYLE = 'avalen.ui.homeCard.v1';
function readCardStyle() {
  try { return localStorage.getItem(CARD_STYLE) === 'compact' ? 'compact' : 'editorial'; }
  catch { return 'editorial'; }
}

// Default ordering only. Saved layouts still go through the shared layout resolver.
function homeChoices(saved) {
  const list = availableWidgets(CLIENT_WIDGETS, 'client', wearablesEnabled());
  if (saved) return list;
  const order = ['session','recovery','essentials','nutrition','wearables','updates','training','milestones','coach'];
  return [...list].sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export function EditorialHome() {
  const [cardStyle, setCardStyle] = useState(readCardStyle);
  function chooseStyle(next) {
    setCardStyle(next);
    try { localStorage.setItem(CARD_STYLE, next); } catch { /* Keep this session usable. */ }
  }
  const { data, client, navigate, viewSession, openWorkout, startingWorkout, openShare, ask, intakeDue, openIntake, openTrainingDate, resumeWorkout } = useApp();
  const [mealEntry,setMealEntry]=useState(null), [plannedMeal, setPlannedMeal] = useState(null), [editingHome, setEditingHome] = useState(false), [recoverySheet, setRecoverySheet] = useState(false);
  // Press-and-hold reordering on Home: the new order shows while it saves; if the save
  // fails it goes back to the saved order and says so.
  const homeRef = useRef(null), [pendingLayout, setPendingLayout] = useState(null), [layoutError, setLayoutError] = useState('');
  const {save: saveLayout} = useWorkspaceSave();
  const choices = homeChoices(client.homeLayout);
  const layoutRows = resolveLayout(pendingLayout || client.homeLayout, choices);
  const visibleIds = layoutRows.filter((w) => w.visible).map((w) => w.id);
  useHomeReorder(homeRef, visibleIds, async (ids) => {
    const hidden = layoutRows.filter((w) => !w.visible).map((w) => w.id);
    const layout = {order: [...ids, ...hidden], hidden};
    setLayoutError(''); setPendingLayout(layout);
    const saved = await saveLayout((d) => { d.clients.find((x) => x.id === client.id).homeLayout = layout; });
    setPendingLayout(null);
    if (!saved) setLayoutError(t('Your new Home order couldn’t be saved. It’s back as it was; try again.'));
  });
  const today = dayKey(), day = scheduleDay(client, today);
  // A client whose coach hasn't built a programme yet sees that, not a recovery day.
  const planReady = hasProgram(client);
  const weekStart = offsetDay(-((new Date().getDay() + 6) % 7));
  const weekEnd = offsetDay(6, weekStart);
  const weekSessions = data.sessions.filter(s => s.clientId === client.id && s.date >= weekStart && s.date <= weekEnd);
  // Weeks in a row with at least one logged workout. This week counts once it has one, so
  // the streak doesn't look broken on a Monday morning.
  const streak = (() => {
    const mine = data.sessions.filter(s => s.clientId === client.id);
    let n = 0, start = mine.some(s => s.date >= weekStart && s.date <= weekEnd) ? weekStart : offsetDay(-7, weekStart);
    while (n < 104 && mine.some(s => s.date >= start && s.date <= offsetDay(6, start))) { n += 1; start = offsetDay(-7, start); }
    return n;
  })();
  const planned = client.schedule.filter(s => s.date >= weekStart && s.date <= weekEnd && client.program.days.some(d => d.id === s.dayId)).length;
  const values = data.habitLogs.find(h => h.clientId === client.id && h.date === today)?.values || {};
  const upcoming = client.schedule.filter(s => s.date > today).sort((a,b) => a.date.localeCompare(b.date));
  const seen = new Set();
  const sessions = upcoming.flatMap(s => {
    const d = scheduleDay(client, s.date);
    if (!d || seen.has(d.id)) return [];
    seen.add(d.id); return [{ day:d, date:s.date }];
  }).slice(0, 3);
  const checkinDue = checkinSchedule(client,data.checkins);
  const habitsDone = client.habits.filter(habit => Number(habit.target) > 0 && Number(values[habit.id] || 0) >= Number(habit.target)).length;
  const completedToday = data.sessions.find(s => s.clientId === client.id && s.date === today);
  // Today's session already started: the same hero turns into Resume (no collapse into a bar).
  const draft = data.drafts[client.id];
  const heroDraft = draft && day && !completedToday && draft.dayId === day.id && draft.date === today ? draft : null;
  const hasResult = Boolean(completedToday);
  const resultSets = completedToday?.sets?.filter(s => !s.skipped).length || 0;
  const heroSets = heroDraft ? heroDraft.sets.filter(s => !s.skipped).length : 0;
  const coachMessage = data.messages.filter(m => m.clientId === client.id && m.from === 'coach').at(-1);
  // Keep the due reminder adjacent to essentials, after the recovery glance.
  const reminderIndex = visibleIds[1] === 'recovery' ? 1 : 0;
  const homeWidgets = {
    session: <>
    {!data.drafts[client.id] && !planReady && !completedToday && <section className="home-today-session is-recovery" aria-label={t('Today’s plan')}>
      <SessionPhoto eager/>
      <div className="home-today-content"><span className="eyebrow">{t('YOUR TRAINING')}</span><h2>{t('Your coach is preparing your plan.')}</h2><p>{t('Your workouts appear here as soon as your coach sets them.')}</p></div>
    </section>}
    {(!draft || heroDraft) && (planReady || completedToday) && <section className={`home-today-session session-entry ${completedToday ? 'is-complete' : heroDraft ? 'is-planned is-resuming' : day ? 'is-planned' : 'is-recovery'}`} aria-label={t('Today’s plan')}>
      <SessionPhoto data-session-hero="" style={{viewTransitionName: connectedHero === `${day?.id}:${today}` ? 'session-hero' : undefined}} day={day} date={today} alt="" eager/>
      <div className="home-today-content"><span className="eyebrow">{completedToday && <Check size={15} aria-hidden="true"/>}{completedToday ? t('TODAY · COMPLETE') : heroDraft ? t('SESSION IN PROGRESS') : day ? t('TODAY’S SESSION') : t('TODAY · RECOVERY')}</span><h2>{completedToday ? t(completedToday.title) : (day ? t(day.name) : t('Room to recover.'))}</h2><p>{heroDraft ? (!heroSets ? t('Ready to resume') : heroSets === 1 ? t('1 set logged · saved') : t('{finished} sets logged · saved', { finished: heroSets })) : completedToday ? t(resultSets === 1 ? '{minutes} min · 1 set logged' : '{minutes} min · {sets} sets logged', {minutes: Math.round(completedToday.duration / 60) || 1, sets:resultSets}) : day ? `${t('{count} min', {count: day.minutes})} · ${t('{count} exercises', {count: day.exercises.length})} · ${t(sessionCategory(day))}` : t('Your next session is coming. Keep your recovery habits in reach.')}</p>
      <div>{!day && hasResult ? <Button onClick={() => openShare({sessionId:completedToday.id, showSummary:true})}>{t('View workout result')}<ArrowRight size={18}/></Button> : day ? <>{heroDraft ? <Button disabled={startingWorkout} aria-busy={startingWorkout} onClick={resumeWorkout} aria-label={t('Resume workout: {title}', { title: t(heroDraft.title) })}>{startingWorkout ? t('Opening workout…') : t('Resume workout')}<ArrowRight size={18}/></Button> : <Button aria-busy={startingWorkout} disabled={startingWorkout} onClick={() => completedToday ? openShare({sessionId:completedToday.id, showSummary:true}) : openWorkout(day,today)}>{completedToday ? t('View workout result') : startingWorkout ? t('Opening workout…') : t('Start Workout')}<ArrowRight size={18}/></Button>}<button className="hero-detail" aria-label={t('View {name}', {name: day.name})} onClick={event => { document.querySelectorAll('[data-session-hero]').forEach(el => { el.style.viewTransitionName = 'none'; }); const image = event.currentTarget.closest('section').querySelector('img'); image.style.viewTransitionName = 'session-hero'; image.dataset.sessionSource = day.id; connectedHero = `${day.id}:${today}`; viewSession(day,today); }}>{t('Session details')}</button></> : <><Button onClick={() => navigate('plan','Habits')}>{t('Recovery habits')} <ArrowRight size={18}/></Button>{!completedToday && sessions[0] && <button className="hero-detail" onClick={() => openTrainingDate(sessions[0].date)}>{t('Train today instead')}</button>}</>}</div></div>
    </section>}
    </>,
    essentials: <section className="home-essentials" aria-label={t('Daily essentials')}><button className={checkinDue.due ? 'is-due' : ''} onClick={() => navigate('coach', 'Check-in')}><CalendarDays size={19}/><span><b>{t('Check-in')}</b><small>{checkinDue.overdue ? t('Overdue · send your update') : checkinDue.due ? <em className="due-pill">{t('Due today')}</em> : checkinDue.daysUntil <= 6 ? <em className="due-pill is-soon">{t('Due {weekday}', {weekday: formatDate(new Date(`${checkinDue.dueDate}T12:00:00`), {weekday: 'short'})})}</em> : t('Next {date}', {date: shortDate(checkinDue.dueDate)})}</small></span><ChevronRight size={16}/></button><button onClick={() => navigate('plan', 'Habits')}><Footprints size={19}/><span><b>{t('Daily habits')}</b><small>{client.habits.length ? t('{done} of {count} targets reached', {done: habitsDone, count: client.habits.length}) : t('No habits set yet')}</small></span><ChevronRight size={16}/></button></section>,
    wearables: <ClientWearableHome/>,
    recovery: <RecoveryGlance clientId={client.id} onOpen={() => setRecoverySheet(true)}/>,
    nutrition: <NutritionGlance onPhoto={()=>setMealEntry('photo')} onAdd={()=>setMealEntry('food')}/>,
    updates: <div className="home-coaching-updates"><CoachingUpdates/></div>,
    training: planReady && <>
    <div className="home-training-section"><div className="home-training-heading"><div><span className="eyebrow">{t('YOUR COACH’S PROGRAM')}</span><h2>{t('Up next.')}</h2></div><button aria-label={t('Open training plan')} onClick={()=>navigate('plan','Training')}><ArrowRight size={20}/></button></div>
    <div className="home-training-summary"><span>{t(client.program.name)}</span><span><MotionNumber value={weekSessions.length} identity="week-sessions"/> / {t('{count} sessions this week', {count: planned})}</span></div>
    <WeeklyProgress value={weekSessions.length} target={planned} identity={`weekly:${weekStart}`}/>
    <WeekRhythm start={weekStart}/>
    {sessions.length ? <><section className="editorial-session-grid essential-upcoming is-single" aria-label={t('Your training sessions')}>{sessions.slice(0,1).map((s, i) => <SessionCard key={s.day.id} {...s} index={i} saved={Boolean(client.savedSessions?.includes(s.day.id))} onSelect={() => viewSession(s.day, s.date)}/>)}</section><button type="button" className="text-link home-full-plan" onClick={() => navigate('plan','Training')}>{t('See full plan')} <ArrowRight size={16}/></button></> : <Empty icon={Dumbbell} title={t('Room for your next chapter.')} detail={t('Your coach will add your next training sessions here.')} action={<Button onClick={() => ask('My training plan')}>{t('Ask your coach')} <ArrowRight size={17}/></Button>}/>}
    </div>
    </>,
    milestones: <MilestonesCard client={client} onOpen={() => navigate('progress', 'Milestones')}/>,
    coach: <section className="editorial-coach-note"><span className="eyebrow">{t('IN YOUR CORNER')}</span><div><Avatar photo={data.coach.photo} name={data.coach.name}/><span><b>{t(data.coach.name)}</b><small>{t('Your coach')}</small></span><MessageCircle size={20}/></div><p>{coachMessage?.text || t('A plan built around you. Talk to your coach about your next session, your progress, or how you’re feeling.')}</p><button className="text-link" onClick={() => navigate('coach','Messages')}>{t('Open conversation')} <ArrowRight size={16}/></button></section>,
  };
  return <div className="editorial-home" data-card-style={cardStyle} ref={homeRef}>
    <div className="home-greeting"><div className="home-greeting-top"><p>{formatDate(new Date(), {weekday:'short',day:'numeric',month:'short'}).toUpperCase()}{streak >= 2 && <span className="streak-pill" aria-label={t('{count} weeks in a row with a workout', {count: streak})}><Flame size={14} aria-hidden="true"/><b>{streak}</b>{t('WEEK STREAK')}</span>}</p><EditHomeButton onClick={() => setEditingHome(true)}/></div><h1>{t('Make it count,')}<br/><span data-no-translate><bdi>{client.name.split(' ')[0]}</bdi>.</span></h1></div>
    <PaymentDueNotice/>
    {intakeDue && <button className="intake-prompt" onClick={openIntake}><span><b>{t('Tell {name} about you', {name: asWritten(data.coach.name.split(' ')[0])})}</b><small>{t('8 quick questions, about a minute')}</small></span><ArrowRight size={18}/></button>}
    {draft && !heroDraft && <div className="editorial-resume home-priority"><ResumeWorkout compact/></div>}
    {visibleIds[0] !== 'session' && <CheckinDueCard/>}
    {layoutError && <p className="error" role="alert">{layoutError}</p>}
    {visibleIds.map((id, index) => <React.Fragment key={id}>
      <div className="home-module" data-widget={id}>{homeWidgets[id]}</div>
      {index === reminderIndex && visibleIds[0] === 'session' && <CheckinDueCard/>}
    </React.Fragment>)}
    {editingHome && <CustomiseHome widgets={choices} presentation={cardStyle} onPresentation={chooseStyle} saved={client.homeLayout} role="client" onClose={() => setEditingHome(false)} write={(d, layout) => { const c = d.clients.find((x) => x.id === client.id); if (layout) c.homeLayout = layout; else delete c.homeLayout; }}/>}
    {mealEntry === 'photo' && <PhotoMealLogger onClose={()=>setMealEntry(null)}/>}
    {mealEntry === 'food' && <FoodLogger date={today} onClose={()=>setMealEntry(null)}/>}
    {recoverySheet && <Modal title={t('Live recovery')} className="recovery-sheet" onClose={() => setRecoverySheet(false)}><RecoveryMap clientId={client.id} day={completedToday ? null : day}/><button type="button" className="text-link recovery-sheet-more" onClick={() => { setRecoverySheet(false); navigate('progress','Recovery'); }}>{t('Open in Progress')} <ArrowRight size={16}/></button></Modal>}
    {plannedMeal && <PhotoMealLogger initialMeal={plannedMeal} requirePhoto={false} onClose={() => setPlannedMeal(null)}/>}
  </div>;
}

export function SessionSearch({ onClose }) {
  const { client, viewSession } = useApp();
  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const results = client.program.days.filter(d => (!savedOnly || client.savedSessions?.includes(d.id)) && matchesSearch(query, [d.name, ...d.exercises.flatMap(e => [e.name, e.group])]));
  return <Modal title={t('Find your next session')} onClose={onClose}>
    <Field label={t('Search sessions')}><input type="search" autoFocus placeholder={t('Workout, exercise or muscle group')} value={query} onChange={e => setQuery(e.target.value)}/></Field>
    <button className={`search-saved ${savedOnly ? 'selected' : ''}`} aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}><Star size={16}/>{t('Saved sessions')}</button>
    <div className="session-search-results">{results.map(d => {
      const next = client.schedule.filter(s => s.dayId === d.id && s.date >= dayKey()).sort((a,b) => a.date.localeCompare(b.date))[0];
      return <button key={d.id} onClick={() => { onClose(); viewSession(d, next?.date); }}><SessionPhoto day={d} date={next?.date}/><span><b>{t(d.name)}</b><small>{t('{minutes} mins · {length} exercises', { minutes: d.minutes, length: d.exercises.length })}</small></span><ChevronRight size={18}/></button>;
    })}</div>
    {!results.length && <Empty art="no-sessions" icon={Search} title={savedOnly ? t('No saved sessions yet.') : t('No sessions found.')} detail={savedOnly ? t('Tap the star on a session to keep it here.') : t('Try a workout name or a muscle group.')}/>}
  </Modal>;
}

function calendarFile(day, date, coach) {
  const clean = value => String(value).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  // A date-only event preserves the coach's scheduled day in every timezone.
  const end = offsetDay(1, date).replaceAll('-','');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Avalen//Training//EN','BEGIN:VEVENT',`UID:${day.id}-${date}@avalen.local`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}`,`DTSTART;VALUE=DATE:${date.replaceAll('-','')}`,`DTEND;VALUE=DATE:${end}`,`SUMMARY:${clean(day.name)}`,`DESCRIPTION:${clean(`${day.minutes} min training with ${coach}. ${day.exercises.length} exercises.`)}`,'END:VEVENT','END:VCALENDAR'];
  download(new Blob([lines.join('\r\n')+'\r\n'], { type:'text/calendar;charset=utf-8' }), 'avalen-session.ics');
}

function SessionExercise({ exercise, open, onToggle }) {
  const { data, client, openExercise } = useApp();
  const duration = exercise.kind === 'Duration';
  const last = open ? historyFor(data, client.id, exercise.name) : [];
  return <div className={`session-exercise ${open ? 'is-open' : ''}`}>
    <button type="button" className="session-exercise-row" aria-expanded={open} onClick={onToggle}><ExerciseThumbnail exercise={exercise}/><span><b>{t(exercise.name)}</b><small>{groupLabel(exercise.group)} · {t(duration ? '{sets} × {reps} sec' : '{sets} × {reps} reps', {sets: exercise.sets, reps: exercise.reps})}</small></span>{!open && hasFilm(exercise) ? <CirclePlay size={23} aria-label={t('Watch video')}/> : <ChevronDown size={18}/>}</button>
    <div className="session-exercise-panel" inert={!open}><div>
      {open && <ExerciseMedia exercise={exercise} live className="plan-film"/>}
      <ol className="session-exercise-sets">{Array.from({length: Number(exercise.sets)}, (_, index) => <li key={index}><span>{index + 1}</span><span>{duration ? t('{count} sec', { count: exercise.reps }) : t('{count} reps', { count: exercise.reps })}</span><span>{last[index] ? (duration ? t('Last {seconds} sec', { seconds: last[index].reps }) : t('Last {weight} kg × {reps}', { weight: last[index].weight, reps: last[index].reps })) : ''}</span></li>)}</ol>
      <div className="session-exercise-more"><span><Clock3 size={13}/> {exercise.rest}{t('s rest')}</span><button type="button" className="text-link" onClick={() => openExercise(exercise.name)}>{t('Exercise details')}<ChevronRight size={14}/></button></div>
    </div></div>
  </div>;
}

export function SessionDetail({ session, onBack }) {
  const { data, client, update, openWorkout, startingWorkout, openShare, resumeWorkout, openTrainingDate } = useApp();
  const { day, date } = session;
  const [openMove,setOpenMove] = useState(null);
  const [calendarAdded, setCalendarAdded] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shared, setShared] = useState(false);
  const completed = data.sessions.find(s => s.clientId === client.id && s.date === date);
  const saved = Boolean(client.savedSessions?.includes(day.id));
  const isToday = date === dayKey();
  const hasDraft = data.drafts[client.id]?.dayId === day.id && data.drafts[client.id]?.date === date;
  const otherDraft = Boolean(data.drafts[client.id]) && !hasDraft;
  function toggleSaved() {
    update(d => { const c = d.clients.find(c => c.id === client.id); c.savedSessions = saved ? c.savedSessions.filter(id => id !== day.id) : [...(c.savedSessions || []), day.id]; });
  }
  return <article className="session-detail">
    <div className="session-detail-image session-opening"><SessionPhoto style={{viewTransitionName: 'session-hero'}} day={day} date={date} alt={t('{name} training', { name: day.name })} eager/><div className="session-detail-toolbar"><IconButton label={t('Back to sessions')} onClick={onBack}><ArrowLeft size={26}/></IconButton><div><IconButton label={t('Share session')} onClick={() => completed ? openShare(completed) : setShareOpen(true)}><Share2 size={23}/></IconButton><IconButton label={saved ? t('Unsave session') : t('Save session')} aria-pressed={saved} onClick={toggleSaved}><Star size={24} fill={saved ? 'currentColor' : 'none'}/></IconButton></div></div><span className="session-detail-time">{String(day.minutes).padStart(2,'0')}:00</span></div>
    <div className="session-detail-copy"><p className="eyebrow">{t('YOUR COACH’S PROGRAM')}{date ? ` · ${isToday ? t('Today').toUpperCase() : shortDate(date).toUpperCase()}` : ''}</p><h1>{t(day.name)}</h1><div className="session-detail-coach"><Avatar photo={data.coach.photo} name={data.coach.name}/><span>{t(data.coach.name)}</span></div>
      <div className="session-detail-facts"><div><Dumbbell size={23}/><span>{t(sessionCategory(day))}</span></div><div><Target size={23}/><span>{t('{length} exercises · {sum} working sets', { length: day.exercises.length, sum: sum(day.exercises,e => Number(e.sets)) })}</span></div></div>
      <div className="session-detail-actions"><Button secondary disabled={!date} onClick={() => { calendarFile(day,date,data.coach.name); setCalendarAdded(true); }}><CalendarDays size={19}/>{calendarAdded ? t('Downloaded') : t('Add to Cal')}</Button></div>
      {calendarAdded && <p className="session-calendar-feedback" role="status">{t('Calendar file downloaded. Open it to add your session.')}</p>}
      <p className="session-detail-description">{client.program.progression || t('Follow your coach’s plan and log each working set.')}</p>
      <div className="session-detail-exercises"><h2>{t('In this session')} <span>{day.exercises.length}</span></h2>{day.exercises.map(e => <SessionExercise key={e.id} exercise={e} open={openMove===e.id} onToggle={()=>setOpenMove(openMove===e.id ? null : e.id)}/>)}</div>
      <div className="session-start-bar"><Button aria-label={hasDraft ? t('Resume workout: {title}', { title: data.drafts[client.id].title }) : undefined} aria-busy={startingWorkout} disabled={startingWorkout || (!completed && !hasDraft && !isToday && !date)} onClick={() => completed ? openShare(completed) : hasDraft ? resumeWorkout() : isToday ? openWorkout(day,date) : openTrainingDate(date)} >{startingWorkout ? t('Opening workout…') : completed ? <><Check size={18}/>{t('Workout complete')}</> : hasDraft ? <><Play size={18}/>{t('Resume workout')}</> : <><Play size={18}/>{isToday ? otherDraft ? t('Resume active workout') : t('Begin Workout') : date ? t('Do it today or move it') : t('Not scheduled')}</>}</Button></div>
    </div>
    {shareOpen && <Modal title={t('Share your session')} onClose={() => setShareOpen(false)}><p className="muted">{t('{name} · {minutes} mins · {brand}', { name: day.name, minutes: day.minutes, brand: data.coach.brand })}</p><Button onClick={async () => { const content = `${day.name} — ${day.minutes} mins with ${data.coach.name}. ${day.exercises.map(e=>e.name).join(', ')}.`; try { await navigator.clipboard.writeText(content); setShared(true); } catch { setShared(false); } }}><Share2 size={17}/>{shared ? t('Copied') : t('Copy session details')}</Button><p role="status" className="fine-print">{shared ? t('Session details copied to clipboard.') : t('You can also select and copy the session text above.')}</p></Modal>}
  </article>;
}
