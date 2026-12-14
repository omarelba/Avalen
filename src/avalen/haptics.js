// Haptic feedback in the iPhone app. Every haptic in Avalen goes through one semantic map,
// so the same kind of moment always feels the same. The seven tokens (UX overhaul Phase 2):
//
//   tap        any control is pressed (installTapHaptics)        selection tick
//   select     choosing a tab, segment, chip or option          selection tick
//   toggle     a switch or checkbox changes                     light impact
//   success    something is saved, sent or finished            success notification
//   warning    deleting, discarding, a blocked action          warning notification
//   error      a form can't be sent, a save failed             error notification
//   celebrate  a milestone or personal record                  success, then three soft taps
//
// Older names stay as aliases of these: step and scrub (a ruler, wheel or chart, throttled)
// are select; log and like are toggle-strength light impacts; confirm is a medium impact;
// record is celebrate.
//
// Haptics that confirm a change are called only after the change is saved. The plugin is
// loaded at launch inside the app; in a browser every call silently does nothing. They can be
// turned off in Settings (on by default, and on before anyone signs in); iOS also skips them
// when the phone's system haptics are off.
import { inNativeApp } from './features.js';

let plugin = null, loading = null;
function load() {
  if (!inNativeApp()) return Promise.resolve(null);
  if (plugin) return Promise.resolve(plugin);
  loading ||= import('@capacitor/haptics').then((p) => (plugin = p)).catch(() => { loading = null; return null; });
  return loading;
}
// Once loaded, a haptic is sent in the same task as the tap; until then it waits for the load.
const run = (fn) => {
  if (plugin) { try { Promise.resolve(fn(plugin)).catch(() => {}); } catch { /* ignore */ } return; }
  load().then((p) => p && fn(p)).catch(() => {});
};

const KINDS = {
  tick: () => run(async ({ Haptics }) => { await Haptics.selectionStart(); await Haptics.selectionChanged(); await Haptics.selectionEnd(); }),
  light: () => run(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })),
  medium: () => run(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Medium })),
  success: () => run(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })),
  warning: () => run(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Warning })),
  error: () => run(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Error })),
  celebrate: () => {
    KINDS.success();
    [180, 360, 540].forEach((ms) => setTimeout(KINDS.light, ms));
  },
};
export const HAPTICS = {
  tap: 'tick', select: 'tick', toggle: 'light',
  success: 'success', warning: 'warning', error: 'error', celebrate: 'celebrate',
  // aliases
  step: 'tick', scrub: 'tick', log: 'light', like: 'light', confirm: 'medium', record: 'celebrate',
};

// The Settings switch. A device preference (it's about this phone), read before sign-in.
const PREF = 'avalen.haptics';
export function hapticsEnabled() {
  try { return globalThis.localStorage?.getItem(PREF) !== 'off'; } catch { return true; }
}
export function setHapticsEnabled(on) {
  try { on ? localStorage.removeItem(PREF) : localStorage.setItem(PREF, 'off'); } catch { /* private mode */ }
  if (on) haptic('toggle');
}
// Fast, repeated moments (dragging a ruler or a chart) are spaced so they feel like detents
// rather than a buzz.
const SPACED = { step: 28, scrub: 45 };
const last = {};

let lastTap = 0;
export function haptic(moment) {
  const kind = HAPTICS[moment];
  if (!kind || !inNativeApp() || !hapticsEnabled()) return;
  // A control's own selection tick right after the global tap tick would be felt twice.
  if (kind === 'tick' && moment !== 'tap' && moment !== 'step' && moment !== 'scrub' && now() - lastTap < 120) return;
  const gap = SPACED[moment];
  if (gap) {
    const at = now();
    if (at - (last[moment] || 0) < gap) return;
    last[moment] = at;
  }
  if (moment === 'tap') lastTap = now();
  KINDS[kind]();
}
const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

// Every control gives a light tap when pressed, from the moment the app opens: the welcome
// screen, sign-up and sign-in included, before anyone is signed in. Installed once at launch
// (main.jsx) as one listener on the document, so no screen can forget it. Controls that confirm
// a saved change still add their own success haptic after the save. In a browser this is a
// no-op. A control can opt out with data-haptic="off" (for example one that fires its own).
const PRESSABLE = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="menuitem"], [role="option"], summary, label, input[type="checkbox"], input[type="radio"], select';
export function installTapHaptics(root = globalThis.document) {
  if (!root || !inNativeApp() || root.__avalenTapHaptics) return;
  root.__avalenTapHaptics = true;
  load(); // warm the plugin so the first tap after launch is felt
  root.addEventListener('click', (event) => {
    const target = event.target?.closest?.(PRESSABLE);
    if (!target || target.closest('[data-haptic="off"]')) return;
    if (target.disabled || target.getAttribute('aria-disabled') === 'true') return;
    // A label's click is re-sent to its input; count the tap once.
    if (event.detail === 0 && target.matches('input') && target.closest('label')) return;
    if (target.matches('input[type="checkbox"], [role="switch"]') || target.control?.matches?.('input[type="checkbox"]')) { haptic('toggle'); return; }
    // A label around a text field (every Field) only moves the cursor: no tap for that.
    if (target.tagName === 'LABEL') {
      const control = target.control;
      if (!control || !control.matches('input[type="checkbox"], input[type="radio"], input[type="file"]')) return;
    }
    haptic('tap');
  }, { capture: true, passive: true });
}

// The names used across the app, each a moment in the map above.
export const tickHaptic = () => haptic('select');
export const lightHaptic = () => haptic('log');
export const mediumHaptic = () => haptic('confirm');
export const successHaptic = () => haptic('success');
export const warningHaptic = () => haptic('warning');
export const errorHaptic = () => haptic('error');
export const celebrateHaptic = () => haptic('celebrate');
export const setLoggedHaptic = lightHaptic;
export const workoutFinishedHaptic = successHaptic;
