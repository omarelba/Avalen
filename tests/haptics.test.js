// Haptic tokens and the Haptics setting (UX overhaul Phase 2). The native plugin isn't
// available here, so this checks the map, the preference and that a browser does nothing.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
} });
const haptics = await import('../src/avalen/haptics.js');

test('the seven semantic haptic tokens exist, and the older names map onto them', () => {
  for (const name of ['tap', 'select', 'toggle', 'success', 'warning', 'error', 'celebrate']) assert.ok(haptics.HAPTICS[name], name);
  assert.equal(haptics.HAPTICS.record, haptics.HAPTICS.celebrate);
  assert.equal(haptics.HAPTICS.step, haptics.HAPTICS.select);
  assert.equal(haptics.HAPTICS.log, haptics.HAPTICS.toggle);
});

test('haptics are on by default (also before sign-in) and the setting is remembered on the device', () => {
  store.clear();
  assert.equal(haptics.hapticsEnabled(), true);
  haptics.setHapticsEnabled(false);
  assert.equal(store.get('avalen.haptics'), 'off');
  assert.equal(haptics.hapticsEnabled(), false);
  haptics.setHapticsEnabled(true);
  assert.equal(haptics.hapticsEnabled(), true);
});

test('in a browser every haptic silently does nothing', () => {
  for (const name of Object.keys(haptics.HAPTICS)) assert.doesNotThrow(() => haptics.haptic(name));
  assert.doesNotThrow(() => haptics.installTapHaptics({ addEventListener() { throw new Error('should not listen in a browser'); } }));
});
