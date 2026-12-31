import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photoGroup, coverPath, collections, nextVisit, editorialPhoto } from '../src/avalen/editorial-photos.js';

test('editorial photography rotates every category without consecutive repeats', () => {
  for (const [group, list] of Object.entries(collections)) {
    const cycle = list.map((_, i) => coverPath(group,i));
    assert.equal(new Set(cycle).size, list.length);
    assert.equal(cycle[0], coverPath(group,list.length));
    assert.ok(list.length >= 3);
  }
});
test('all editorial files have local webp bytes and credits', () => {
  const credits=readFileSync('docs/EDITORIAL_PHOTOS.md','utf8');
  for (const asset of new Set(Object.values(collections).flat())) {
    const bytes=readFileSync('public/editorial/'+asset+'.webp');
    assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    assert.ok(credits.includes('| '+asset+'.webp |'));
  }
});
test('cover groups handle Arabic, missing plans and mixed sessions', () => {
  assert.equal(photoGroup(null),'recovery');
  assert.equal(photoGroup({name:'تمرين الجزء السفلي'}),'lower-strength');
  assert.equal(photoGroup({name:'جري'}),'conditioning');
  assert.equal(photoGroup({name:'Mobility'}),'movement');
  assert.equal(photoGroup({exercises:[{group:'Quads'},{group:'Legs'}]}),'lower-strength');
  assert.equal(photoGroup({name:'Upper body'}),'strength');
});
test('today and later sessions stay consistent over repeated reads',()=>{
  const today='2026-11-14', day={name:'Push'};
  assert.equal(editorialPhoto(day,today,today),editorialPhoto(day,today,today));
  assert.notEqual(editorialPhoto(day,today,today),editorialPhoto(day,'2026-11-17',today));
});
test('counter recovers from blocked or invalid local storage',()=>{
  let v='N/A'; const store={getItem:()=>v,setItem:(_,value)=>v=value};
  assert.equal(nextVisit(store),0);assert.equal(nextVisit(store),1);
  assert.equal(nextVisit({getItem(){throw Error('disabled')}}),0);
});
