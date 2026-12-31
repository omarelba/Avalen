import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultProgram} from '../src/avalen/seed.js';
import {formVideo} from '../src/avalen/form-videos.js';

test('every movement in the four starter sessions has a local MP4 and matching credit',()=>{
  const sources = readFileSync(new URL('../public/form/SOURCES.md',import.meta.url),'utf8');
  const clips = new Set();
  for(const ex of defaultProgram().days.flatMap(day=>day.exercises)) {
    const film = formVideo(ex);
    assert.ok(film, ex.name);
    assert.match(film.src,/^\/form\/[a-z]+\.mp4$/);
    const bytes = readFileSync(new URL('../public'+film.src,import.meta.url));
    assert.equal(bytes.toString('ascii',4,8),'ftyp');
    assert.ok(sources.includes(film.source) && sources.includes(film.author));
    clips.add(film.src);
  }
  assert.equal(clips.size,9);
});

test('coach media supersedes bundled clips and variations do not borrow the wrong demonstration',()=>{
  for(const field of ['imageFile','videoFile']){
    assert.equal(formVideo({name:'Bench press',[field]:{id:'coach-file'}}),null);
  }
  for(const name of ['Bench press with bands','constructor','Incline press'])assert.equal(formVideo({name}),null);
});
