// "Try a workout": a skippable three-step sample of the daily loop, then a short recap.
// Everything here is sample data held in this component. It never writes to the workspace,
// starts a real timer, logs food, opens a draft, asks for a permission or sends anything.
// Only a UI preference (avalen.ui.demo.v1: skipped or completed) is kept, on an explicit
// skip or finish, so the welcome screen can offer it as a replay afterwards.
import React, { useEffect, useReducer, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check, Minus, Plus } from 'lucide-react';
import { Button, Modal } from './ui.jsx';
import { MacroRing } from './nutrition-home.jsx';
import { RecoveryBody, RecoveryLegend, RecoverySegments } from './RecoveryMap.jsx';
import { lightHaptic } from './haptics.js';
import { t } from './i18n.js';
import './sample-demo.css';

export const DEMO_KEY = 'avalen.ui.demo.v1';
let memory = null; // when storage is unavailable, remembered for this session only
export function demoStatus() {
  try { return localStorage.getItem(DEMO_KEY) || memory || 'unseen'; } catch { return memory || 'unseen'; }
}
function remember(status) {
  memory = status;
  try { localStorage.setItem(DEMO_KEY, status); } catch {}
}

const START = { kcal: 1200, p: 90, c: 120, f: 40 };
const MEAL = { kcal: 480, p: 30, c: 54, f: 16 };
const TARGET = { kcal: 2400, p: 120, c: 300, f: 80 };
// Bench press works the chest, shoulders and triceps. A fixed, illustrative projection:
// worked areas cool from hot to recovering to ready; everything else stays ready.
const WORKED = ['chest', 'shoulders', 'triceps'];
const HORIZONS = [[0, 'Now', 'hot'], [24, 'Tomorrow', 'recovering'], [48, 'In 2 days', 'ready']];
const ALL = ['chest', 'shoulders', 'biceps', 'forearms', 'core', 'quads', 'calves', 'traps', 'triceps', 'back', 'lowerBack', 'glutes', 'hamstrings'];
const statesFor = (hours) => {
  const worked = HORIZONS.find(([h]) => h === hours)[2];
  return Object.fromEntries(ALL.map((id) => [id, WORKED.includes(id) ? worked : 'ready']));
};

const initial = { step: 0, weight: 60, reps: 10, logged: null, meal: false, hours: 0, explored: false };
function reducer(state, action) {
  switch (action.type) {
    case 'weight': return state.logged ? state : { ...state, weight: Math.max(0, Math.min(500, state.weight + action.by)) };
    case 'reps': return state.logged ? state : { ...state, reps: Math.max(1, Math.min(100, state.reps + action.by)) };
    case 'log': return state.logged ? state : { ...state, logged: { weight: state.weight, reps: state.reps } };
    case 'meal': return state.meal ? state : { ...state, meal: true };
    case 'hours': return { ...state, hours: action.hours, explored: state.explored || action.hours !== 0 };
    case 'next': return { ...state, step: Math.min(3, state.step + 1) };
    case 'back': return { ...state, step: Math.max(0, state.step - 1) };
    default: return state;
  }
}
const kg = (n) => `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 })}\u00a0kg`;

export function SampleDemo({ onClose, onConnect, connectLabel }) {
  const [state, dispatch] = useReducer(reducer, initial);
  // The bottom button changes its job (Log set → Continue). A tap that arrives right after
  // the change is the same press repeated, not a new decision, so it is ignored.
  const armed = useRef(0);
  const action = state.step === 0 && !state.logged ? 'log' : state.step === 1 && !state.meal ? 'meal' : state.step < 3 ? 'next' : 'connect';
  useEffect(() => { armed.current = performance.now() + 350; }, [action, state.step]);
  function press(fn) { return () => { if (performance.now() < armed.current) return; fn(); }; }
  function finish(status, then) { remember(status); then?.(); }

  const totals = state.meal ? Object.fromEntries(Object.keys(START).map((k) => [k, START[k] + MEAL[k]])) : START;
  const horizon = HORIZONS.find(([h]) => h === state.hours);
  const recap = [
    state.logged && t('You logged set 1: Bench press {set}.', { set: `${kg(state.logged.weight)}\u00a0×\u00a0${state.logged.reps}` }),
    state.meal && t('You added a sample meal and reached the 120 g protein goal.'),
    state.explored && t('You looked at recovery {when}.', { when: t(horizon[1]).toLowerCase() }),
  ].filter(Boolean);

  const steps = [
    {
      title: t('Log one set'),
      hint: state.logged ? t('Saved. Your rest starts here.') : t('Change the weight or reps if you like, then log the set.'),
      body: <div className="demo-set">
        <div className="demo-set-head"><b>{t('Bench press')}</b><small>{t('Set 1 of 3')}</small></div>
        {state.logged ? <div className="demo-set-row is-saved" role="status"><Check size={18} aria-hidden="true"/><span><b>{t('Set 1 saved')}</b><small>{kg(state.logged.weight)} × {state.logged.reps}</small></span><span className="demo-rest">{t('Rest 90 s · sample')}</span></div>
          : <div className="demo-set-inputs">
            <div className="demo-stepper" role="group" aria-label={t('Weight (kg)')}>
              <button type="button" aria-label={t('Less weight')} onClick={() => dispatch({ type: 'weight', by: -2.5 })}><Minus size={18}/></button>
              <output aria-live="polite"><b>{state.weight.toLocaleString(undefined, { maximumFractionDigits: 1 })}</b><small>kg</small></output>
              <button type="button" aria-label={t('More weight')} onClick={() => dispatch({ type: 'weight', by: 2.5 })}><Plus size={18}/></button>
            </div>
            <div className="demo-stepper" role="group" aria-label={t('Reps')}>
              <button type="button" aria-label={t('Fewer reps')} onClick={() => dispatch({ type: 'reps', by: -1 })}><Minus size={18}/></button>
              <output aria-live="polite"><b>{state.reps}</b><small>{t('reps')}</small></output>
              <button type="button" aria-label={t('More reps')} onClick={() => dispatch({ type: 'reps', by: 1 })}><Plus size={18}/></button>
            </div>
          </div>}
      </div>,
    },
    {
      title: t('Add a sample meal'),
      hint: state.meal ? t('Protein goal reached: 120 of 120 g. {kcal} of 2,400 kcal today.', { kcal: totals.kcal.toLocaleString() }) : t('A sample meal adds 480 kcal, 30 g protein, 54 g carbs and 16 g fat.'),
      body: <div className="demo-rings home-macro-rings">
        {[['kcal', 'Calories', 'kcal', 'var(--macro-calories)'], ['p', 'Protein', 'g', 'var(--macro-protein)'], ['c', 'Carbs', 'g', 'var(--macro-carbs)'], ['f', 'Fat', 'g', 'var(--macro-fat)']].map(([key, label, unit, color]) =>
          <MacroRing key={key} identity={`demo:macro:${key}`} value={totals[key]} target={TARGET[key]} label={t(label)} unit={unit} color={color}/>)}
      </div>,
    },
    {
      title: t('Explore recovery'),
      hint: t('After the bench press: chest, shoulders and triceps are {state} {when}.', { state: t(horizon[2] === 'hot' ? 'still hot' : horizon[2] === 'recovering' ? 'recovering' : 'ready'), when: t(horizon[1]).toLowerCase() }),
      body: <div className="recovery-card demo-recovery">
        <RecoverySegments label={t('Recovery outlook')} items={HORIZONS.map(([h, label]) => [h, t(label)])} value={state.hours} onChange={(hours) => dispatch({ type: 'hours', hours })}/>
        <div className="recovery-bodies demo-bodies"><RecoveryBody side="front" states={statesFor(state.hours)}/><RecoveryBody side="back" states={statesFor(state.hours)}/></div>
        <RecoveryLegend/>
        <p className="demo-note">{t('An illustrative training estimate from sample data, not a measurement or medical advice.')}</p>
      </div>,
    },
  ];
  const current = steps[state.step];
  const primary = {
    log: [t('Log set'), () => { dispatch({ type: 'log' }); lightHaptic(); }],
    meal: [t('Add sample meal'), () => { dispatch({ type: 'meal' }); lightHaptic(); }],
    next: [state.step === 2 ? t('See what you tried') : t('Continue'), () => dispatch({ type: 'next' })],
    connect: [connectLabel || t('Connect to my coach'), () => finish('completed', onConnect)],
  }[action];

  return <Modal title={t('Try Avalen')} className="sample-demo" onClose={() => finish(state.step === 3 ? 'completed' : 'skipped', onClose)}>
    <div className="demo-head">
      {state.step > 0 ? <button type="button" className="text-link demo-back" onClick={() => dispatch({ type: 'back' })}><ArrowLeft size={16}/>{t('Back')}</button> : <span/>}
      {state.step < 3 && <span className="demo-progress">{t('{step} of {total}', { step: state.step + 1, total: 3 })}</span>}
      {state.step < 3 && <button type="button" className="text-link demo-skip" onClick={() => finish('skipped', onClose)}>{t('Skip')}</button>}
    </div>
    <span className="demo-sample-label">{t('Sample data')}</span>
    {state.step < 3 ? <section className="demo-step" key={state.step} aria-labelledby="demo-step-title">
      <h3 id="demo-step-title">{current.title}</h3>
      <p className="demo-hint" aria-live="polite">{current.hint}</p>
      {current.body}
    </section> : <section className="demo-step demo-summary" aria-labelledby="demo-step-title">
      <h3 id="demo-step-title">{recap.length ? t('What you just did') : t('Nothing tried yet')}</h3>
      {recap.length ? <ul>{recap.map((line) => <li key={line}><Check size={16} aria-hidden="true"/>{line}</li>)}</ul> : <p className="demo-hint">{t('You can come back to the sample any time from the welcome screen.')}</p>}
      <p className="demo-note">{t('Nothing from this sample is saved to your account.')}</p>
    </section>}
    <div className="demo-actions">
      <Button type="button" onClick={press(primary[1])}>{primary[0]}<ArrowRight size={18}/></Button>
      {state.step === 3 && <button type="button" className="text-link" onClick={() => finish('completed', onClose)}>{t('Close')}</button>}
    </div>
  </Modal>;
}
