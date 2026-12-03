import { metrics } from './store.js';

// Milestones a client earns from their own records. Nothing here is stored: every badge,
// its progress and the date it was earned are worked out from the saved workouts,
// personal records, check-ins and habit logs, so they are always true to the records.

const mondayOf = (date) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const addDays = (date, days) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export const MEGA_MILESTONE = 'workouts-100';

export const MILESTONE_GROUPS = [
  { id: 'workouts', title: 'Workouts logged', steps: [1, 10, 25, 50, 100, 250, 500], label: (n) => (n === 1 ? '1st workout' : '{count} workouts'), unit: 'workouts' },
  { id: 'prs', title: 'Strength & PRs', steps: [1, 5, 10, 25], label: (n) => (n === 1 ? 'First PR' : '{count} PRs'), unit: 'PRs' },
  { id: 'streak', title: 'Consistency streaks', steps: [2, 4, 12, 26], label: () => '{count}-week streak', unit: 'weeks' },
  { id: 'checkins', title: 'Check-ins & habits', steps: null },
];

// When the running total first reaches each step: [{ step, date }].
function reached(events, steps) {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  let total = 0;
  const out = {};
  for (const e of sorted) {
    total += e.count || 1;
    for (const step of steps) if (!out[step] && total >= step) out[step] = e.date;
  }
  return { total, dates: out };
}

// The longest run of consecutive weeks with at least one workout, and the date each
// streak length was first reached.
function streaks(sessionDates, steps) {
  const weeks = [...new Set(sessionDates.map(mondayOf))].sort();
  const first = {};
  for (const date of [...sessionDates].sort()) first[mondayOf(date)] ??= date;
  let run = 0, best = 0, previous = null;
  const dates = {};
  for (const week of weeks) {
    run = previous && addDays(previous, 7) === week ? run + 1 : 1;
    previous = week;
    best = Math.max(best, run);
    for (const step of steps) if (!dates[step] && run >= step) dates[step] = first[week];
  }
  return { total: best, dates };
}

export function clientMilestones(data, clientId) {
  const client = data.clients.find((c) => c.id === clientId);
  const sessions = data.sessions.filter((s) => s.clientId === clientId && s.date);
  const groups = [];

  const workouts = reached(sessions.map((s) => ({ date: s.date })), MILESTONE_GROUPS[0].steps);
  const prs = reached(sessions.filter((s) => s.prs?.length).map((s) => ({ date: s.date, count: s.prs.length })), MILESTONE_GROUPS[1].steps);
  const streak = streaks(sessions.map((s) => s.date), MILESTONE_GROUPS[2].steps);
  for (const [group, result] of [[MILESTONE_GROUPS[0], workouts], [MILESTONE_GROUPS[1], prs], [MILESTONE_GROUPS[2], streak]]) {
    groups.push({
      id: group.id, title: group.title, current: result.total, unit: group.unit,
      items: group.steps.map((step) => ({
        id: `${group.id}-${step}`, label: group.label(step), count: step, target: step,
        progress: Math.min(1, result.total / step), earned: result.dates[step] || null,
        mega: `${group.id}-${step}` === MEGA_MILESTONE,
      })),
    });
  }

  // Check-ins and habits.
  const checkins = data.checkins.filter((r) => r.clientId === clientId).sort((a, b) => a.date.localeCompare(b.date));
  const adherence = client ? metrics(data, clientId).training : null;
  const interval = Number(client?.checkinPlan?.intervalDays) || 7;
  let run = 0, best = 0, fourDate = null;
  checkins.forEach((r, i) => {
    const gap = i ? Math.round((Date.parse(`${r.date}T12:00:00`) - Date.parse(`${checkins[i - 1].date}T12:00:00`)) / 86400000) : 0;
    run = i && gap <= interval + 3 ? run + 1 : 1;
    best = Math.max(best, run);
    if (!fourDate && run >= 4) fourDate = r.date;
  });
  const habits = (client?.habits || []).filter((h) => Number(h.target) > 0);
  const logs = new Map(data.habitLogs.filter((h) => h.clientId === clientId).map((h) => [h.date, h.values || {}]));
  const perfectDay = (date) => habits.length > 0 && habits.every((h) => Number(logs.get(date)?.[h.id] || 0) >= Number(h.target));
  let perfectWeek = null, bestWeekDays = 0;
  for (const week of [...new Set([...logs.keys()].map(mondayOf))].sort()) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    const done = days.filter(perfectDay).length;
    bestWeekDays = Math.max(bestWeekDays, done);
    if (!perfectWeek && done === 7) perfectWeek = days[6];
  }
  groups.push({
    id: 'checkins', title: 'Check-ins & habits', current: checkins.length, unit: 'check-ins',
    items: [
      { id: 'checkins-1', label: 'First check-in', count: 1, target: 1, progress: Math.min(1, checkins.length), earned: checkins[0]?.date || null },
      { id: 'checkins-4', label: '4 check-ins in a row', count: 4, target: 4, progress: Math.min(1, best / 4), earned: fourDate },
      { id: 'habits-week', label: 'Perfect habit week', count: 7, target: 7, progress: habits.length ? Math.min(1, bestWeekDays / 7) : 0, earned: perfectWeek },
      // A current state (the last 28 days) rather than a date: shown as "Right now".
      { id: 'adherence-90', label: '90% training adherence', count: 90, target: 90, progress: Math.min(1, (adherence ?? 0) / 90), earned: adherence >= 90 ? 'now' : null },
    ],
  });

  const all = groups.flatMap((g) => g.items);
  const earned = all.filter((m) => m.earned).sort((a, b) => (b.earned === 'now' ? '' : b.earned).localeCompare(a.earned === 'now' ? '' : a.earned));
  const next = all.filter((m) => !m.earned).sort((a, b) => b.progress - a.progress)[0] || null;
  return { groups, earned: earned.length, total: all.length, latest: earned[0] || null, next, workouts: workouts.total };
}
