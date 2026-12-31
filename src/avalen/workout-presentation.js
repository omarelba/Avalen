// Presentation helpers only. All workout writes remain in the existing store.
export function referenceSet(rows, number, duration) {
  // A skipped set creates a gap. Older imports without set numbers retain
  // their original positional order.
  const row = rows.find(s => Number(s.set) === number) ??
    (rows.every(s => s.set == null) ? rows[number - 1] : null);
  if (!row || row.skipped || (row.kind === 'Duration') !== duration) return null;
  const weight = Number(row.weight), reps = Number(row.reps);
  if (row.weight == null || row.weight === '' || !Number.isFinite(weight) ||
      weight < 0 || weight > 1000 || !Number.isInteger(reps) ||
      reps < 1 || reps > (duration ? 3600 : 500)) return null;
  return {weight, reps};
}

// Same estimated strength comparison and tolerance as finishSession. Require
// an earlier workout, and only celebrate a new high within the current one.
export function isImprovement(sessions, clientId, exercise, draftSets, values) {
  if (exercise.kind === 'Duration') return false;
  const score = s => Number(s.weight) * (1 + Number(s.reps) / 30);
  const matches = s => s.name === exercise.name && !s.skipped;
  const history = sessions.filter(s => s.clientId === clientId)
    .flatMap(s => s.sets || []).filter(matches);
  if (!history.length) return false;
  const peak = [...history, ...draftSets.filter(matches)].reduce((n, s) => Math.max(n, score(s)), 0);
  return score(values) > peak + 0.01;
}

export function nextRestStep(complete, editing, hasNext) {
  if (editing) return 'edit';
  if (!complete) return 'set';
  return hasNext ? 'exercise' : 'review';
}

export function workoutProgress(draft) {
  const planned = draft.exercises.reduce((count, ex) => count + Number(ex.sets), 0);
  const logged = draft.sets.filter(s => !s.skipped).length;
  return {planned, logged, skipped: draft.sets.length - logged,
    unlogged: Math.max(0, planned - draft.sets.length)};
}

// Elapsed time follows the paused/resumed session clock, including background time.
export function sessionClock(elapsedMs) {
  const seconds = Math.max(0, Math.floor(Number(elapsedMs) / 1000) || 0);
  const pad = n => String(n).padStart(2, '0');
  const mins = Math.floor(seconds / 60);
  return (mins >= 60 ? Math.floor(mins / 60) + ':' : '') + pad(mins % 60) + ':' + pad(seconds % 60);
}
