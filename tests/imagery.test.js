import test from 'node:test';
import assert from 'node:assert/strict';
import { imageSlug, imageTable } from '../src/avalen/imagery-names.js';

test('supplied image names match slots regardless of case, spaces and punctuation', () => {
  assert.equal(imageSlug('Barbell Squat'), 'barbell-squat');
  assert.equal(imageSlug('Romanian Deadlift (RDL)'), 'romanian-deadlift-rdl');
  assert.equal(imageSlug('Café & Core'), 'cafe-and-core');
  const table = imageTable({
    '../assets/imagery/exercises/Barbell Squat.webp': '/a.webp',
    '../assets/imagery/workout-covers/strength.JPG': '/b.jpg',
    '../assets/imagery/empty-states/notes.txt': '/ignored',
    '../assets/imagery/README.md': '/ignored',
  });
  assert.deepEqual(table, { exercises: { 'barbell-squat': '/a.webp' }, 'workout-covers': { strength: '/b.jpg' } });
});
