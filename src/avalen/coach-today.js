// What a coach needs to know or do right now (UX overhaul Phase 3): new members and their
// onboarding checklist, one to-do list in order of urgency, and a one-line summary. Pure
// functions over the workspace, so Home, the Clients list, the tab badges, the updates panel
// and review mode all agree.
import { reviewQueue } from './coach-review.js';
import { awaitingPlan } from './plan-week.js';
import { dayKey, daysBetween } from './store.js';
import { t } from './i18n.js';

export const NEW_MEMBER_DAYS = 14;

// The four onboarding steps, in order. Each says whether it's done and where to do it.
export function onboardingSteps(data, client) {
  const plan = awaitingPlan(client);
  return [
    { key: 'intake', label: t('Review intake'), done: Boolean(client.intake?.reviewedAt),
      waiting: !client.intake, detail: client.intake ? (client.intake.reviewedAt ? t('Reviewed') : t('Intake answers ready')) : t('Waiting for their intake') },
    { key: 'welcome', label: t('Send welcome message'), done: data.messages.some((m) => m.clientId === client.id && m.from === 'coach') },
    { key: 'plan', label: t('Send plan'), done: !plan, detail: plan ? t(plan.missing) : t('Training and nutrition sent') },
    { key: 'checkin', label: t('Schedule first check-in'), done: Boolean(client.checkinPlan) },
  ];
}

// New members: joined in the last two weeks (or still without a plan) and not yet marked as
// onboarded. A member leaves "New" once every step is done or the coach marks them onboarded.
export function newMembers(data, today = dayKey()) {
  return data.clients
    .filter((client) => !client.paused && !client.leftAt && !client.onboardedAt)
    .map((client) => {
      const joinedDays = client.created ? Math.max(0, daysBetween(client.created, today)) : null;
      const steps = onboardingSteps(data, client);
      const done = steps.filter((s) => s.done).length;
      return { client, joinedDays, steps, done, next: steps.find((s) => !s.done && !s.waiting) || steps.find((s) => !s.done) };
    })
    .filter((m) => m.done < m.steps.length && ((m.joinedDays !== null && m.joinedDays <= NEW_MEMBER_DAYS) || awaitingPlan(m.client)))
    .sort((a, b) => (a.joinedDays ?? 999) - (b.joinedDays ?? 999));
}

export const joinedLabel = (days) => days == null ? t('Joined recently') : days === 0 ? t('Joined today') : days === 1 ? t('Joined yesterday') : t('Joined {count} days ago', { count: days });

// One to-do list in order of urgency: every flag the review queue knows, one row per item.
// A new member's intake is part of their onboarding card, so it isn't repeated here.
export function todayTasks(data, wearables = {}) {
  const members = new Set(newMembers(data).map((m) => m.client.id));
  return reviewQueue(data, wearables).flatMap(({ client, flags }) =>
    flags.filter((flag) => !(flag.key === 'intake' && members.has(client.id))).map((flag) => ({ id: `${client.id}:${flag.key}`, client, flag })));
}

// "2 new clients · 3 check-ins to review · 5 unread" — only the parts that aren't zero.
export function summaryParts(data, wearables = {}) {
  const active = new Set(data.clients.filter((c) => !c.paused && !c.leftAt).map((c) => c.id));
  const fresh = newMembers(data).length;
  const checkins = data.checkins.filter((row) => !row.reviewed && active.has(row.clientId)).length;
  const unread = data.messages.filter((row) => row.from === 'client' && !row.read && active.has(row.clientId)).length;
  const tasks = todayTasks(data, wearables).length;
  return {
    fresh, checkins, unread, tasks,
    parts: [
      fresh && (fresh === 1 ? t('1 new client') : t('{count} new clients', { count: fresh })),
      checkins && (checkins === 1 ? t('1 check-in to review') : t('{count} check-ins to review', { count: checkins })),
      unread && t('{count} unread', { count: unread }),
    ].filter(Boolean),
  };
}
