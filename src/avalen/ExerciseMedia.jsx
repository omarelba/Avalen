import React, { useEffect, useRef, useState } from 'react';
import { supplied } from './imagery.js';
import { Pause, Play, Repeat2, Volume2, VolumeX } from 'lucide-react';
import { useFile } from './store.js';
import { IMAGES } from './ui.jsx';
import { formVideo } from './form-videos.js';
import images from './exercise-images.json';

import { t } from './i18n.js';
import { useMotionReduced } from './motion.jsx';
import { catalogueExercise } from './exercise-catalogue.js';
// The group cover used when an exercise has no photo of its own, or its photo fails.
export const groupCover = (exercise) => IMAGES[['Chest', 'Back', 'Shoulders', 'Arms'].includes(exercise?.group) ? 0 : 1];
export function exerciseImage(exercise) {
  return supplied('exercises', exercise.name) || images[exercise.name]?.src || catalogueExercise(exercise.name)?.frames[1] || groupCover(exercise);
}
// The two library positions of a built-in exercise, unless the coach attached their own media
// or a supplied photo replaces the library one.
export function exerciseFrames(exercise) {
  if (exercise.videoFile || exercise.imageFile || supplied('exercises', exercise.name)) return null;
  return images[exercise.name]?.frames || catalogueExercise(exercise.name)?.frames || null;
}

export function hasFilm(exercise) {
  return Boolean(exercise.videoFile || formVideo(exercise));
}

export function ExerciseMedia({ exercise, live = false, className = '' }) {
  const photo = useFile(exercise.imageFile?.id);
  const upload = useFile(exercise.videoFile?.id);
  const clip = formVideo(exercise);
  const video = upload || clip?.src || upload;
  const ref = useRef(null);
  const [failed, setFailed] = useState(null);
  const [failedPhoto, setFailedPhoto] = useState(null);
  useEffect(() => setFailedPhoto(null), [exercise.id, exercise.name]);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const canPlay = Boolean(video && video !== failed);
  // Built-in exercises without a coach photo or video loop between the two library
  // positions. With reduced motion the picture stays still and a button switches it.
  const frames = canPlay ? null : exerciseFrames(exercise);
  const reduced = useMotionReduced();
  const [otherPose, setOtherPose] = useState(false);
  useEffect(() => {
    setMuted(true);
    if (reduced) ref.current?.pause();
    else if (live && canPlay) ref.current?.play()?.catch(() => setPlaying(false));
  }, [exercise.id, video, live, canPlay, reduced]);
  return <><div className={`exercise-media ${live ? 'live' : ''} ${frames ? 'has-frames' : ''} ${className}`}>
    <img src={photo && photo !== failedPhoto ? photo : failedPhoto === 'library' ? groupCover(exercise) : exerciseImage(exercise)} alt={t('{name} exercise', { name: exercise.name })} decoding="async" loading={live ? 'eager' : 'lazy'} onError={() => setFailedPhoto(photo && photo !== failedPhoto ? photo : 'library')} />
    {frames && <img className={`exercise-media-flip ${reduced ? 'is-still' : ''} ${reduced && otherPose ? 'is-shown' : ''}`} src={frames[0]} alt="" aria-hidden="true" decoding="async" loading={live ? 'eager' : 'lazy'} />}
    {frames && reduced && <button type="button" className="exercise-pose-toggle" aria-pressed={otherPose} aria-label={t('Show the other position')} onClick={() => setOtherPose(!otherPose)}><Repeat2 size={17}/></button>}
    {canPlay && <video key={exercise.videoFile?.id || clip?.src} ref={ref} src={video} poster={photo || exerciseImage(exercise)} autoPlay={live && !reduced} muted={muted} loop playsInline preload={live ? 'auto' : 'metadata'} controls={!live || !!clip} className={clip ? 'form-film' : undefined} aria-label={clip ? t('Watch {name}', {name:t(exercise.name)}) : t('{name} coach video', { name: exercise.name })} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(video)} />}
    {live && !clip && <><div className="exercise-media-shade" />{canPlay && <div className="exercise-video-controls"><button type="button" aria-label={playing ? t('Pause exercise video') : t('Play exercise video')} onClick={() => { if (ref.current.paused) ref.current.play().catch(() => setPlaying(false)); else ref.current.pause(); }}>{playing ? <Pause size={19}/> : <Play size={19}/>}</button><button type="button" aria-label={muted ? t('Unmute exercise video') : t('Mute exercise video')} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={19}/> : <Volume2 size={19}/>}</button></div>}</>}
    {live && !canPlay && <span className="exercise-media-caption">{clip && failed === video ? t('Video unavailable · showing exercise image') : exercise.videoFile ? video === null || failed === video ? t('Video unavailable · showing exercise image') : !video ? t('Loading coach video…') : t('Coach demonstration') : exercise.imageFile && photo === null ? t('Photo unavailable · showing library image') : frames ? t('Start and end positions') : images[exercise.name] || photo ? t('Exercise reference') : t('Group cover · coach photo can be added')}</span>}
  </div>
  {clip && canPlay && <small className="film-credit"><bdi dir="ltr"><a href={clip.source} target="_blank" rel="noreferrer">{clip.author} · wger</a> / <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></bdi> · {t('Trimmed and muted')}</small>}
  </>;
}
