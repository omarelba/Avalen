// A horizontal ruler, like a tape measure: swipe to set weight or height. Minor ticks give a
// light selection haptic, every fifth a firmer tap. Tap the big number to type an exact value.
// Nothing is chosen until the person scrolls, uses the arrow keys or types.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptic, lightHaptic, tickHaptic } from './haptics.js';
import { t } from './i18n.js';
import { DECIMAL_INPUT, typedDecimal } from './decimal.js';

const GAP = 10; // px between ticks

export function RulerPicker({ value, onChange, min, max, step = 1, major = 5, label = 5 * step * 2, rest, unit, units, onUnit, format = (n) => String(n), title, decimals = 0, bare = false }) {
  const ref = useRef(null), settle = useRef(null), quietUntil = useRef(0), steerUntil = useRef(0);
  const count = Math.round((max - min) / step);
  const has = value !== '' && value != null && Number.isFinite(Number(value));
  const indexOf = (v) => Math.max(0, Math.min(count, Math.round((Number(v) - min) / step)));
  const shown = has ? indexOf(value) : indexOf(rest ?? (min + max) / 2);
  const [live, setLive] = useState(shown), liveRef = useRef(shown);
  const [typing, setTyping] = useState(false), [draft, setDraft] = useState('');
  const valueAt = (i) => Math.round((min + i * step) * 1000) / 1000;
  const place = (i) => { const el = ref.current; if (!el || !el.clientWidth) return; quietUntil.current = performance.now() + 220; el.scrollLeft = i * GAP; };
  useLayoutEffect(() => { liveRef.current = shown; setLive(shown); place(shown); }, [shown, min, max, step]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => { if (Math.round(el.scrollLeft / GAP) !== liveRef.current) place(liveRef.current); });
    observer.observe(el);
    return () => { observer.disconnect(); clearTimeout(settle.current); };
  }, []);
  function onScroll() {
    if (performance.now() < steerUntil.current) return; // a key nudge is animating to its target
    const el = ref.current;
    const i = Math.max(0, Math.min(count, Math.round(el.scrollLeft / GAP)));
    const quiet = performance.now() < quietUntil.current;
    if (i !== liveRef.current) {
      liveRef.current = i; setLive(i);
      if (!quiet) if (Math.round(valueAt(i) / step) % major === 0) lightHaptic(); else haptic('step');
    }
    if (quiet) return;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => onChange(valueAt(i)), 90);
  }
  function nudge(delta) {
    const i = Math.max(0, Math.min(count, liveRef.current + delta));
    liveRef.current = i; setLive(i); clearTimeout(settle.current);
    steerUntil.current = performance.now() + 450;
    ref.current?.scrollTo({ left: i * GAP, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    tickHaptic();
    onChange(valueAt(i));
  }
  function commitTyped() {
    setTyping(false);
    const n = Number(String(draft).replace(',', '.'));
    if (draft === '' || !Number.isFinite(n)) return;
    const clamped = Math.min(max, Math.max(min, n));
    onChange(Math.round(clamped * 10 ** decimals) / 10 ** decimals);
  }
  const ticks = [];
  for (let i = 0; i <= count; i++) {
    const v = valueAt(i), units5 = Math.round(v / step);
    const isLabel = Math.abs(v / label - Math.round(v / label)) < 1e-6;
    ticks.push(<i key={i} className={isLabel ? 'is-label' : units5 % major === 0 ? 'is-major' : ''} data-label={isLabel ? format(v, true) : undefined} />);
  }
  const display = has ? format(Number(value)) : format(valueAt(live));
  return <div className={`ruler-picker ${has ? 'has-value' : ''} ${bare ? 'is-bare' : ''}`}>
    {!bare && <div className="ruler-readout">
      {typing
        ? <input autoFocus className="ruler-type" {...DECIMAL_INPUT} aria-label={title} value={draft} onChange={(e) => setDraft(typedDecimal(e.target.value))} onBlur={commitTyped} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitTyped(); } }} />
        : <button type="button" className="ruler-value" aria-label={t('{title}: {value}. Tap to type a number', { title, value: has ? `${display} ${unit}` : t('not set') })} onClick={() => { setDraft(has ? String(value) : ''); setTyping(true); }}><b>{display}</b><span>{unit}</span></button>}
      {units && <div className="ruler-units" role="group" aria-label={t('Units')}>{units.map((u) => <button type="button" key={u} aria-pressed={u === unit} onClick={() => { if (u !== unit) { tickHaptic(); onUnit(u); } }}>{u}</button>)}</div>}
    </div>}
    <div className="ruler-track">
      <div className="ruler-needle" aria-hidden="true" />
      <div className="ruler-scroll" ref={ref} dir="ltr" onScroll={onScroll} role="slider" tabIndex={0} aria-label={title}
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={valueAt(live)} aria-valuetext={`${display} ${unit}`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); nudge(1); }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); nudge(-1); }
          if (e.key === 'PageUp') { e.preventDefault(); nudge(major * 2); }
          if (e.key === 'PageDown') { e.preventDefault(); nudge(-major * 2); }
        }}>
        <div className="ruler-ticks" style={{ '--gap': `${GAP}px` }}>{ticks}</div>
      </div>
    </div>
  </div>;
}
