import { sessionClock, referenceSet, isImprovement, nextRestStep, workoutProgress } from './workout-presentation.js';
import { RestTimer } from './RestTimer.jsx';
import { Photo } from './photo.jsx';
import { equipmentPhoto } from './editorial-photos.js';
import { changeRest } from './rest-timer.js';
import { MotionDetails, animate, motionReduced } from './motion.jsx';
import { FormLab } from './formlab-entry.jsx';
import React, { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, List, Minus, Plus, ChevronUp, BookOpen, CirclePlay, ChevronDown, Play, X, Pause, Timer, RotateCcw, MessageCircle, Undo2 } from 'lucide-react';
import { useApp } from './context.js';
import { uid, historyFor, finishSession, sum, round } from './store.js';
import { readWorkoutInput, writeWorkoutInput, clearWorkoutInput } from './workout-input.js';
import { Button, Field, Modal, Tabs } from './ui.jsx';
import { ExerciseMedia, hasFilm } from './ExerciseMedia.jsx';
import { libraryWithCatalogue, planExercise, regionOf } from './exercise-catalogue.js';
import { useEditDraft } from './edit-draft.jsx';

import { t, direction as readingDirection } from './i18n.js';
import { haptic, setLoggedHaptic, successHaptic as exerciseCompleteHaptic, tickHaptic, warningHaptic, workoutFinishedHaptic } from './haptics.js';
import { useHoldRepeat } from './hold-repeat.js';
import { DECIMAL_INPUT, typedDecimal } from './decimal.js';
import { unsavedAction, retryUnsent, discardUnsent, refreshConnection } from './ecosystem/connection.js';
// A weight or reps stepper button: tap for one step, hold to repeat.
function HoldButton({ label, disabled, onStep, children }) {
  const hold = useHoldRepeat(onStep, disabled);
  return <button type="button" aria-label={label} data-haptic="off" disabled={disabled} {...hold}>{children}</button>;
}
function SetEditor({initial, onChange, onSubmit, number, total, previous, editing, cancel, duration = false, busy = false, pips = [], ready = false}) {
  const [values, setValues] = useState(initial);
  // The latest values, so a held stepper keeps counting from where it is (not from the render it started in).
  const current = useRef(values); current.current = values;
  const inputs = useRef({});
  const [beforeCopy,setBeforeCopy] = useState(null);
  const hasMatch = previous && values.weight !== '' && Number(values.weight) === previous.weight && Number(values.reps) === previous.reps;
  function reuse() {
    if (busy || !previous) return;
    const next = beforeCopy || {...current.current, ...previous};
    setBeforeCopy(beforeCopy ? null : current.current);
    current.current = next;
    setValues(next);
    onChange?.(next);
    tickHaptic();
    for (const el of Object.values(inputs.current)) animate(el, [{opacity:.55},{opacity:1}], {duration:160});
  }
  const validWeight = values.weight !== '' && Number.isFinite(Number(values.weight)) && Number(values.weight) >= 0 && Number(values.weight) <= 1000;
  const validReps = values.reps !== '' && Number.isInteger(Number(values.reps)) && Number(values.reps) >= 1 && Number(values.reps) <= (duration ? 3600 : 500);
  const valid = validWeight && validReps;
  function change(key, value) {
    setBeforeCopy(null);
    const next = {...current.current, [key]: value};
    current.current = next;
    setValues(next);
    onChange?.(next);
  }
  // One step; returns false at the limit so a held button stops repeating.
  function step(key, direction, amount, min, max) {
    const raw = Number(current.current[key]);
    const now = Number.isFinite(raw) ? raw : 0;
    const next = Math.min(max, Math.max(min, Math.round((now + direction * amount) * 100) / 100));
    if (next === now) return false;
    change(key, next);
    tickHaptic();
    const input = inputs.current[key];
    input?.getAnimations?.().filter(a => a.id === 'avalen-step').forEach(a => a.cancel());
    animate(input, [{transform: `translateY(${direction * 2}px)`, opacity:.86}, {transform:'translateY(0)',opacity:1}], {id:'avalen-step',duration:105,easing:'cubic-bezier(.22,.8,.3,1)'});
    return true;
  }
  return <form className={`set-editor focused-set-editor ${ready ? 'is-ready' : ''}`} aria-label={editing ? t('Edit set {number}', { number }) : t('Current set')} onSubmit={e => {
    e.preventDefault();
    if (valid && !busy) { document.activeElement?.blur(); onSubmit({weight: Number(values.weight), reps: Number(values.reps), effort: values.effort}); }
  }}>
    <div className="set-editor-heading">
      <div className="set-position">
        <b>{editing ? t('Edit set {number}', { number }) : t('Set {number} of {total}', { number, total })}</b>
        {!editing && pips.length > 1 && pips.length <= 12 && <span className="set-pips" aria-hidden="true">{pips.map((state, index) => <i key={index} className={`is-${state}`}/>)}</span>}
      </div>
      {!editing && previous ? <button className="reuse-set" data-haptic="off" type="button" disabled={busy || (hasMatch && !beforeCopy)} onClick={reuse}
        aria-label={beforeCopy ? t('Undo copied values') : t('Use last session’s values')}>
        <span>{t('Last time: {round} kg × {reps}{value}', {round:previous.weight, reps:previous.reps, value:duration ? ' '+t('sec') : ''})}</span>
        {beforeCopy ? <b>{t('Undo')}</b> : hasMatch ? <Check size={14} aria-hidden="true"/> : <b>{t('Use')}</b>}
      </button> : <small>{editing ? t('Editing a saved set') : t('Use your coach’s target')}</small>}
    </div>
    <div className="set-controls">
      {[['weight', 'Weight (kg)', 'Weight', 'kg', validWeight, 2.5, 0, 1000], ['reps', duration ? 'Duration (seconds)' : 'Reps', duration ? 'Duration' : 'Reps', duration ? 'sec' : 'reps', validReps, duration ? 5 : 1, 1, duration ? 3600 : 500]].map(([key, label, text, unit, isValid, amount, min, max]) => <div className="set-control" key={key}>
        <label><span>{t(text)}{unit !== 'reps' && <small>{t(unit)}</small>}</span><input ref={node => { inputs.current[key] = node; }} data-wide={String(values[key]).length >= 5} aria-label={t(label)} {...DECIMAL_INPUT} role="spinbutton" aria-valuemin={min} aria-valuemax={max} aria-valuenow={Number.isFinite(Number(values[key])) && values[key] !== '' ? Number(values[key]) : undefined} inputMode={key === 'weight' ? 'decimal' : 'numeric'} pattern={key === 'weight' ? DECIMAL_INPUT.pattern : '[0-9]*'} enterKeyHint={key === 'weight' ? 'next' : 'done'} disabled={busy} value={values[key]} aria-invalid={!isValid} aria-describedby={!valid ? 'set-input-error' : undefined} onFocus={e => {
          e.target.select();
          const form = e.target.form;
          requestAnimationFrame(() => { if (form?.contains(document.activeElement)) form.querySelector('.set-controls')?.scrollIntoView({block:'nearest', behavior:'instant'}); });
        }} onKeyDown={event => {if(event.key === 'ArrowUp' || event.key === 'ArrowDown'){event.preventDefault();step(key, event.key === 'ArrowUp' ? 1 : -1, amount, min, max);return;}if(event.key === 'Enter' && key === 'weight'){event.preventDefault();event.currentTarget.form.querySelectorAll('.set-control input')[1]?.focus();}}} onChange={e => change(key, typedDecimal(e.target.value))}/></label>
        <div className="set-adjust"><HoldButton label={t('Decrease {label}', { label:t(label) })} disabled={busy || Number(values[key]) <= min} onStep={() => step(key, -1, amount, min, max)}><Minus size={18}/></HoldButton><span>{amount} {unit === 'reps' && amount === 1 ? 'rep' : unit}</span><HoldButton label={t('Increase {label}', { label:t(label) })} disabled={busy || Number(values[key]) >= max} onStep={() => step(key, 1, amount, min, max)}><Plus size={18}/></HoldButton></div>
      </div>)}
    </div>
    {!valid && <p id="set-input-error" className="set-input-error" role="alert">{!validWeight ? t('Enter a weight from 0 to 1,000 kg.') : duration ? t('Enter whole seconds from 1 to 3,600.') : t('Enter a whole number of reps from 1 to 500.')}</p>}
    <div className="set-action-area"><Button data-haptic="off" type="submit" className="commit-set" disabled={!valid || busy} aria-label={editing ? t('Save changes') : t('Log set {number}', { number })}><Check size={19}/>{busy ? t('Saving…') : editing ? t('Save changes') : t('Log set {number}', { number })}</Button></div>
    <MotionDetails className="set-effort"><summary>{t('How did it feel?')}<span>{t(values.effort)}</span></summary><Tabs items={['Easy', 'Good', 'Hard']} value={values.effort} onChange={value => change('effort', value)} label={t('Set effort')}/></MotionDetails>
    {editing && <button type="button" className="logger-cancel" onClick={cancel}>{t('Cancel edit')}</button>}
  </form>;
}

const slotsFor = exercise => Array.from({length: exercise.sets}, (_, i) => i + 1);
export function Workout({onClose, onFinish}) {
  const {data, client, update, ask} = useApp();
  const draft = data.drafts[client.id];
  const noteDraft = useEditDraft(`workout-note.${client.id}.${draft?.id || 'none'}`, {note:draft?.note || ''});
  const [now, setNow] = useState(Date.now());
  const [openMedia,setOpenMedia] = useState(null);
  const [restFolded,foldRest] = useState(false);
  const [lastCover,rememberCover] = useState(null);
  const move=draft?.exercises[draft.index];
  const currentCover=move && equipmentPhoto(move);
  useEffect(()=>{
    if(!currentCover)return;
    const delay=setTimeout(()=>rememberCover(currentCover),360);
    return ()=>clearTimeout(delay);
  },[currentCover]);
  const [preview,setPreview] = useState(null);
  const [editId, setEditId] = useState(null), [swap, setSwap] = useState(false), [exerciseList, setExerciseList] = useState(false);
  const [confirm, setConfirm] = useState(false), [finishing, setFinishing] = useState(false);
  const [announcement, setAnnouncement] = useState(''), [error, setError] = useState(''), [inputWarning, setInputWarning] = useState(false);
  const [saved, setSaved] = useState(null), [savingSet, setSavingSet] = useState(false);
  const exerciseHeading = useRef(null), exerciseBody = useRef(null), exerciseRail = useRef(null), priorIndex = useRef(draft?.index);
  const lastSaved = useRef(null), operationLock = useRef(false), finishLock = useRef(false), pendingInputs = useRef({});
  const [moving, setMoving] = useState(false);
  const [recovering, setRecovering] = useState(false), errorBox = useRef(null);
  const unsaved = unsavedAction();
  // An error can sit below the fold behind the sticky exercise dock; bring it into view.
  useEffect(() => {if (error || unsaved) errorBox.current?.scrollIntoView({block: 'nearest', behavior: motionReduced() ? 'instant' : 'smooth'});}, [error, Boolean(unsaved)]);
  useLayoutEffect(() => {
    if (!draft || draft.index === priorIndex.current) return;
    const direction = (draft.index > priorIndex.current ? 1 : -1) * (readingDirection() === 'rtl' ? -1 : 1); priorIndex.current = draft.index;
    const modal=exerciseHeading.current?.closest('dialog');
    if(modal) {modal.scrollTop=0;modal.querySelector('.modal-body').scrollTop=0;}
    // Only the content travels. The progress track and primary hit target stay put.
    const els=[exerciseHeading.current?.querySelector('h2'),exerciseBody.current?.querySelector('.set-controls')];
    const runs=els.map((el,i)=>el && animate(el,
      [{opacity:.3,transform:`translateX(${direction*(i?6:12)}px)`},{opacity:1,transform:'none'}],
      {duration:i?210:265,easing:'cubic-bezier(.19,.86,.27,1)'}));
    return ()=>runs.forEach(a=>a?.cancel());
  }, [draft?.index]);
  useEffect(() => {if (saved) {const timer = setTimeout(() => setSaved(null), 1700); return () => clearTimeout(timer);}}, [saved]);
  const [ready, setReady] = useState(false);
  useEffect(() => {if (ready) {const timer = setTimeout(() => setReady(false), 1400); return () => clearTimeout(timer);}}, [ready]);
  // Keep the screen awake while a workout is open, where the browser allows it.
  useEffect(() => {
    let lock = null, live = true;
    async function hold() {
      if (!navigator.wakeLock || document.visibilityState !== 'visible') return;
      try { const next = await navigator.wakeLock.request('screen'); if (live) lock = next; else next.release().catch(() => {}); } catch {}
    }
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {live = false; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {});};
  }, []);
  useEffect(() => {
    const rail=exerciseRail.current, selected=rail?.querySelector('[aria-current="step"]');
    if(rail && selected)rail.scrollTo({left:selected.offsetLeft - rail.offsetLeft - (rail.clientWidth-selected.clientWidth)/2,behavior:'instant'});
  }, [draft?.index]);
  const exerciseName = draft?.exercises[draft.index]?.name;
  const prior = useMemo(() => historyFor(data, client.id, exerciseName), [data.sessions, client.id, exerciseName]);
  useEffect(() => {const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer);}, []);
  if (!draft) return null;
  const ex = draft.exercises[draft.index];
  if (!ex) return null;
  function withMedia(move) {
    const plan = client.program?.days.flatMap(day => day.exercises).find(item => item.id===move.id && item.name===move.name);
    return plan ? {...move,imageFile:plan.imageFile,videoFile:plan.videoFile} : move;
  }
  const mediaExercise=withMedia(ex);
  const logged = draft.sets.filter(s => s.exerciseId === ex.id), slots = slotsFor(ex);
  const next = slots.find(n => !logged.some(s => s.set === n)), complete = next === undefined;
  const editing = logged.find(s => s.id === editId), last = logged.filter(s => !s.skipped).at(-1);
  const previous = referenceSet(prior, editing?.set ?? next ?? 1, ex.kind === 'Duration');
  const initial = (editing?.skipped ? {weight:ex.weight ?? 0, reps:ex.reps ?? 10, effort:'Good'} : editing) || readWorkoutInput(draft.id, ex.id, next) || draft.inputs?.[ex.id] || {
    weight: last?.weight ?? ex.weight ?? previous?.weight ?? 0,
    reps: last?.reps ?? ex.reps ?? previous?.reps ?? 10,
    effort: last?.effort || 'Good',
  };
  const remaining = draft.exercises.filter(e => slotsFor(e).some(n => !draft.sets.some(s => s.exerciseId === e.id && s.set === n)));
  const nextExercise = remaining.find(e => draft.exercises.indexOf(e) > draft.index) || remaining[0];
  const {planned:totalSets, logged:completedSets, skipped:skippedCount, unlogged} = workoutProgress(draft);
  const handled = draft.sets.length;
  const pips = slots.map(n => {const s = logged.find(x => x.set === n); return s ? (s.skipped ? 'skipped' : 'done') : n === next ? 'current' : 'planned';});
  const resting = (draft.restUntil > 0 || draft.restRemainingMs > 0) && (remaining.length > 0 || editing);
  const restStep = nextRestStep(complete, editing, Boolean(nextExercise));
  async function adjustRest(action) {
    if (operationLock.current || finishLock.current) return false;
    operationLock.current = true; setMoving(true);
    try {
      const result = await patch(s => changeRest(s, action));
      if (result?.error) throw new Error(result.error);
      if (action === 'skip') {lastSaved.current = null; foldRest(false);}
      setError('');
      return true;
    } catch(e) {setError(e.message);haptic('error');return false;}
    finally {operationLock.current = false;setMoving(false);}
  }
  async function restDone() {
    if (restStep === 'exercise') {
      await chooseExercise(draft.exercises.indexOf(nextExercise),true);
      return;
    }
    if (!(await adjustRest('skip'))) return;
    if (restStep === 'review') {setConfirm(true);return;}
    if (restStep !== 'edit') setReady(true);
    exerciseBody.current?.querySelector('.set-controls')?.scrollIntoView({block:'nearest',behavior:motionReduced()?'instant':'smooth'});
  }
  function patch(fn) {return update(d => {if (d.drafts[client.id]) {d.drafts[client.id].note=noteDraft.value.note;fn(d.drafts[client.id]);}});}
  function keepInputs(values) {
    pendingInputs.current[ex.id] = values;
    setInputWarning(!writeWorkoutInput(draft.id, ex.id, next, values));
  }
  // A change the server never confirmed blocks every later change, so the logger offers
  // the same recovery as the page notice it covers.
  async function retryUnsaved() {
    if (recovering) return;
    setRecovering(true);
    try {await retryUnsent(); setError(''); setAnnouncement(t('Action saved.'));}
    catch (e) {setError(e.message);}
    finally {setRecovering(false);}
  }
  async function discardUnsaved() {
    if (recovering) return;
    setRecovering(true); discardUnsent(); setError('');
    try {await refreshConnection();} catch (e) {setError(e.message);}
    finally {setRecovering(false);}
  }
  async function pause() {
    // With an unconfirmed action nothing else can be saved; close without saving so the
    // recovery notice behind the logger can be reached. Logged sets stay on the server.
    if (unsavedAction()) return (await onClose({unsaved: true})) !== false;
    const inputs = {...pendingInputs.current};
    const result = await patch(s => {s.inputs = {...s.inputs, ...inputs};});
    if (result?.error) {setError(result.error); return false;}
    if((await onClose()) === false){setError(t('Your workout could not be paused. Keep it open and try again.'));return false;}
    return true;
  }
  async function log(values, skipped = false) {
    if (operationLock.current || complete || (lastSaved.current && performance.now() - lastSaved.current.at < 400)) return;
    operationLock.current = true;
    const recordId = uid();
    setSavingSet(true); setError(''); lastSaved.current = {id: recordId, at: performance.now()};
    setAnnouncement('');
    try {
      const result = await patch(s => {
        if (s.sets.some(x => x.exerciseId === ex.id && x.set === next)) return;
        s.sets.push({id: recordId, name: ex.name, exerciseId: ex.id, set: next, ...values, kind: ex.kind, skipped});
        s.sets.sort((a, b) => s.exercises.findIndex(e => e.id === a.exerciseId) - s.exercises.findIndex(e => e.id === b.exerciseId) || a.set - b.set);
        s.restTotalMs = Number(ex.rest || 0) * 1000;
        delete s.restRemainingMs;
        s.restUntil = skipped || s.sets.length >= totalSets || !s.restTotalMs ? 0 : Date.now() + s.restTotalMs;
        if (s.inputs) delete s.inputs[ex.id];
      });
      if (result?.error) throw new Error(result.error);
      delete pendingInputs.current[ex.id]; clearWorkoutInput(draft.id, ex.id);
      setOpenMedia(null); foldRest(false);
      const surface=exerciseHeading.current?.closest('dialog')?.querySelector('.modal-body');
      if(surface && surface.scrollTop>0)surface.scrollTo({top:0,behavior:motionReduced()?'instant':'smooth'});
      setNow(Date.now()); lastSaved.current = {id: recordId, at: performance.now()};
      setAnnouncement(skipped ? t('Set {n} skipped.', { n: next }) : '');
      const record = !skipped && isImprovement(data.sessions,client.id,ex,draft.sets,values);
      if (!skipped) setSaved({id:recordId,number:next,record});
      // A new best gets the record haptic; the last set of an exercise is a small milestone;
      // other sets get a light tap.
      const finishesExercise = slots.every(n => n === next || logged.some(s => s.set === n));
      if (!skipped && finishesExercise && draft.sets.length + 1 === totalSets) setConfirm(true);
      if (record) haptic('record');
      else if (!skipped) (finishesExercise ? exerciseCompleteHaptic : setLoggedHaptic)();
    } catch (e) {setError(e.message); haptic('error'); lastSaved.current = null;}
    finally {operationLock.current = false; setSavingSet(false);}
  }
  async function saveEdit(values) {
    if (operationLock.current) return;
    operationLock.current = true; setSavingSet(true); setError('');
    try {
      const result = await patch(s => {const record = s.sets.find(x => x.id === editing.id); if (record) Object.assign(record, values, {skipped: false});});
      if (result?.error) throw new Error(result.error);
      setEditId(null); setSaved({id:editing.id,number:editing.set,updated:true}); setAnnouncement('');setLoggedHaptic();
    } catch (e) {setError(e.message);}
    finally {operationLock.current = false; setSavingSet(false);}
  }
  async function chooseExercise(index, endRest = false) {
    if (operationLock.current || finishLock.current || !draft.exercises[index]) return false;
    if (index === draft.index && !endRest) {setExerciseList(false);return true;}
    operationLock.current = true; setMoving(true);
    const inputs = {...pendingInputs.current};
    try {
      const result = await patch(s => {
        s.inputs = {...s.inputs, ...inputs}; s.index = index;
        if (endRest) changeRest(s,'skip');
      });
      if (result?.error) throw new Error(result.error);
      setOpenMedia(null);foldRest(true);setEditId(null);setSwap(false);setExerciseList(false);setSaved(null);setAnnouncement('');setError('');
      return true;
    } catch(e) {setError(e.message);haptic('error');return false;}
    finally {operationLock.current = false;setMoving(false);}
  }
  const elapsed = sessionClock(now - draft.startedAt);
  const sessionFinished = complete && !editing && !nextExercise;
  const lastLogged = draft.sets.find(s => s.id === lastSaved.current?.id);
  async function removeSet(row) {
    if (operationLock.current || finishLock.current) return;
    operationLock.current = true;
    setMoving(true);
    try {
      const result = await patch(d => {
        d.sets = d.sets.filter(x => x.id !== row.id);
        if (!lastLogged || row.id === lastLogged.id) changeRest(d, 'skip');
        // Put the removed set back in the editor, never auto-submit it.
        if (!row.skipped && (next == null || row.set < next)) {
          d.inputs = {...d.inputs, [ex.id]:{weight:row.weight, reps:row.reps, effort:row.effort || 'Good'}};
        }
      });
      if (result?.error) throw new Error(result.error);
      if (next == null || row.set < next) {
        clearWorkoutInput(draft.id, ex.id); delete pendingInputs.current[ex.id];
      }
      lastSaved.current = null;
      setEditId(null); setSaved(null); setError('');
      setAnnouncement(t('Set {n} removed. Log it again when ready.', {n:row.set}));
    } catch (e) { setError(e.message); haptic('error'); }
    finally { operationLock.current=false; setMoving(false); }
  }
  const watching=openMedia===ex.id;
  const restingHere=resting && !restFolded && !watching;
  const closeFilm=()=>setOpenMedia(null);
  const state=watching?'film':restingHere?'rest':'lift';
  return <Modal title={<><span className="session-title">{t(draft.title)}</span><span className="session-time" aria-hidden="true"><Timer size={15}/><bdi dir="ltr">{elapsed}</bdi></span></>} canClose={!savingSet && !finishing && !moving} onClose={pause} className="workout-modal logger-clean studio-flow">
    {/* One progress indicator: a segment per exercise, filled as its sets are logged. */}
    <div className="logger-top">
      <nav className="logger-exercise-rail" aria-label={t('Workout exercises')} ref={exerciseRail}>{draft.exercises.map((exercise,index)=>{
        const sets=draft.sets.filter(set=>set.exerciseId===exercise.id), done=slotsFor(exercise).every(number=>sets.some(set=>set.set===number)), fullyLogged=done && !sets.some(set=>set.skipped);
        return <button key={exercise.id} disabled={savingSet || finishing || moving} aria-label={t('Exercise {value}: {name}', { value: index+1, name: exercise.name })} aria-current={index===draft.index?'step':undefined} title={t('{name} · {length}/{sets} logged', { name: exercise.name, length: sets.filter(set=>!set.skipped).length, sets: exercise.sets })} className={fullyLogged?'is-logged':done?'is-handled':''} onClick={()=>chooseExercise(index)}><i aria-hidden="true"><b style={{transform:`scaleX(${Math.min(1,sets.length/exercise.sets)})`}}/></i></button>;
      })}</nav>
    </div>
    <div className="movement-stage" data-mode={state}>
      <div className="movement-image" aria-hidden="true">
        {lastCover && lastCover!==currentCover && <Photo className="previous-cover" src={lastCover} alt="" eager/>}
        <Photo key={currentCover} className="lift-photo" src={currentCover} alt="" eager/>
      </div>
      <details className="logger-demo film-trigger" open={watching} key={`demo-${ex.id}-${ex.name}`}>
        <summary aria-expanded={watching} onClick={event=>{event.preventDefault();setOpenMedia(watching?null:ex.id);}}>
          <div ref={exerciseHeading} className="logger-workout-heading">
            <div className="film-bar">
              <span className="lift-progress">{t('Exercise {value} of {total}', { value:draft.index+1, total:draft.exercises.length })}</span>
              <span className="film-badge">{watching ? <><X size={16}/>{t('Close')}</> : hasFilm(mediaExercise) ? <><Play size={13} fill="currentColor"/>{t('Watch video')}</> : <><BookOpen size={16}/>{t('Form guide')}</>}</span>
            </div>
            <h2>{t(ex.name)}</h2>
            <p className="logger-target-line" aria-label={t('Exercise prescription')}>
              <span>{ex.sets} × {ex.reps} {ex.kind==='Duration'?t('sec'):t('reps')}</span>
              <span>{ex.rest||0}{t('s rest')}</span>
              {ex.rir!=null && <span>{t('{rir} reps in reserve',{rir:ex.rir})}</span>}
            </p>
          </div>
        </summary>
        {watching && <div className="film-view"><ExerciseMedia exercise={mediaExercise} live className="logger-background"/></div>}
      </details>
      {resting && <RestTimer key={draft.sets.length} draft={draft} busy={moving || savingSet || finishing} compact={!restingHere} onExpand={()=>{closeFilm();foldRest(false);}} nextAction={restStep === 'exercise' ? t('Continue') : restStep === 'review' ? t('Review workout') : restStep === 'edit' ? t('Return to edit') : t('Next set')} nextLabel={editing ? t('Return to edit') : complete ? nextExercise ? t('Exercise complete') : t('All working sets done') : t('Set {n} of {total} is next', { n: next, total: ex.sets })} onNext={restDone} onAction={adjustRest}/>}
    </div>
    <div className="stage-context" aria-live="off">
      {watching ? <span className="film-info">{t(ex.name)}</span> :
        resting && !editing && lastLogged?.exerciseId === ex.id && !lastLogged.skipped ?
      <div className="rest-receipt">
        <Check size={16} aria-hidden="true"/>
        <span>{saved?.id === lastLogged.id && saved.record ? <>{t('Personal record')} · <bdi>{lastLogged.weight} {t('kg')} × {lastLogged.reps}</bdi></> : lastLogged.kind === 'Duration' ? t('Set {n} saved · {seconds} sec',{n:lastLogged.set,seconds:lastLogged.reps}) : t('Set {n} saved · {weight} kg × {reps}',{n:lastLogged.set,weight:lastLogged.weight,reps:lastLogged.reps})}</span>
        <button type="button" disabled={savingSet || moving || finishing} onClick={()=>removeSet(lastLogged)}><RotateCcw size={15}/>{t('Undo')}</button>
      </div> :
        <button type="button" className="stage-plan" onClick={()=>setExerciseList(true)} aria-label={t('Workout exercises')}>
          <span>{t('{n} of {total} sets logged',{n:completedSets,total:totalSets})}</span>
          <span className="set-meter" aria-hidden="true"><i style={{transform:`scaleX(${totalSets ? completedSets/totalSets : 0})`}}/></span>
        </button>}
    </div>
    <div ref={exerciseBody} className="logger-working-area">
      {(!complete || editing) && <SetEditor busy={savingSet || finishing || moving} key={`${ex.id}-${ex.name}-${editing?.id || next}`} initial={initial} pips={pips} ready={ready && !editing} duration={ex.kind === 'Duration'} number={editing?.set || next} total={ex.sets} previous={previous} editing={Boolean(editing)} cancel={() => setEditId(null)} onChange={editing ? undefined : keepInputs} onSubmit={editing ? saveEdit : log}/>}
      {complete && !editing && <div className="logger-complete" data-final={sessionFinished}><div className="completion-panel"><svg className="logger-complete-mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" pathLength="1"/><path pathLength="1" d="M21 33.5l7.5 7.5L44 25"/></svg><span>{sessionFinished ? (skippedCount ? t('Ready to review') : t('All sets logged')) : logged.some(s=>s.skipped) ? t('Exercise reviewed') : t('Exercise complete')}</span><p>{t('{n} of {total} sets logged',{n:sessionFinished ? completedSets : logged.filter(s=>!s.skipped).length,total:sessionFinished ? totalSets : ex.sets})}</p>{nextExercise && <div className="logger-up-next"><Photo src={equipmentPhoto(nextExercise)} alt="" eager/><small>{t('UP NEXT')}</small><b>{t(nextExercise.name)}</b><span>{nextExercise.sets} × {nextExercise.reps} {nextExercise.kind === 'Duration' ? t('sec') : t('reps')}</span></div>}</div><div className="set-action-area"><Button disabled={moving || savingSet} onClick={event => {
        if (event.detail>1 || (lastSaved.current && performance.now()-lastSaved.current.at<360)) return;
        if (nextExercise) chooseExercise(draft.exercises.indexOf(nextExercise), true);
        else setConfirm(true);
      }}>{nextExercise ? t('Next exercise') : t('Review & finish')}</Button></div></div>}
      <div className="logger-feedback" data-quiet={Boolean(resting && lastLogged?.exerciseId === ex.id && !editing && !saved?.updated)} role="status" aria-atomic="true">
        {savingSet ? t('Saving set…') : saved ? <><Check size={15} aria-hidden="true"/>
          {saved.updated ? t('Set {n} updated.',{n:saved.number}) :
            ((row) => row ? (row.kind === 'Duration'
              ? t('Set {n} saved · {seconds} sec',{n:row.set,seconds:row.reps})
              : t('Set {n} saved · {weight} kg × {reps}',{n:row.set,weight:row.weight,reps:row.reps}))
              : t('Set {n} saved',{n:saved.number}))(logged.find(x=>x.id===saved.id))}
          {saved.record && <span className="logger-best">{t('Personal record')}</span>}
        </> : null}
      </div>
      <span className="sr-only" role="status">{announcement}</span>
      {unsaved ? <div ref={errorBox} className="logger-recovery" role="alert"><p>{t('Your last change wasn’t saved. Retry when your connection returns.')}</p><div className="button-row"><Button small disabled={recovering} onClick={retryUnsaved}>{recovering ? t('Retrying…') : t('Retry unsaved action')}</Button><button type="button" className="text-link muted" disabled={recovering} onClick={discardUnsaved}>{t('Discard local retry')}</button></div></div>
        : error && <p ref={errorBox} className="error" role="alert">{error}</p>}
      {inputWarning && <p className="error" role="alert">{t('These unlogged values couldn’t be saved on this device. Keep this screen open and log the set before leaving.')}</p>}
    </div>
    <div className="logger-set-list" aria-label={t('Set history')}>
      <div className="logger-set-labels sr-only"><span>{t('Set')}</span><span>{t('Weight ·')} {ex.kind === 'Duration' ? t('sec') : t('reps')}</span><span>{t('Status')}</span></div>
      {slots.map(n => {const s = logged.find(x => x.set === n), priorRow = referenceSet(prior, n, ex.kind === 'Duration'); return <div key={n} className={`logger-set-row ${s ? 'done' : n === next ? 'current' : ''} ${saved?.id != null && s?.id === saved.id && !s.skipped ? 'just-saved' : ''}`}><span className="set-number">{n}</span>{s ? <button className="set-result" aria-label={t('Edit set {n}', { n })} disabled={savingSet || moving} onClick={() => {setOpenMedia(null);setEditId(s.id); exerciseBody.current?.scrollIntoView({block: 'nearest', behavior: 'instant'});}}><span>{s.skipped ? t('Skipped') : t('{weight} kg × {reps}{value}', { weight: s.weight, reps: s.reps, value: ex.kind === 'Duration' ? ' ' + t('sec') : '' })}</span><small>{s.skipped ? t('Change') : t('Edit')}</small><span className="sr-only">{s.skipped ? '' : `${s.weight} × ${s.reps}`}</span></button> : <span className="set-pending">{ex.weight || 0} {t('kg ×')} {ex.reps}{ex.kind === 'Duration' ? ' ' + t('sec') : ''}{priorRow && <small className="set-last">{t('last {weight} × {reps}{value}', { weight: priorRow.weight, reps: priorRow.reps, value: ex.kind === 'Duration' ? ' ' + t('sec') : '' })}</small>}</span>}{s ? <button className="set-undo" aria-label={t('Undo set {n}', { n })} disabled={savingSet || moving} onClick={async event => {
        if (event.detail <= 1) await removeSet(s);
      }}><Undo2 size={17}/></button> : <span className="set-status" aria-label={t('Set {n} {value}', { n, value: n === next ? t('Current') : t('Planned') })}>{n === next ? t('Now') : t('Planned')}</span>}</div>;})}
    </div>
    <details key={`options-${ex.id}-${ex.name}`} className="logger-options"><summary>{t('Exercise details & options')}<ChevronDown size={17}/></summary><FormLab client={client} exercise={ex} sessionId={draft.id} setNumber={next || logged.length} compact/><p className="exercise-coach-cue"><span>{t('COACH’S CUE')}</span>{ex.notes || t('Follow the plan set by your coach.')}</p><p className="muted">{ex.rir != null ? t('{rir} reps in reserve', { rir: ex.rir }) : t('Effort target not set')}{ex.tempo ? t(' · {tempo} tempo', { tempo: ex.tempo }) : ''}</p><div className="button-row"><button className="text-link" onClick={() => setSwap(!swap)}>{t('Swap exercise')}</button><button className="text-link" disabled={complete || savingSet} onClick={() => log({weight: 0, reps: 0, effort: 'Good'}, true)}>{t('Skip set')}</button><button className="text-link" onClick={async () => {if (await pause()) ask(`${ex.name} · ${draft.title}`);}}><MessageCircle size={15}/>{t('Ask coach')}</button></div>
      {swap && <div className="card list">{libraryWithCatalogue(data.library).filter(e => e.name !== ex.name && (data.library.includes(e) || (regionOf(e.group) && regionOf(e.group) === regionOf(ex.group)))).map(e => <button key={e.id} className="simple-row" onClick={async () => {
        const result = await patch(s => {const old = s.exercises[s.index]; s.exercises[s.index] = {...planExercise(e), id: old.id, sets: Math.max(e.sets, ...s.sets.filter(set => set.exerciseId === old.id).map(set => set.set))}; if (s.inputs) delete s.inputs[old.id];});
        if (result?.error) {setError(result.error); return;}
        clearWorkoutInput(draft.id, ex.id); delete pendingInputs.current[ex.id]; setOpenMedia(null); setEditId(null); setSwap(false);
      }}>{t(e.name)}<ArrowRight size={15}/></button>)}</div>}
      <Field label={t('Session note')}><textarea maxLength={2000} value={noteDraft.value.note} disabled={savingSet || finishing || moving} placeholder={t('Anything your coach should know?')} onChange={e => noteDraft.setValue({note:e.target.value})}/></Field>
      {noteDraft.error && <p className="error" role="alert">{noteDraft.error}</p>}
    </details>
    {(remaining.length > 0 || !complete || editing) && <button className="logger-finish" disabled={savingSet || finishing || moving} onClick={() => setConfirm(true)}>{remaining.length ? t('Finish session early') : t('Review workout')}</button>}
    <div className="logger-dock-stack">
      <button className="logger-open-exercises" disabled={savingSet || finishing || moving} onClick={()=>setExerciseList(true)}>
        <List size={17}/>{t('Your workout')}
      </button>
      <button className="logger-pause" disabled={savingSet || finishing || moving} onClick={pause}><Pause size={14}/>{t('Pause & close')}</button>
    </div>
    {exerciseList && <Modal title={t('Your workout')} onClose={() => setExerciseList(false)}>{error && <p role="alert" className="error">{error}</p>}<p className="muted">{t('Choose an exercise. Your logged sets stay saved.')}</p><div className="logger-exercise-picker">{draft.exercises.map((e, index) => {
      const rows = draft.sets.filter(s => s.exerciseId === e.id), done = slotsFor(e).every(n => rows.some(s => s.set === n));
      return <div className="exercise-choice" key={e.id}><button aria-label={t('Go to {name}', { name: e.name })} aria-current={index === draft.index ? 'step' : undefined} onClick={() => chooseExercise(index)}><span>{done ? <Check size={18}/> : String(index + 1).padStart(2, '0')}</span><span><b>{t(e.name)}</b><small>{rows.filter(s => !s.skipped).length} {t('of')} {e.sets} {t('sets logged')}{rows.some(s => s.skipped) ? t(' · {length} skipped', { length: rows.filter(s => s.skipped).length }) : ''}{index === draft.index ? t(' · Current') : ''}</small></span></button>
        <button type="button" className="watch-choice" onClick={()=>setPreview(withMedia(e))} aria-label={hasFilm(withMedia(e)) ? t('Watch {name}',{name:t(e.name)}) : t('Form guide for {name}',{name:t(e.name)})}>
          {hasFilm(withMedia(e)) ? <CirclePlay size={23}/> : <BookOpen size={20}/>}
        </button></div>;
    })}</div>
    <button className="text-link list-review" onClick={()=>{setExerciseList(false);setConfirm(true);}}>{remaining.length?t('Finish session early'):t('Review workout')}</button>
    {preview && <Modal className="movement-sheet" title={t(preview.name)} onClose={()=>setPreview(null)}>
      <ExerciseMedia exercise={preview} live className="plan-film"/>
      {preview.notes && <p>{preview.notes}</p>}
    </Modal>}</Modal>}
    {confirm && <Modal title={t('Ready to finish?')} className="workout-review-modal flow-review" canClose={!finishing} onClose={() => setConfirm(false)}><h3 className="workout-review-title">{t(draft.title)}</h3><div className="workout-review-totals"><span><b>{completedSets}</b>{t('completed sets')}</span><span><b>{sum(draft.sets, s => s.skipped || s.kind === 'Duration' ? 0 : s.weight * s.reps).toLocaleString()}<small> {t('kg')}</small></b>{t('volume lifted')}</span></div>{(skippedCount>0 || unlogged>0) && <div className="review-breakdown">
      {unlogged>0 && <span>{t('Unlogged: {n}',{n:unlogged})}</span>}
      {skippedCount>0 && <span>{t('Skipped: {n}',{n:skippedCount})}</span>}
    </div>}<div className="workout-review-list" aria-label={t('Exercise summary')}>{draft.exercises.map(exercise=>{const sets=draft.sets.filter(set=>set.exerciseId===exercise.id), logged=sets.filter(set=>!set.skipped), skipped=sets.filter(set=>set.skipped).length;return <div key={exercise.id}><span className={logged.length===exercise.sets?'review-exercise-check is-complete':'review-exercise-check'}>{logged.length===exercise.sets?<Check size={16}/>:<span/>}</span><span><b>{t(exercise.name)}</b><small>{logged.length} {t('of')} {exercise.sets} {t('sets logged')}{skipped>0?t(' · {skipped} skipped', { skipped }):''}</small></span><button className="text-link" disabled={finishing} aria-label={t('Return to {name}', { name: exercise.name })} onClick={async()=>{if(await chooseExercise(draft.exercises.indexOf(exercise)))setConfirm(false);}}>{t('Review')}<ChevronRight size={14}/></button></div>;})}</div>{remaining.length > 0 && <p className="logger-finish-warning">{remaining.length} {remaining.length === 1 ? t('exercise still has') : t('exercises still have')} {t('unlogged sets. Finish now, or keep going to complete your plan.')}</p>}<div className="button-row workout-review-actions"><Button data-haptic="off" disabled={finishing || moving || !draft.sets.some(s => !s.skipped)} onClick={async () => {
      if (finishing || finishLock.current || operationLock.current) return; finishLock.current=true; setFinishing(true);
      try {
        const result = await update(d => {d.drafts[client.id].note=noteDraft.value.note;finishSession(d,d.drafts[client.id]);});
        if (result?.error) throw new Error(result.error);
      } catch(e) {
        setError(e.message);haptic('error');finishLock.current=false;setFinishing(false);return;
      }
      workoutFinishedHaptic();
      clearWorkoutInput(draft.id); noteDraft.clear({note:''}); onFinish(draft.id);
    }}>{finishing ? t('Saving workout…') : t('Finish & see results')}</Button><Button secondary disabled={finishing} onClick={() => setConfirm(false)}>{t('Keep going')}</Button>{!draft.sets.some(s => !s.skipped) && <Button secondary disabled={finishing} onClick={async () => {const result = await update(d => {delete d.drafts[client.id];}); if (result?.error) {setError(result.error); return;} warningHaptic(); clearWorkoutInput(draft.id); noteDraft.clear({note:''}); onClose();}}>{t('Discard empty workout')}</Button>}</div>{error && <p className="error" role="alert">{error}</p>}</Modal>}
  </Modal>;
}
