import { Photo } from './photo.jsx';
import { dayKey, useFile } from './store.js';
import { supplied } from './imagery.js';
import { editorialPhoto, photoGroup } from './editorial-photos.js';

// A session's own asset wins everywhere, even in search. The same fallback
// and crop are used when moving between the list, the plan and its detail.
export function SessionPhoto({ day, date, style, ...props }) {
  const cover = useFile(day?.coverFile?.id);
  const suppliedCover = supplied('workout-covers', photoGroup(day));
  const local = editorialPhoto(day, date, dayKey());
  const src = cover || suppliedCover || local;
  const position = {
    bikes: '50% 78%', plates: '50% 48%', run: '50% 69%', grip: '50% 40%',
    studio: '50% 53%', mat: '58% 45%', slate: '50% 55%', rack: '55% 50%',
  }[local.split('/').pop().split('.')[0]];
  return <Photo alt="" {...props} src={src} fallback={src === local ? '/editorial/steel.webp' : local}
    style={{ ...style, objectPosition: src === local ? position || '50% 50%' : '50% 45%' }} />;
}
