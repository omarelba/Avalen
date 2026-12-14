// Supplied imagery (UX overhaul Phase 6). Drop a file into src/assets/imagery/<kind>/ and the
// next build uses it — no code change. Kinds: workout-covers, exercises, empty-states.
// See src/assets/imagery/README.md for names, sizes and the licence record each file needs.
import { imageSlug, imageTable } from './imagery-names.js';

const table = imageTable(import.meta.glob('../assets/imagery/*/*.{webp,avif,jpg,jpeg,png}', { eager: true, query: '?url', import: 'default' }));
export const supplied = (kind, name) => table[kind]?.[imageSlug(name)] || null;
