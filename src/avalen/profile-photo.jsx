// Profile photos (UX overhaul Phase 5): a coach or client picks a photo (camera or library),
// it's cropped to a centred square and made small, then saved. A coach's photo is shared
// with their clients; a client's with their coach. Initials show when there's none.
import React, { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useApp } from './context.js';
import { useWorkspaceSave } from './workspace-save.js';
import { saveFile } from './store.js';
import { successHaptic } from './haptics.js';
import { Avatar, Button } from './ui.jsx';
import { t } from './i18n.js';

const SIZE = 512;

// Centre-crops to a square and resizes to 512 px JPEG, so a 12 MP photo becomes ~50 KB.
export async function squarePhoto(file) {
  const bitmap = await (typeof createImageBitmap === 'function'
    ? createImageBitmap(file)
    : new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error(t('That photo could not be opened. Try another.'))); img.src = URL.createObjectURL(file); }));
  const width = bitmap.width, height = bitmap.height, side = Math.min(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  canvas.getContext('2d').drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error(t('That photo could not be opened. Try another.'));
  return new File([blob], 'profile.jpg', { type: 'image/jpeg' });
}

// Whose photo: the coach's (role 'coach') or the signed-in client's.
export function ProfilePhoto({ role }) {
  const { data, client } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [busy, setBusy] = useState(false), [issue, setIssue] = useState('');
  const input = useRef(null);
  const coach = role === 'coach';
  const name = coach ? data.coach.name : client?.name || '';
  const photo = coach ? data.coach.photo : client?.photo;
  async function choose(file) {
    if (!file || busy || saving) return;
    setBusy(true); setIssue('');
    try {
      const square = await squarePhoto(file);
      const saved = await saveFile(square, { types: ['image/'], maxMB: 5, clientId: coach ? undefined : client.id, scope: coach ? 'workspace' : undefined, purpose: 'profile' });
      const ref = { id: saved.id, type: 'image/jpeg' };
      if (await save((d) => { if (coach) d.coach.photo = ref; else d.clients.find((c) => c.id === client.id).photo = ref; })) successHaptic();
    } catch (e) { setIssue(e.message || t('That photo could not be saved. Try again.')); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function remove() {
    if (busy || saving) return;
    if (await save((d) => { if (coach) delete d.coach.photo; else delete d.clients.find((c) => c.id === client.id).photo; })) successHaptic();
  }
  return <div className="profile-photo-row">
    <Avatar name={name} photo={photo} size="large"/>
    <span><b>{t('Profile photo')}</b><small>{coach ? t('Your clients see it in chats.') : t('Your coach sees it in chats.')}</small></span>
    <div className="profile-photo-actions">
      <label className={`button secondary small ${busy || saving ? 'is-disabled' : ''}`}>
        <Camera size={16} aria-hidden="true"/>{busy || saving ? t('Saving…') : photo ? t('Change') : t('Add photo')}
        <input ref={input} type="file" accept="image/*" disabled={busy || saving} onChange={(e) => choose(e.target.files?.[0])} aria-label={photo ? t('Change profile photo') : t('Add a profile photo')}/>
      </label>
      {photo && <Button small secondary disabled={busy || saving} onClick={remove} aria-label={t('Remove profile photo')}><Trash2 size={16}/></Button>}
    </div>
    {(issue || error) && <p className="error" role="alert">{issue || error}</p>}
  </div>;
}
