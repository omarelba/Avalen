// Product analytics events (UX overhaul Phase 4.3). No analytics service is configured,
// so nothing is sent anywhere: each event is only announced inside the page as an
// `avalen:analytics` event, ready for an integration to listen to once one is chosen.
// Never include names, emails, phone numbers or codes in an event.
export const EVENTS = ['signup_started', 'coach_code_valid', 'coach_code_invalid', 'signup_completed', 'signin_completed'];

export function track(name, props = {}) {
  if (!EVENTS.includes(name)) return;
  try { window.dispatchEvent(new CustomEvent('avalen:analytics', { detail: { name, props, at: Date.now() } })); } catch {}
}
