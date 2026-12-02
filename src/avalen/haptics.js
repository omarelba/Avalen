// Haptic feedback in the iPhone app (DR-12, the polish pass and Phase 5). Every haptic in
// Avalen goes through one semantic map, so the same kind of moment always feels the same:
//
//   select   choosing a tab, segment, chip or option          selection tick
//   step     each step of a ruler, wheel, stepper or slider    selection tick (throttled)
//   scrub    moving across points on a chart                   selection tick (throttled)
//   log      a set, meal, habit or water is recorded           light impact
//   like     a post is liked or a reaction is added            light impact
//   confirm  a firm, deliberate action (lock, pin, send)       medium impact
//   success  something is saved, sent or finished             success notification
//   record   a personal record                                 success notification
//   warning  deleting, discarding, a blocked action            warning notification
//
// Haptics that confirm a change are called only after the change is saved. The plugin
// loads only inside the app; in a browser these do nothing. iOS skips them when the
// phone's system haptics are off.
import { inNativeApp } from './features.js';

let plugin = null;
async function load() {
  if (!inNativeApp()) return null;
  try { plugin ||= await import('@capacitor/haptics'); return plugin; } catch { return null; }
}
const run = (fn) => { load().then((p) => p && fn(p)).catch(() => {}); };

const KINDS = {
  tick: () => run(async ({ Haptics }) => { await Haptics.selectionStart(); await Haptics.selectionChanged(); await Haptics.selectionEnd(); }),
  light: () => run(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })),
  medium: () => run(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Medium })),
  success: () => run(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })),
  warning: () => run(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Warning })),
};
export const HAPTICS = {
  select: 'tick', step: 'tick', scrub: 'tick',
  log: 'light', like: 'light',
  confirm: 'medium',
  success: 'success', record: 'success',
  warning: 'warning',
};
// Fast, repeated moments (dragging a ruler or a chart) are spaced so they feel like detents
// rather than a buzz.
const SPACED = { step: 28, scrub: 45 };
const last = {};

export function haptic(moment) {
  const kind = HAPTICS[moment];
  if (!kind) return;
  const gap = SPACED[moment];
  if (gap) {
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (now - (last[moment] || 0) < gap) return;
    last[moment] = now;
  }
  KINDS[kind]();
}

// The names used across the app, each a moment in the map above.
export const tickHaptic = () => haptic('select');
export const lightHaptic = () => haptic('log');
export const mediumHaptic = () => haptic('confirm');
export const successHaptic = () => haptic('success');
export const warningHaptic = () => haptic('warning');
export const setLoggedHaptic = lightHaptic;
export const workoutFinishedHaptic = successHaptic;
