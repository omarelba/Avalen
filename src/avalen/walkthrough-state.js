// Keys retain compatibility with completed walkthroughs on existing accounts.
const memory = new Set();
export function tourKey(role, data, user) {
  const actor = user?.id || (role === 'client'
    ? data.activeClientId || data.clients?.[0]?.id || data.coachless?.id
    : data.coach?.id);
  return `avalen.walkthrough.${role}.${actor || 'device'}`;
}
function read(id, kind) {
  try { return (kind === 'local' ? localStorage : sessionStorage).getItem(id) === '1' }
  catch { return false }
}
export function didFinish(id) {
  return memory.has(id) || read(id, 'local') || read(id, 'session');
}
export function rememberFinish(id) {
  memory.add(id);
  try { localStorage.setItem(id,'1') }
  catch { try { sessionStorage.setItem(id,'1') } catch { /* In-memory receipt still works. */ } }
}
