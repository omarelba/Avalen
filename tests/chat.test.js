// Sent messages are history. A client or coach can mark them read and set or clear their
// own reaction, but never edit a message or someone else's reaction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceChanges } from '../src/avalen/ecosystem/changes.js';
import { fixture } from './helpers/service.js';
import { readFileSync } from 'node:fs';

async function patch(service, account, base, edit) {
  const next = structuredClone(base.data);
  edit(next);
  return service.call('/api/workspace', { method: 'PATCH', account, body: { revision: base.revision, changes: workspaceChanges(base.data, next) } });
}

test('reactions are your own; sent messages stay as sent', async () => {
  const service = await fixture();
  try {
    const clientId = service.coach.data.clients[0].id;
    const invite = await service.call('/api/invitations', { method: 'POST', account: service.coach, body: { clientId } });
    const client = await service.call('/api/join', { method: 'POST', body: { phone: "+20 100 123 4567", invite: invite.invite, email: 'client@test.app', password: 'client-password-123' } });

    // The coach sends a message; the client replies to it.
    let coachView = await service.call('/api/workspace', { account: service.coach });
    const sent = await patch(service, service.coach, coachView, (d) => d.messages.push({ id: 'm-coach', clientId, from: 'coach', text: 'Great session today.', at: new Date().toISOString(), read: false }));
    assert.equal(sent.status, 200);
    let clientView = await service.call('/api/workspace', { account: client });
    const reply = await patch(service, client, clientView, (d) => d.messages.push({ id: 'm-client', clientId, from: 'client', text: 'Thanks!', replyTo: { id: 'm-coach', from: 'coach', text: 'Great session today.' }, at: new Date().toISOString(), read: false }));
    assert.equal(reply.status, 200);

    // The client reacts to the coach's message.
    clientView = await service.call('/api/workspace', { account: client });
    const reacted = await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-coach').reactions = { client: '🔥' }; });
    assert.equal(reacted.status, 200);
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.deepEqual(coachView.data.messages.find((m) => m.id === 'm-coach').reactions, { client: '🔥' });
    assert.equal(coachView.data.messages.find((m) => m.id === 'm-client').replyTo.id, 'm-coach');

    // The coach adds their own reaction; the client's stays.
    const coachReacts = await patch(service, service.coach, coachView, (d) => { d.messages.find((m) => m.id === 'm-client').reactions = { coach: '💪' }; d.messages.find((m) => m.id === 'm-coach').reactions = { client: '🔥', coach: '👍' }; });
    assert.equal(coachReacts.status, 200);

    // Not allowed: editing text, changing someone else's reaction, an unknown emoji.
    clientView = await service.call('/api/workspace', { account: client });
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-coach').text = 'Changed'; })).status, 403);
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-coach').reactions = { client: '🔥' }; })).status, 403, "the coach's reaction is not the client's to remove");
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-coach').reactions = { client: '😀', coach: '👍' }; })).status, 400);
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.equal((await patch(service, service.coach, coachView, (d) => { d.messages.find((m) => m.id === 'm-client').text = 'Edited by coach'; })).status, 403, 'a coach cannot rewrite a client message');
    assert.equal((await patch(service, service.coach, coachView, (d) => { d.messages.find((m) => m.id === 'm-client').reactions = {}; })).status, 200, 'a coach may clear their own reaction');

    // Clearing your own reaction works.
    clientView = await service.call('/api/workspace', { account: client });
    const cleared = await patch(service, client, clientView, (d) => { const m = d.messages.find((x) => x.id === 'm-coach'); m.reactions = { coach: '👍' }; });
    assert.equal(cleared.status, 200);
    assert.deepEqual((await service.call('/api/workspace', { account: service.coach })).data.messages.find((m) => m.id === 'm-coach').reactions, { coach: '👍' });
  } finally {
    await service.close();
  }
});

test('stars are personal; a client can set their own profile photo but nothing else about it', async () => {
  const service = await fixture();
  try {
    const clientId = service.coach.data.clients[0].id;
    const invite = await service.call('/api/invitations', { method: 'POST', account: service.coach, body: { clientId } });
    const client = await service.call('/api/join', { method: 'POST', body: { phone: "+20 100 123 4567", invite: invite.invite, email: 'stars@test.app', password: 'client-password-123' } });
    let coachView = await service.call('/api/workspace', { account: service.coach });
    assert.equal((await patch(service, service.coach, coachView, (d) => d.messages.push({ id: 'm-star', clientId, from: 'coach', text: 'Keep this one.', at: new Date().toISOString(), read: false }))).status, 200);

    let clientView = await service.call('/api/workspace', { account: client });
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-star').starred = { client: true }; })).status, 200);
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.deepEqual(coachView.data.messages.find((m) => m.id === 'm-star').starred, { client: true });
    // The coach stars it too, without touching the client's star; nobody sets the other's.
    assert.equal((await patch(service, service.coach, coachView, (d) => { d.messages.find((m) => m.id === 'm-star').starred = { client: true, coach: true }; })).status, 200);
    clientView = await service.call('/api/workspace', { account: client });
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-star').starred = { client: true }; })).status, 403);
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-star').starred = { client: 'yes', coach: true }; })).status, 400);
    assert.equal((await patch(service, client, clientView, (d) => d.messages.push({ id: 'm-new', clientId, from: 'client', text: 'hi', starred: { client: true }, at: new Date().toISOString(), read: false }))).status, 400);
    // Unstarring your own leaves the other person's.
    assert.equal((await patch(service, client, clientView, (d) => { d.messages.find((m) => m.id === 'm-star').starred = { coach: true }; })).status, 200);
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.deepEqual(coachView.data.messages.find((m) => m.id === 'm-star').starred, { coach: true });

    // The coach's chat list settings name other clients, so clients never receive them.
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.equal((await patch(service, service.coach, coachView, (d) => { d.coach.chatPrefs = { pinned: [clientId], muted: ['other-client'], archived: [] }; })).status, 200);
    clientView = await service.call('/api/workspace', { account: client });
    assert.equal(clientView.data.coach.chatPrefs, undefined);
    assert.deepEqual((await service.call('/api/workspace', { account: service.coach })).data.coach.chatPrefs.muted, ['other-client']);

    // Profile photo: the client's own, as a reference to an image they uploaded.
    const upload = await fetch(service.base + '/api/media', { method: 'POST', headers: { 'X-Avalen': '1', 'X-CSRF-Token': client.csrf, Cookie: client.cookie, 'Content-Type': 'image/jpeg', 'X-Client-Id': clientId, 'X-File-Name': 'me.jpg', 'X-Media-Purpose': 'profile' }, body: readFileSync('public/media/auth/welcome-ropes-poster.jpg') });
    const media = await upload.json();
    assert.equal(upload.status, 200, JSON.stringify(media));
    clientView = await service.call('/api/workspace', { account: client });
    assert.equal((await patch(service, client, clientView, (d) => { d.clients[0].photo = { id: media.id, type: 'image/jpeg' }; })).status, 200);
    coachView = await service.call('/api/workspace', { account: service.coach });
    assert.deepEqual(coachView.data.clients.find((c) => c.id === clientId).photo, { id: media.id, type: 'image/jpeg' });
    clientView = await service.call('/api/workspace', { account: client });
    assert.equal((await patch(service, client, clientView, (d) => { d.clients[0].photo = { id: 'x', type: 'text/html' }; })).status, 400);
    assert.equal((await patch(service, client, clientView, (d) => { d.clients[0].photo = { id: 'x', type: 'image/png', url: 'https://evil.test' }; })).status, 400);
    assert.equal((await patch(service, client, clientView, (d) => { delete d.clients[0].photo; })).status, 200);
  } finally {
    await service.close();
  }
});
