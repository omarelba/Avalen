// How a supplied image's file name matches a slot: lower case, words joined by hyphens.
// "Barbell Squat.webp" → barbell-squat; "Romanian Deadlift (RDL)" → romanian-deadlift-rdl.
export function imageSlug(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
// Builds { kind: { slug: url } } from bundler paths like ".../imagery/exercises/Barbell Squat.webp".
export function imageTable(files) {
  const table = {};
  for (const [path, url] of Object.entries(files)) {
    const match = path.match(/imagery\/([\w-]+)\/([^/]+)\.(?:webp|avif|jpe?g|png)$/i);
    if (match) (table[match[1]] ||= {})[imageSlug(match[2])] = url;
  }
  return table;
}
