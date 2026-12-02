import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./helpers/service.js";

const password = "strong-password-123";

test("every sign-up needs a mobile number; the coach sees their client's email and number", async () => {
  const f = await fixture();
  try {
    // Missing or nonsense numbers are refused and no account is made.
    const none = await f.call("/api/signup/coach", { method: "POST", body: { name: "Sara", email: "sara@example.com", password } });
    assert.equal(none.status, 400);
    assert.match(none.error, /mobile number/i);
    const bad = await f.call("/api/signup/coach", { method: "POST", body: { phone: "call me", name: "Sara", email: "sara@example.com", password } });
    assert.equal(bad.status, 400);
    assert.equal((await f.db.get("SELECT COUNT(*) AS n FROM users WHERE email='sara@example.com'")).n == 0, true);

    const coach = await f.call("/api/signup/coach", { method: "POST", body: { phone: " +20  111 222 3333 ", name: "Sara", email: "sara@example.com", password } });
    assert.equal(coach.status, 200);
    assert.equal(coach.data.coach.phone, "+20 111 222 3333");
    const { code } = await f.call("/api/coach-code", { account: coach });

    assert.equal((await f.call("/api/signup/client", { method: "POST", body: { name: "Omar", email: "omar@example.com", password, code } })).status, 400);
    const client = await f.call("/api/signup/client", { method: "POST", body: { phone: "+44 7700 900123", name: "Omar", email: "omar@example.com", password, code } });
    assert.equal(client.status, 200);

    // The coach has both contact details on the client's record.
    const coachView = await f.call("/api/workspace", { account: coach });
    const record = coachView.data.clients.find((c) => c.email === "omar@example.com");
    assert.equal(record.phone, "+44 7700 900123");

    // The client sees their own number, but never their coach's.
    const clientView = await f.call("/api/workspace", { account: client });
    assert.equal(clientView.data.clients[0].phone, "+44 7700 900123");
    assert.equal(clientView.data.coach.name, "Sara");
    assert.equal(clientView.data.coach.phone, undefined);
  } finally {
    await f.close();
  }
});

test("an invited client gives a mobile number when accepting the invitation", async () => {
  const f = await fixture();
  try {
    const { data } = await f.call("/api/workspace", { account: f.coach });
    const clientId = data.clients[0].id;
    const invite = await f.call("/api/invitations", { method: "POST", account: f.coach, body: { clientId } });
    assert.equal((await f.call("/api/join", { method: "POST", body: { invite: invite.invite, email: "c@test.app", password } })).status, 400);
    const joined = await f.call("/api/join", { method: "POST", body: { phone: "+20 100 555 0000", invite: invite.invite, email: "c@test.app", password } });
    assert.equal(joined.status, 200);
    const record = (await f.call("/api/workspace", { account: f.coach })).data.clients.find((c) => c.id === clientId);
    assert.equal(record.email, "c@test.app");
    assert.equal(record.phone, "+20 100 555 0000");
  } finally {
    await f.close();
  }
});
