// The programme builder: a coach assembles a client's or template's workouts from the
// exercise catalogue, with per-exercise prescriptions and media, and chooses which
// workout falls on each weekday. That week repeats for the length of the programme.
import { useMemo, useRef, useState } from 'react';
import { Photo } from '../photo.jsx';
import { groupCover } from '../ExerciseMedia.jsx';
import { Check, Play, Video } from 'lucide-react';
import { exerciseImage } from '../ExerciseMedia.jsx';
import { useFile } from '../store.js';
import { Plus, Search } from 'lucide-react';
import { useApp } from '../context.js';
import { useEditDraft, EditSaveBar } from '../edit-draft.jsx';
import { programError } from '../validation.js';
import { saveFile, uid } from '../store.js';
import { CustomExercise } from '../insights.jsx';
import { BACKGROUNDS, Badge, Button, Field, Modal, Tabs } from '../ui.jsx';
import { WEEKDAYS, defaultWeek } from '../plan-week.js';
import { matchesSearch, t } from '../i18n.js';
import { REGIONS, groupLabel, libraryWithCatalogue, planExercise, regionOf } from '../exercise-catalogue.js';
import { ReasonChips } from './ReasonChips.jsx';
import { lightHaptic, warningHaptic } from '../haptics.js';

// Form videos this coach has already attached, by exercise name, that this programme may
// reuse: videos from templates (shared across the workspace) and, in a client's
// programme, that client's own. Another client's videos stay private to them.
function knownVideos(data, draftKey, draftDays) {
  const clientId = draftKey.startsWith('client.') ? draftKey.slice(7) : null;
  const map = new Map();
  const take = (days = []) => { for (const day of days) for (const ex of day.exercises || []) if (ex.videoFile && !map.has(ex.name)) map.set(ex.name, ex.videoFile); };
  take(draftDays); // this programme, including videos attached before saving
  if (clientId) take(data.clients.find((c) => c.id === clientId)?.program?.days);
  for (const template of data.templates || []) take(template.days);
  return map;
}

// Form videos are optional, so only a ready video gets a chip; a missing one is not flagged
// on every exercise.
function VideoStatus({ ready }) {
  return ready ? <Badge tone="green" className="video-status is-ready"><Video size={13} aria-hidden="true"/>{t('Video ready')}</Badge> : null;
}

// A small preview of the attached form video; tap to play it inline.
function VideoPreview({ file }) {
  const url = useFile(file.id);
  const [playing, setPlaying] = useState(false);
  if (url === null) return <span className="video-preview is-missing">{t('Video unavailable')}</span>;
  return <button type="button" className="video-preview" aria-label={playing ? t('Stop preview') : t('Play form video')} onClick={(e) => { const v = e.currentTarget.querySelector('video'); if (!v) return; if (v.paused) { v.play().catch(() => {}); setPlaying(true); } else { v.pause(); setPlaying(false); } }}>
    {url && <video src={url} muted playsInline preload="metadata" loop onEnded={() => setPlaying(false)}/>}
    {!playing && <Play size={18} aria-hidden="true"/>}
  </button>;
}

// How many exercises the builder's library shows before "Show all" (DR-15).
const LIBRARY_PREVIEW = 24;

export function ProgramEditor({ program, onClose, onSave, draftKey = `template.${program.id}` }) {
  const { data } = useApp();
  const uploadLock = useRef(false);
  const [uploading, setUploading] = useState(false);
  const editor = useEditDraft(`programme.${draftKey}`, { plan: { ...program, week: program.week || defaultWeek(program) }, reason: '' });
  const draft = editor.value.plan, reason = editor.value.reason;
  const setDraft = value => editor.setValue(prev => ({ ...prev, plan: typeof value === 'function' ? value(prev.plan) : value }));
  const setReason = reason => editor.setValue(prev => ({ ...prev, reason }));
  const [dayIndex, setDayIndex] = useState(0),
    [search, setSearch] = useState(""),
    [region, setRegion] = useState("All"),
    [showAll, setShowAll] = useState(false),
    [confirmRemove, setConfirmRemove] = useState(null),
    [error, setError] = useState("");
  const day = draft.days[dayIndex];
  // Monday-first workout ids; a workout removed from the programme becomes a rest day.
  const week = (draft.week || defaultWeek(draft)).map((id) => (draft.days.some((d) => d.id === id) ? id : null));
  const videos = useMemo(() => knownVideos(data, draftKey, draft.days), [data.templates, data.clients, draftKey, draft.days]);
  const added = new Set(day?.exercises.map((e) => e.name) || []);
  const choices = useMemo(() => libraryWithCatalogue(data.library).filter((e) => (region === "All" || regionOf(e.group) === region) && matchesSearch(search, [e.name, e.equipment, groupLabel(e.group)])), [data.library, region, search]);
  function change(fn) {
    setError('');
    setDraft((prev) => {
      const d = structuredClone(prev);
      fn(d);
      return d;
    });
  }
  async function attach(event, dayId, exerciseId, image = false) {
    const input = event.currentTarget;
    const selected = input.files?.[0];
    if (!selected || uploadLock.current) return;
    uploadLock.current = true;
    setUploading(true);
    setError('');
    try {
      const target=draftKey.startsWith('client.')?{clientId:draftKey.slice(7)}:{scope:'workspace'};const file = await saveFile(selected, exerciseId ? { types: [image ? 'image/' : 'video/'], maxMB: image ? 10 : 30,...target } : { ...target });
      change(d => {
        const targetDay = d.days.find(item => item.id === dayId);
        const target = exerciseId ? targetDay?.exercises.find(item => item.id === exerciseId) : targetDay;
        if (target) target[exerciseId ? image ? 'imageFile' : 'videoFile' : 'coverFile'] = file;
      });
    } catch (error) { setError(error.message); }
    finally { uploadLock.current = false; setUploading(false); input.value = ''; }
  }
  return (
    <Modal title={t('Program builder')} onClose={() => { if (!uploadLock.current) onClose(); }} wide>
      <Field
        label={t('Program name')}
        value={draft.name}
        maxLength={70}
        onChange={(e) => change((d) => (d.name = e.target.value))}
      />
      <div className="form-grid">
        <Field
          label={t('Phase')}
          value={draft.phase}
          onChange={(e) => change((d) => (d.phase = e.target.value))}
        />
        <Field
          label={t('Weeks')}
          type="number"
          min="1"
          max="52"
          value={draft.weeks}
          onChange={(e) =>
            change(
              (d) =>
                (d.weeks = e.target.value),
            )
          }
        />
      </div>
      <Tabs
        items={draft.days.map((d, i) => [i, d.name])}
        value={dayIndex}
        onChange={setDayIndex}
      />
      <div className="button-row">
        <button
          className="text-link"
          onClick={() => {
            change((d) =>
              d.days.push({
                id: uid(),
                name: `Workout ${d.days.length + 1}`,
                cover: 0,
                minutes: 45,
                exercises: [],
              }),
            );
            setDayIndex(draft.days.length);
          }}
        >
          {t('+ Add workout')}
        </button>
        <button
          className="text-link"
          disabled={!day}
          onClick={() => {
            change((d) =>
              d.days.push({
                ...structuredClone(day),
                id: uid(),
                name: day.name + " copy",
                exercises: day.exercises.map((e) => ({ ...e, id: uid() })),
              }),
            );
            setDayIndex(draft.days.length);
          }}
        >
          {t('Duplicate workout')}
        </button>
        {/* Removing a workout also clears it from the week; nothing is saved until "Save program". */}
        {day && draft.days.length > 1 && (confirmRemove === day.id
          ? <span className="template-delete-confirm"><span>{t('Remove “{name}” and its exercises?', { name: t(day.name) || t('this workout') })}</span>
              <button type="button" className="text-link red" onClick={() => {
                const id = day.id;
                change((d) => { d.days = d.days.filter((x) => x.id !== id); if (Array.isArray(d.week)) d.week = d.week.map((x) => (x === id ? null : x)); });
                setDayIndex(Math.max(0, Math.min(dayIndex, draft.days.length - 2)));
                setConfirmRemove(null);
                warningHaptic();
              }}>{t('Remove')}</button>
              <button type="button" className="text-link" onClick={() => setConfirmRemove(null)}>{t('Keep')}</button></span>
          : <button type="button" className="text-link red" onClick={() => setConfirmRemove(day.id)}>{t('Remove workout')}</button>)}
      </div>
      {!day && <p className="muted">{t('Add the first workout, then choose which days of the week it falls on.')}</p>}
      {day && <>
      <div className="card">
        <Field
          label={t('Workout name')}
          maxLength={70}
          value={day.name}
          onChange={(e) =>
            change((d) => (d.days[dayIndex].name = e.target.value))
          }
        />
        <div className="form-grid">
          <Field label={t('Cover')}>
            <select
              value={day.cover}
              onChange={(e) =>
                change((d) => {
                  d.days[dayIndex].cover = Number(e.target.value);
                  d.days[dayIndex].coverFile = null;
                })
              }
            >
              {BACKGROUNDS.map((n, i) => (
                <option value={i} key={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('Estimated minutes')}
            type="number"
            min="5"
            max="180"
            value={day.minutes}
            onChange={(e) =>
              change((d) => (d.days[dayIndex].minutes = Number(e.target.value)))
            }
          />
        </div>
        <label className="upload-inline">
          {t('Upload a workout cover')}
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            onChange={(e) => attach(e, day.id)}
          />
        </label>
        {day.coverFile && <p className="muted">{t(day.coverFile.name)}</p>}
      </div>
      {day.exercises.map((ex, i) => (
        <div className="card exercise-card" key={ex.id}>
        <details className="exercise-editor">
          <summary>
            <span className="exercise-number">{i + 1}</span>
            <Photo className="exercise-card-thumb" src={exerciseImage(ex)} fallback={groupCover(ex)} alt=""/>
            <span className="exercise-card-text">
              <b>{t(ex.name)}</b>
              <small>{[ex.group && groupLabel(ex.group), t('{sets} × {reps}', { sets: ex.sets, reps: ex.reps }), Number(ex.weight) ? `${ex.weight} kg` : null, t('{rest}s rest', { rest: ex.rest })].filter(Boolean).join(' · ')}</small>
              <VideoStatus ready={Boolean(ex.videoFile)}/>
            </span>
          </summary>
          <div className="form-grid">
            {[
              ["sets", "Sets", 1, 20],
              ["reps", "Reps", 1, 100],
              ["weight", "Load (kg)", 0, 1000],
              ["rest", "Rest (seconds)", 0, 600],
              ["rpe", "RPE", 1, 10],
              ["rir", "Reps in reserve", 0, 10],
            ].map(([key, label, min, max]) => (
              <Field
                key={key}
                label={label}
                type="number"
                min={min}
                max={max}
                step={key === "weight" ? 0.5 : 1}
                value={ex[key] ?? 0}
                onChange={(e) =>
                  change(
                    (d) =>
                      (d.days[dayIndex].exercises[i][key] = e.target.value),
                  )
                }
              />
            ))}
          </div>
          <Field
            label={t('Tempo')}
            value={ex.tempo}
            onChange={(e) =>
              change(
                (d) => (d.days[dayIndex].exercises[i].tempo = e.target.value),
              )
            }
          />
          <Field label={t('Coaching notes')}>
            <textarea
              value={ex.notes}
              onChange={(e) =>
                change(
                  (d) => (d.days[dayIndex].exercises[i].notes = e.target.value),
                )
              }
            />
          </Field>
          <label className="upload-inline">{t('Attach exercise photo')}<input type="file" accept="image/*" disabled={uploading} onChange={e => attach(e, day.id, ex.id, true)}/></label>
          {ex.imageFile && <div className="button-row"><p className="muted">{t(ex.imageFile.name)}</p><button className="text-link" onClick={() => change(d => delete d.days[dayIndex].exercises[i].imageFile)}>{t('Remove photo')}</button></div>}
          <p className="muted">{t('Clients can open this photo or video from the exercise demonstration.')}</p>
          <div className="button-row">
            <button
              className="text-link"
              disabled={i === 0}
              onClick={() =>
                change((d) => {
                  const arr = d.days[dayIndex].exercises;
                  [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                })
              }
            >
              {t('Move up')}
            </button>
            <button
              className="text-link"
              onClick={() =>
                change((d) => d.days[dayIndex].exercises.splice(i, 1))
              }
            >
              {t('Remove')}
            </button>
          </div>
        </details>
        <div className="exercise-video-row">
          {ex.videoFile ? <>
            <VideoPreview file={ex.videoFile}/>
            <span className="exercise-video-name"><b>{t('Form video')}</b><small>{t(ex.videoFile.name)}</small></span>
            <label className="text-link exercise-video-replace">{t('Replace')}<input type="file" accept="video/*" disabled={uploading} aria-label={t('Replace form video for {name}', { name: ex.name })} onChange={(e) => attach(e, day.id, ex.id)}/></label>
            <button type="button" className="text-link" onClick={() => change(d => delete d.days[dayIndex].exercises[i].videoFile)}>{t('Remove video')}</button>
          </> : <>
            <span className="exercise-video-name"><b>{t('No form video yet')}</b><small>{t('Record one or choose from your library.')}</small></span>
            <label className="add-video-button">{uploading ? t('Saving…') : t('Add form video')}<input type="file" accept="video/*" disabled={uploading} aria-label={t('Add form video for {name}', { name: ex.name })} onChange={(e) => attach(e, day.id, ex.id)}/></label>
          </>}
        </div>
        </div>
      ))}
      <label className="search">
        <Search size={17} />
        <input
          placeholder={t('Add an exercise…')}
          aria-label={t('Search exercise library')}
          value={search}
          onChange={(e) => { setSearch(e.target.value); setShowAll(false); }}
        />
      </label>
      <Tabs label={t('Muscle group')} items={['All', ...REGIONS.map((name) => [name, groupLabel(name)])]} value={region} onChange={(value) => { setRegion(value); setShowAll(false); }} />
      <p className="muted exercise-library-count">{t('{length} movements', { length: choices.length })}</p>
      <div className="exercise-library">
        {/* The first 24 load with the builder; search results and "Show all" list everything (DR-15). */}
        {(showAll || search.trim() ? choices : choices.slice(0, LIBRARY_PREVIEW)).map((ex) => (
            <button
              key={ex.id}
              aria-label={t('Add {name}', { name: ex.name })}
              className={added.has(ex.name) ? 'is-added' : ''}
              onClick={() => {
                const video = ex.videoFile || videos.get(ex.name);
                change((d) =>
                  d.days[dayIndex].exercises.push({ ...planExercise(ex), ...(video ? { videoFile: video } : {}), id: uid() }),
                );
                lightHaptic();
              }}
            >
              <Photo src={exerciseImage(ex)} fallback={groupCover(ex)} alt=""/>
              <span className="exercise-pick-text">
                <b>{t(ex.name)}</b>
                <small>{[ex.group && groupLabel(ex.group), ex.equipment && t(ex.equipment)].filter(Boolean).join(' · ')}</small>
                <VideoStatus ready={Boolean(ex.videoFile || videos.has(ex.name))}/>
              </span>
              <span className="exercise-pick-add" aria-hidden="true">{added.has(ex.name) ? <Check size={18}/> : <Plus size={18}/>}</span>
            </button>
          ))}
        {!showAll && !search.trim() && choices.length > LIBRARY_PREVIEW && <button type="button" className="exercise-library-more" onClick={() => setShowAll(true)}>{t('Show all {count} exercises', { count: choices.length })}</button>}
      </div>
      <CustomExercise
        onAdded={(ex) =>
          change((d) => d.days[dayIndex].exercises.push({ ...ex, id: uid() }))
        }
      />
      </>}
      <section className="card programme-week" aria-label={t('Your week')}>
        <h3>{t('Your week')}</h3>
        <p className="muted">{t('Choose a workout or a rest day for each day. This week repeats for the length of the program.')}</p>
        <div className="programme-week-days">
          {WEEKDAYS.map((name, i) => (
            <Field key={name} label={t(name)}>
              <select value={week[i] || 'rest'} disabled={!draft.days.length} onChange={(e) => change((d) => { d.week = week.slice(); d.week[i] = e.target.value === 'rest' ? null : e.target.value; })}>
                <option value="rest">{t('Rest day')}</option>
                {draft.days.map((w) => <option key={w.id} value={w.id}>{w.name.trim() ? t(w.name) : t('Untitled workout')}</option>)}
              </select>
            </Field>
          ))}
        </div>
      </section>
      <ReasonChips value={reason} onPick={setReason} />
      <Field label={t('Reason for change (saved to client timeline)')}>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <EditSaveBar draft={editor} label={uploading ? t('Saving attachment…') : t('Save program')}
        disabled={uploading}
        onSave={async() => {
          if (uploadLock.current) return;
          const error = programError({ ...draft, week });
          if (error) { setError(error); return; }
          const result = structuredClone({ ...draft, week });
          result.name = result.name.trim();
          result.weeks = Number(result.weeks);
          for (const day of result.days) {
            day.name = day.name.trim();
            day.minutes = Number(day.minutes);
            for (const exercise of day.exercises) for (const key of ['sets', 'reps', 'weight', 'rest', 'rpe', 'rir']) exercise[key] = Number(exercise[key]);
          }
          setUploading(true);try{await onSave(result, reason.trim());editor.clear({ plan: result, reason: "" });}catch(e){setError(e.message);}finally{setUploading(false);}
        }}
      />
    </Modal>
  );
}

