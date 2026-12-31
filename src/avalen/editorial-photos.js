// Local, people-free photography. See docs/EDITORIAL_PHOTOS.md for sources.
// Keep the sequence stable throughout an action, including details and Back.
export const collections = {
  strength: ['pairs', 'iron', 'steel', 'rack', 'grip', 'bar', 'row', 'plates'],
  'lower-strength': ['rack', 'bar', 'slate', 'iron', 'plates'],
  conditioning: ['bikes', 'lanes', 'floor', 'run', 'bells'],
  movement: ['studio', 'mat', 'quiet'],
  recovery: ['quiet', 'studio', 'mat'],
};
export function photoGroup(day) {
  if (!day) return 'recovery';
  const title = [day.category, day.name].join(' ').toLowerCase();
  if (/recovery|rest day|استشفاء|راحة/.test(title)) return 'recovery';
  if (/movement|pilates|yoga|mobility|stretch|يوغا|يوجا|مرونة|إطالة/.test(title)) return 'movement';
  if (/conditioning|cardio|running|cycling|sprint|hiit|hyrox|rowing|كارديو|جري|لياقة|دراجات/.test(title)) return 'conditioning';
  if (/lower|legs? day|squat|glute|سفلي|أرجل|رجلين/.test(title)) return 'lower-strength';
  if (/upper|push|pull|علوي/.test(title)) return 'strength';
  const exercises = day.exercises || [];
  return exercises.length && exercises.filter(x => /legs|hamstrings|quads|glutes|calves|أرجل|سمانة/i.test(x.group || '')).length >= exercises.length / 2
    ? 'lower-strength' : 'strength';
}
export function coverPath(group, visit, offset = 0) {
  const pool = collections[group] || collections.strength;
  return '/editorial/' + pool[(visit + offset) % pool.length] + '.webp';
}
const key = 'avalen.ui.editorialVisit.v1';
export function nextVisit(storage) {
  try {
    const value = Number(storage.getItem(key));
    const index = Number.isSafeInteger(value) && value >= 0 && value < 1e9 ? value : 0;
    storage.setItem(key, String(index + 1));
    return index;
  } catch { return 0; }
}
let visit = 0;
if (typeof window !== 'undefined') {
  try { visit = nextVisit(window.localStorage); } catch { /* Storage unavailable. */ }
}
export function nextEditorialVisit() {
  visit += 1;
  try { window.localStorage.setItem(key, String(visit + 1)); } catch { /* In-memory rotation still works. */ }
}
export function editorialPhoto(day, date, today) {
  // Different scheduled dates get distinct offsets, even within one programme.
  const delta = date && today ? Math.round((Date.parse(date) - Date.parse(today)) / 86400000) : 0;
  const group = photoGroup(day);
  const count = collections[group].length;
  const offset = Number.isFinite(delta) && delta ? 1 + ((Math.abs(delta) - 1) % (count - 1)) : 0;
  return coverPath(group, visit, offset);
}

// Decorative thumbnails only. Explicitly opening an exercise still reveals
// the actual coach video or movement reference, never an equipment photo.
export function equipmentPhoto(exercise) {
  const name = String(exercise?.name || '').toLowerCase();
  if (/kettlebell|كيتل/.test(name)) return '/editorial/bells.webp';
  if (/squat|press|سكوات|ضغط/.test(name) && !name.includes('dumbbell')) return '/editorial/rack.webp';
  if (/deadlift|barbell|رفعة/.test(name)) return '/editorial/bar.webp';
  if (/dumbbell|دمبل/.test(name)) return '/editorial/pairs.webp';
  if (/run|sprint|جري/.test(name)) return '/editorial/lanes.webp';
  if (/bike|cycle|دراجة/.test(name)) return '/editorial/bikes.webp';
  if (/yoga|stretch|plank|mobility|إطالة/.test(name)) return '/editorial/studio.webp';
  const groups = { chest:'rack', back:'steel', shoulders:'row', arms:'grip', legs:'plates', core:'mat', hamstrings:'slate', glutes:'iron' };
  const group = String(exercise?.group || '').toLowerCase();
  return '/editorial/' + (Object.hasOwn(groups, group) ? groups[group] : 'floor') + '.webp';
}
