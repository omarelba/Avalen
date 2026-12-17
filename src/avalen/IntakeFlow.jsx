import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, FileText, Minus, Plus } from "lucide-react";
import { useApp } from "./context.js";
import { MotionDetails } from "./motion.jsx";
import { shortDate, uid } from "./store.js";
import { Button, Notice } from "./ui.jsx";
import { useWorkspaceSave } from "./workspace-save.js";
import { RulerPicker } from "./RulerPicker.jsx";
import { IntakePdfButton } from "./IntakePdf.jsx";
import { lightHaptic, successHaptic, tickHaptic } from "./haptics.js";
import { useHoldRepeat } from "./hold-repeat.js";
import "./intake.css";

import { asWritten, t } from './i18n.js';

// Eight short steps, one question per screen. The health question is a safety prompt for
// the coach, not a medical screen: a yes is flagged for review and never blocks the client.
// Weight is stored in kg and height in cm whatever unit the client chose to see.
export const GOALS = ["Build muscle", "Lose fat", "Get stronger", "Body recomposition", "Athletic performance"];
export const EXPERIENCE = ["Just starting", "Under a year", "1–3 years", "3+ years"];
export const DAYS = ["2", "3", "4", "5", "6"];
export const LENGTHS = ["30 min", "45 min", "60 min", "75+ min"];
export const PLACES = ["Full gym", "Home gym", "Minimal / Bodyweight", "Both"];
export const EQUIPMENT = ["Dumbbells", "Barbell", "Bench", "Bands", "Kettlebell", "Pull-up bar"];
export const INJURIES = ["None", "Shoulder", "Lower back", "Knee", "Hip", "Wrist / Elbow", "Other"];
export const FOOD = ["No restrictions", "High protein", "Halal", "Vegetarian", "Dairy-free", "Nut allergy", "Gluten-free"];
const STEPS = ["goal", "weight", "body", "experience", "schedule", "place", "health", "food"];

const lb = (kg) => Math.round(kg * 2.20462 * 10) / 10;
const kgFrom = (pounds) => Math.round((pounds / 2.20462) * 10) / 10;
const ftIn = (cm) => { const inches = Math.round(cm / 2.54); return `${Math.floor(inches / 12)}′ ${inches % 12}″`; };
export const formatWeight = (kg, unit = 'kg') => unit === 'lb' ? `${Math.round(kg * 2.20462)} lb` : `${kg} kg`;
export const formatHeight = (cm, unit = 'cm') => unit === 'ft' ? ftIn(cm) : `${cm} cm`;

// The answers as label/value rows, for the coach's card, the chat card and the PDF.
// Older intakes (before December 2026) used free-text food and notes; they still read.
export function intakeRows(answers = {}) {
  const tr = (v) => (v == null || v === "" ? v : t(String(v)));
  const list = (v) => (Array.isArray(v) ? v.map(tr).join(t(", ")) : tr(v));
  const rows = [
    ["Goal", tr(answers.goal)],
    ["Weight", answers.weightKg ? formatWeight(answers.weightKg, answers.weightUnit) : null],
    ["Height", answers.heightCm ? formatHeight(answers.heightCm, answers.heightUnit) : null],
    ["Age", answers.age],
    ["Experience", tr(answers.experience)],
    ["Days a week", answers.days],
    ["Session length", tr(answers.length)],
    ["Where", tr(answers.place)],
    ["Equipment", list(answers.equipment)],
    ["Injuries", answers.injuries?.length ? `${list(answers.injuries)}${answers.injuryNote ? ` · ${answers.injuryNote}` : ""}` : null],
    ["Health check", tr(answers.health)],
    ["Food", list(answers.food)],
    ["Food notes", answers.foodNote],
    ["Notes", answers.notes],
  ];
  return rows.filter(([, value]) => value != null && value !== "");
}

// "Build muscle · 78.5 kg · 4 days/wk · Home gym"
export function intakeSummary(answers = {}) {
  return [answers.goal && t(answers.goal), answers.weightKg && formatWeight(answers.weightKg, answers.weightUnit), answers.days && t('{days} days/wk', { days: answers.days }), answers.place && t(answers.place)].filter(Boolean).join(' · ');
}

function Choices({ options, value, multi = false, columns, onPick, label }) {
  return <div className={`intake-options ${columns ? 'is-grid' : ''}`} style={{ '--columns': columns }} role="group" aria-label={label}>
    {options.map((option, index) => {
      const on = multi ? (value || []).includes(option) : value === option;
      return <button type="button" key={option} style={{ "--i": index }} className={on ? "is-on" : ""} aria-pressed={on} onClick={() => onPick(option)}>
        <span>{t(option)}</span>
        {on && <svg className="intake-tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      </button>;
    })}
  </div>;
}

function Pills({ options, value, onPick, label }) {
  return <div className="intake-pills" role="radiogroup" aria-label={label} style={{ '--count': options.length }}>
    {options.map((option) => <button type="button" role="radio" key={option} aria-checked={value === option} onClick={() => onPick(option)}>{t(option)}</button>)}
  </div>;
}

function HoldStep({ label, disabled, onStep, children }) {
  const hold = useHoldRepeat(onStep, disabled);
  return <button type="button" aria-label={label} disabled={disabled} {...hold}>{children}</button>;
}
function AgeStepper({ value, onChange }) {
  const current = Number(value) || 30;
  // One step; returns false at the limits so a held button stops repeating.
  const set = (next) => { const v = Math.max(13, Math.min(90, next)); if (value && v === current) return false; tickHaptic(); onChange(v); return v > 13 && v < 90; };
  return <div className="intake-age">
    <span className="intake-field-label">{t('Age')}</span>
    <div className="intake-age-control">
      <HoldStep label={t('Younger')} disabled={value === 13} onStep={() => set(current - 1)}><Minus size={20} /></HoldStep>
      <input type="number" inputMode="numeric" min="13" max="90" aria-label={t('Age')} placeholder="30" value={value || ''} onChange={(e) => onChange(e.target.value === '' ? '' : Math.max(13, Math.min(90, Number(e.target.value))))} />
      <HoldStep label={t('Older')} disabled={value === 90} onStep={() => set(current + 1)}><Plus size={20} /></HoldStep>
    </div>
  </div>;
}

export function IntakeFlow({ onClose, handoff = false }) {
  const { data, client } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [step, setStep] = useState(0), [direction, setDirection] = useState(1), [sent, setSent] = useState(null);
  const [answers, setAnswers] = useState({ injuries: [], equipment: [], food: [], weightUnit: 'kg', heightUnit: 'cm' });
  const advancing = useRef(false);
  // The first question arrives with the screen; only later steps slide in (one animation per change).
  const moved = useRef(false);
  const coach = asWritten(data.coach.name.split(" ")[0]);
  const id = STEPS[step], last = step === STEPS.length - 1;
  const set = (patch) => setAnswers((current) => ({ ...current, ...patch }));
  useEffect(() => () => { advancing.current = false; }, []);
  function go(next) { moved.current = true; setDirection(next > step ? 1 : -1); setStep(Math.max(0, Math.min(STEPS.length - 1, next))); }
  // Single choices flash their tick, then move on by themselves.
  function chooseAndAdvance(key, value) {
    if (advancing.current) return;
    set({ [key]: value }); tickHaptic();
    advancing.current = true;
    setTimeout(() => { advancing.current = false; go(step + 1); }, 260);
  }
  const toggle = (key, value, none) => setAnswers((current) => {
    tickHaptic();
    const list = current[key] || [];
    if (value === none) return { ...current, [key]: list.includes(none) ? [] : [none] };
    const rest = list.filter((item) => item !== none);
    return { ...current, [key]: rest.includes(value) ? rest.filter((item) => item !== value) : [...rest, value] };
  });
  const needsGear = answers.place === 'Home gym' || answers.place === 'Minimal / Bodyweight';
  const injured = answers.injuries.some((item) => item !== 'None');
  const ready = {
    goal: Boolean(answers.goal), weight: true, body: true, experience: Boolean(answers.experience),
    schedule: Boolean(answers.days && answers.length), place: Boolean(answers.place),
    health: answers.injuries.length > 0 && Boolean(answers.health), food: true,
  }[id];
  async function send() {
    const at = new Date().toISOString();
    const stored = { ...answers, equipment: needsGear ? answers.equipment : [] };
    const flagged = stored.health === "Yes";
    const ok = await save((d) => {
      d.clients.find((row) => row.id === client.id).intake = { answers: stored, flagged, submittedAt: at, reviewedAt: null };
      // A structured card in the coach chat (with its PDF), instead of a wall of text.
      d.messages.push({ id: uid(), clientId: client.id, from: "client", read: false, at, kind: "intake", intake: { answers: stored, flagged, submittedAt: at }, text: "My intake is in." });
    });
    if (ok) { successHaptic(); setSent({ answers: stored, flagged, submittedAt: at }); }
  }
  if (sent) return (
    <section className="intake-flow is-sent" role="dialog" aria-modal="true" aria-label={t('Intake sent')}>
      <svg className="summary-mark intake-sent-check" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" pathLength="1" /><path pathLength="1" d="M21 33.5l7.5 7.5L44 25" /></svg>
      <h1>{t('Sent to {coach}.', { coach })}</h1>
      <p>{t('{coach} will read this before shaping your plan.', { coach })}</p>
      {intakeSummary(sent.answers) && <span className="intake-summary-pill">{intakeSummary(sent.answers)}</span>}
      <IntakePdfButton intake={sent} client={client} />
      <Button onClick={onClose}>{t('Let’s go')} <ArrowRight size={18} /></Button>
    </section>
  );
  const unitWeight = answers.weightUnit, unitHeight = answers.heightUnit;
  return (
    <section className={`intake-flow ${handoff ? 'is-handoff' : ''}`} role="dialog" aria-modal="true" aria-label={t('Tell your coach about you')}>
      <header>
        <button type="button" className="intake-back" aria-label={t('Previous question')} disabled={step === 0} onClick={() => go(step - 1)}><ArrowLeft size={20} /></button>
        <span className="intake-count">{step + 1} {t('of')} {STEPS.length}</span>
        <button type="button" className="intake-skip" onClick={onClose}>{t('Skip for now')}</button>
      </header>
      <div className="intake-progress" aria-hidden="true"><i style={{ transform: `scaleX(${(step + 1) / STEPS.length})` }} /></div>
      <div className={`intake-step ${moved.current ? 'is-moving' : ''}`} key={step} style={{ "--from": `${direction * 28}px` }}>
        {id === 'goal' && <><h1>{t('What’s your main goal?')}</h1><Choices label={t('Main goal')} options={GOALS} value={answers.goal} onPick={(v) => chooseAndAdvance('goal', v)} /></>}

        {id === 'weight' && <><h1>{t('What do you weigh today?')}</h1>
          <RulerPicker title={t('Weight')} value={answers.weightKg ? (unitWeight === 'lb' ? lb(answers.weightKg) : answers.weightKg) : ''}
            min={unitWeight === 'lb' ? 66 : 30} max={unitWeight === 'lb' ? 550 : 250} step={unitWeight === 'lb' ? 1 : 0.5} major={unitWeight === 'lb' ? 5 : 10} label={unitWeight === 'lb' ? 10 : 5} decimals={1}
            rest={unitWeight === 'lb' ? 160 : 72} unit={unitWeight} units={['kg', 'lb']} onUnit={(u) => set({ weightUnit: u })}
            format={(n) => (unitWeight === 'lb' ? String(Math.round(n)) : n.toFixed(1))}
            onChange={(v) => set({ weightKg: unitWeight === 'lb' ? kgFrom(v) : Math.round(v * 10) / 10 })} />
          <p className="intake-hint">{t('Swipe the ruler or tap the number to type. Only your coach sees this.')}</p></>}

        {id === 'body' && <><h1>{t('Your height and age')}</h1>
          <RulerPicker title={t('Height')} value={answers.heightCm ? (unitHeight === 'ft' ? Math.round(answers.heightCm / 2.54) : answers.heightCm) : ''}
            min={unitHeight === 'ft' ? 48 : 120} max={unitHeight === 'ft' ? 90 : 230} step={1} major={unitHeight === 'ft' ? 6 : 5} label={unitHeight === 'ft' ? 12 : 10}
            rest={unitHeight === 'ft' ? 67 : 172} unit={unitHeight === 'ft' ? 'ft·in' : 'cm'} units={['cm', 'ft·in']} onUnit={(u) => set({ heightUnit: u === 'cm' ? 'cm' : 'ft' })}
            format={(n, tick) => (unitHeight === 'ft' ? (tick ? `${Math.round(n / 12)}′` : `${Math.floor(n / 12)}′ ${Math.round(n % 12)}″`) : String(Math.round(n)))}
            onChange={(v) => set({ heightCm: unitHeight === 'ft' ? Math.round(v * 2.54) : Math.round(v) })} />
          <AgeStepper value={answers.age} onChange={(age) => set({ age })} /></>}

        {id === 'experience' && <><h1>{t('How long have you been training?')}</h1><Choices label={t('Training experience')} options={EXPERIENCE} value={answers.experience} onPick={(v) => chooseAndAdvance('experience', v)} /></>}

        {id === 'schedule' && <><h1>{t('How often, and for how long?')}</h1>
          <span className="intake-field-label">{t('Days a week')}</span>
          <Pills label={t('Days a week')} options={DAYS} value={answers.days} onPick={(v) => { tickHaptic(); set({ days: v }); }} />
          <span className="intake-field-label">{t('Session length')}</span>
          <Pills label={t('Session length')} options={LENGTHS} value={answers.length} onPick={(v) => { tickHaptic(); set({ length: v }); }} /></>}

        {id === 'place' && <><h1>{t('Where will you train?')}</h1>
          <Choices label={t('Training environment')} options={PLACES} value={answers.place} onPick={(v) => { tickHaptic(); set({ place: v }); }} />
          {needsGear && <div className="intake-reveal"><span className="intake-field-label">{t('What do you have?')}</span><div className="intake-chips">{EQUIPMENT.map((item) => <button type="button" key={item} aria-pressed={answers.equipment.includes(item)} onClick={() => toggle('equipment', item)}>{t(item)}</button>)}</div></div>}</>}

        {id === 'health' && <><h1>{t('Any injuries or areas to protect?')}</h1>
          <Choices label={t('Injuries')} options={INJURIES} value={answers.injuries} multi columns={2} onPick={(v) => toggle('injuries', v, 'None')} />
          <div className="intake-health">
            <span>{t('Has a doctor told you to limit exercise, or do you get chest pain or dizziness when active?')}</span>
            <Pills label={t('Health check')} options={['No', 'Yes']} value={answers.health} onPick={(v) => { tickHaptic(); set({ health: v }); }} />
          </div>
          {(injured || answers.health === 'Yes') && <textarea className="intake-reveal" aria-label={t('Tell your coach more')} maxLength={500} placeholder={t('Tell your coach more (optional)')} value={answers.injuryNote || ""} onChange={(event) => set({ injuryNote: event.target.value })} />}
          {answers.health === "Yes" && <Notice>{t('Thanks for telling us. {coach} will see this first. Please check with your doctor before you start training.', { coach })}</Notice>}</>}

        {id === 'food' && <><h1>{t('How do you like to eat?')}</h1>
          <div className="intake-chips">{FOOD.map((item) => <button type="button" key={item} aria-pressed={answers.food.includes(item)} onClick={() => toggle('food', item, 'No restrictions')}>{t(item)}</button>)}</div>
          <textarea aria-label={t('A note for your coach')} maxLength={1000} placeholder={t('Anything else your coach should know? Your schedule, what has worked before… (optional)')} value={answers.notes || ""} onChange={(event) => set({ notes: event.target.value })} /></>}

        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {!['goal', 'experience'].includes(id) && <div className="intake-actions">
        {last
          ? <Button disabled={saving} onClick={send}>{saving ? t('Sending…') : t('Send to {coach}', { coach })} <ArrowRight size={18} /></Button>
          : <Button disabled={!ready} onClick={() => { lightHaptic(); go(step + 1); }}>{t('Continue')} <ArrowRight size={18} /></Button>}
        {['weight', 'body'].includes(id) && <button type="button" className="intake-skip-step" onClick={() => go(step + 1)}>{t('Prefer not to say')}</button>}
      </div>}
    </section>
  );
}

export function IntakeCard({ client }) {
  const { save, saving, error } = useWorkspaceSave();
  const intake = client.intake;
  if (!intake) return null;
  const rows = <dl className="intake-answers">{intakeRows(intake.answers).map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>;
  if (intake.reviewedAt) return <MotionDetails className="nutrition-updates"><summary><span>{t('Intake answers')}<small>{t('Sent {shortDate}', { shortDate: shortDate(intake.submittedAt.slice(0, 10)) })}</small></span><ChevronRight size={18} /></summary>{rows}<IntakePdfButton intake={intake} client={client} /></MotionDetails>;
  return (
    <section className={`card intake-card ${intake.flagged ? "is-flagged" : ""}`}>
      <h2>{t('New client intake')}</h2>
      {intake.flagged && <p className="intake-flag">{t('Health answer needs a look before training starts.')}</p>}
      {rows}
      <IntakePdfButton intake={intake} client={client} />
      {error && <p className="error" role="alert">{error}</p>}
      <Button small disabled={saving} onClick={() => save((d) => { d.clients.find((row) => row.id === client.id).intake.reviewedAt = new Date().toISOString(); })}>{saving ? t('Saving…') : t('Mark reviewed')}</Button>
    </section>
  );
}
