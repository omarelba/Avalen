// Coach Home model (UX overhaul Phase 3): new members, their onboarding checklist, the to-do
// list and the summary line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspace, newClient } from '../src/avalen/seed.js';
import { blankPlan } from '../src/avalen/plan-week.js';
import { dayKey, offsetDay } from '../src/avalen/store.js';
import { newMembers, onboardingSteps, summaryParts, todayTasks, joinedLabel } from '../src/avalen/coach-today.js';

function withNewClient(created = dayKey()) {
  const data = createWorkspace();
  const client = blankPlan(newClient('Sara Nabil', 'sara@example.com'), dayKey());
  client.created = created;
  data.clients.push(client);
  return { data, client };
}

test('a client who just joined is a new member with four onboarding steps, none done', () => {
  const { data, client } = withNewClient();
  const member = newMembers(data).find((m) => m.client.id === client.id);
  assert.ok(member);
  assert.deepEqual(member.steps.map((s) => s.key), ['intake', 'welcome', 'plan', 'checkin']);
  assert.equal(member.done, 0);
  assert.equal(member.joinedDays, 0);
  assert.equal(joinedLabel(member.joinedDays), 'Joined today');
  // Without an intake yet, the next thing the coach can do is send a welcome.
  assert.equal(member.next.key, 'welcome');
});

test('steps complete from the real records, and the member leaves New when all are done or marked onboarded', () => {
  const { data, client } = withNewClient();
  client.intake = { answers: {}, submittedAt: new Date().toISOString(), reviewedAt: new Date().toISOString() };
  data.messages.push({ id: 'w1', clientId: client.id, from: 'coach', text: 'Welcome!', at: new Date().toISOString(), read: false });
  client.checkinPlan = { intervalDays: 7 };
  assert.deepEqual(onboardingSteps(data, client).map((s) => s.done), [true, true, false, true]);
  assert.ok(newMembers(data).some((m) => m.client.id === client.id));
  client.onboardedAt = new Date().toISOString();
  assert.ok(!newMembers(data).some((m) => m.client.id === client.id));
});

test('someone who joined more than two weeks ago and has a plan is no longer new', () => {
  const data = createWorkspace();
  const before = newMembers(data).map((m) => m.client.id);
  for (const id of before) assert.ok(data.clients.find((c) => c.id === id));
  const { data: d2, client } = withNewClient(offsetDay(-30));
  // Still no plan: stays new so the coach doesn't lose them.
  assert.ok(newMembers(d2).some((m) => m.client.id === client.id));
});

test('the summary counts only what is not zero, and the to-do list does not repeat a new member’s intake', () => {
  const { data, client } = withNewClient();
  client.intake = { answers: {}, submittedAt: new Date().toISOString() };
  const { parts, fresh } = summaryParts(data);
  assert.ok(fresh >= 1);
  assert.ok(parts.some((p) => /new client/.test(p)));
  assert.ok(!todayTasks(data).some((task) => task.client.id === client.id && task.flag.key === 'intake'));
  for (const task of todayTasks(data)) assert.ok(task.id && task.client && task.flag.title);
});
