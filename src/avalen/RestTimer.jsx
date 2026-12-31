import React, { useEffect, useRef, useState } from "react";
import { Check, Pause, Play, Timer } from "lucide-react";
import { restState } from "./rest-timer.js";

import { t } from './i18n.js';
import { lightHaptic } from './haptics.js';
// The same deadline powers both the full dial and the compact video overlay.
export function RestTimer({ busy = false, compact = false, onExpand, draft, onAction, onNext, nextLabel, nextAction = t('Next set') }) {
  const [, setNow] = useState(Date.now);
  const previous = useRef(null);
  const { remaining, progress, phase } = restState(draft, Date.now());
  const [announcement, announce] = useState("");
  useEffect(() => {
    if (phase !== "running") return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [phase, draft.restUntil]);
  useEffect(() => {
    if (previous.current === "running" && phase === "complete") {
      announce(t('Rest complete. {next}', { next: nextLabel || t('Ready for your next set') }));
      if (document.visibilityState !== 'hidden') lightHaptic();
    }
    previous.current = phase;
  }, [phase, nextLabel]);
  useEffect(() => {
    if (phase !== 'complete') announce('');
  }, [phase]);
  const seconds = Math.ceil(remaining / 1000);
  const done = phase === "complete";
  const clock=`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2,'0')}`;
  // Restore the exercise automatically. The receipt never submits a set.
  if(done) return <>
    <button type="button" className="compact-rest rest-next" disabled={busy}
      aria-label={t('Rest complete. {next}', {next:nextAction})} onClick={onNext}>
      <Check size={16} aria-hidden="true"/>{t('Rest done')}
    </button>
    <span className="sr-only" role="status">{announcement}</span>
  </>;
  if(compact) return <button type="button" className="compact-rest" onClick={onExpand} aria-label={t('Rest timer')}>
    <Timer size={15}/><bdi role="timer" dir="ltr">{clock}</bdi>
  </button>;
  return (
    <section className={`logger-rest rest-${phase}`} aria-label={t('Rest timer')}>
      <div className="rest-orbit">
        <svg aria-hidden="true" viewBox="0 0 64 64">
          <circle className="rest-track" cx="32" cy="32" r="28" />
          <circle
            className="rest-progress"
            cx="32"
            cy="32"
            r="28"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={1 - progress}
            transform="rotate(-90 32 32)"
          />
        </svg>
        <div className="rest-copy">
          <b role="timer" aria-label={t('Rest remaining')}><bdi dir="ltr">{clock}</bdi></b>
          <span>{phase==='paused'?t('Paused'):t('Rest')}</span>
        </div>
      </div>
      <div className="rest-side">
        <span className="rest-label">{nextLabel}</span>
        <div className="rest-controls">
          <button type="button" disabled={busy} aria-label={phase === "paused" ? t('Resume rest') : t('Pause rest')} onClick={() => { onAction(phase === "paused" ? "resume" : "pause"); }}>
            {phase === "paused" ? <Play size={17} /> : <Pause size={17} />}
          </button>
          <button type="button" disabled={busy} onClick={() => { onAction("extend"); }}>{t('+30s')}</button>
          <button type="button" disabled={busy} onClick={() => { onAction("skip"); }}>{t('Skip rest')}</button>
        </div>
      </div>
      <span className="sr-only" role="status">{announcement}</span>
    </section>
  );
}
