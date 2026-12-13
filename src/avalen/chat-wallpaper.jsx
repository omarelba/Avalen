// Chat wallpaper (UX overhaul Phase 5): a default for every chat and an optional one per
// chat, from on-brand presets, plain colours or your own photo, with a dimming slider.
// It's a display preference, so it's kept on this device only and never uploaded.
import React, { useState, useSyncExternalStore } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import { Button, Modal } from './ui.jsx';
import { successHaptic } from './haptics.js';
import { t } from './i18n.js';

const KEY = 'avalen.chat.wallpaper.v1';
export const PRESETS = [
  { id: 'none', label: 'Plain' },
  { id: 'graphite', label: 'Graphite' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'olive', label: 'Olive' },
  { id: 'sand', label: 'Sand' },
  { id: 'grid', label: 'Grid' },
];
export const COLOURS = ['#1d1f22', '#26302a', '#2c2433', '#1f2a36', '#e9e4da', '#dfe6e1'];
const DEFAULT = { kind: 'preset', value: 'none', dim: 0 };

const listeners = new Set();
function read() {
  try { const value = JSON.parse(localStorage.getItem(KEY) || 'null'); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
}
let cache = null;
const snapshot = () => (cache ??= read());
function write(next) {
  localStorage.setItem(KEY, JSON.stringify(next));
  cache = next;
  listeners.forEach((fn) => fn());
}
export function useWallpaper(chatId) {
  const all = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, snapshot, () => ({}));
  const own = chatId ? all.chats?.[chatId] : null;
  return { wallpaper: own || all.default || DEFAULT, own: Boolean(own), all };
}

// CSS for the thread behind the messages.
export function wallpaperStyle(w) {
  if (!w || (w.kind === 'preset' && w.value === 'none')) return undefined;
  const style = { '--wall-dim': String((w.dim || 0) / 100) };
  if (w.kind === 'colour') style['--wall'] = w.value;
  if (w.kind === 'photo') style['--wall-image'] = `url("${w.value}")`;
  return style;
}
export const wallpaperClass = (w) => (!w || (w.kind === 'preset' && w.value === 'none') ? '' : `has-wallpaper wall-${w.kind === 'preset' ? w.value : w.kind}`);

// Your own photo, made small enough to keep on the device (about 150 KB).
async function photoData(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.78);
}

export function WallpaperSheet({ chatId, name, onClose }) {
  const { wallpaper, own, all } = useWallpaper(chatId);
  const [draft, setDraft] = useState(wallpaper);
  const [scope, setScope] = useState(chatId ? 'chat' : 'all');
  const [error, setError] = useState('');
  function apply() {
    try {
      const next = { ...all, chats: { ...(all.chats || {}) } };
      if (scope === 'all' || !chatId) { next.default = draft; delete next.chats[chatId]; }
      else next.chats[chatId] = draft;
      write(next); successHaptic(); onClose();
    } catch { setError(t('This wallpaper could not be saved on this device. Try a smaller photo.')); }
  }
  async function pick(file) {
    if (!file) return;
    setError('');
    try { setDraft({ kind: 'photo', value: await photoData(file), dim: Math.max(draft.dim || 0, 30) }); }
    catch { setError(t('That photo could not be opened. Try another.')); }
  }
  const selected = (kind, value) => draft.kind === kind && draft.value === value;
  return <Modal title={t('Chat wallpaper')} onClose={onClose} className="wallpaper-sheet">
    <div className={`wallpaper-preview chat-thread ${wallpaperClass(draft)}`} style={wallpaperStyle(draft)} aria-label={t('Preview')}>
      <div className="chat-row is-first is-last"><div className="chat-bubble"><p>{t('How did today’s session feel?')}</p></div></div>
      <div className="chat-row is-mine is-first is-last"><div className="chat-bubble"><p>{t('Strong. Hit every set.')}</p></div></div>
    </div>
    <h3 className="section-label">{t('Presets')}</h3>
    <div className="wallpaper-grid" role="radiogroup" aria-label={t('Presets')}>
      {PRESETS.map((p) => <button type="button" key={p.id} role="radio" aria-checked={selected('preset', p.id)} className={`wallpaper-swatch wall-${p.id} has-wallpaper`} onClick={() => setDraft({ kind: 'preset', value: p.id, dim: draft.dim || 0 })}>
        <span>{t(p.label)}</span>{selected('preset', p.id) && <Check size={16} aria-hidden="true"/>}
      </button>)}
    </div>
    <h3 className="section-label">{t('Colours')}</h3>
    <div className="wallpaper-grid is-colours" role="radiogroup" aria-label={t('Colours')}>
      {COLOURS.map((c) => <button type="button" key={c} role="radio" aria-checked={selected('colour', c)} aria-label={c} className="wallpaper-swatch wall-colour has-wallpaper" style={{ '--wall': c }} onClick={() => setDraft({ kind: 'colour', value: c, dim: draft.dim || 0 })}>{selected('colour', c) && <Check size={16} aria-hidden="true"/>}</button>)}
    </div>
    <label className="chat-attach-option wallpaper-photo"><ImagePlus size={20}/><span><b>{t('Your photo')}</b><small>{t('Kept on this device only')}</small></span><input type="file" accept="image/*" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}/></label>
    <label className="field wallpaper-dim"><span>{t('Dim')} · {draft.dim || 0}%</span><input type="range" min="0" max="70" step="5" value={draft.dim || 0} onChange={(e) => setDraft({ ...draft, dim: Number(e.target.value) })}/></label>
    {chatId && <div className="wallpaper-scope" role="radiogroup" aria-label={t('Use for')}>
      <button type="button" role="radio" aria-checked={scope === 'chat'} onClick={() => setScope('chat')}>{t('This chat with {name}', { name: t(name) })}</button>
      <button type="button" role="radio" aria-checked={scope === 'all'} onClick={() => setScope('all')}>{t('All chats')}</button>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    <Button onClick={apply}>{t('Set wallpaper')}</Button>
  </Modal>;
}
