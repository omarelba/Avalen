import {test} from 'node:test';
import assert from 'node:assert/strict';
import {referenceSet,isImprovement,nextRestStep,workoutProgress} from '../src/avalen/workout-presentation.js';
const row={set:1,name:'Bench press',weight:60,reps:10};
const history=[{clientId:'a',sets:[row]}];
test('last session does not compact skipped set gaps',()=>{
  const rows=[row,{...row,set:3,reps:8}];
  assert.equal(referenceSet(rows,2,false),null);
  assert.deepEqual(referenceSet(rows,3,false),{weight:60,reps:8});
  assert.deepEqual(referenceSet([{weight:0,reps:8}],1,false),{weight:0,reps:8});
});
test('reference rows reject invalid data and incompatible timed entries',()=>{
  assert.equal(referenceSet([row],1,true),null);
  for (const edited of [{weight:''},{reps:0},{reps:5.5},{weight:Infinity},{weight:1001},{skipped:true}]){
    assert.equal(referenceSet([{...row,...edited}],1,false),null);
  }
  assert.deepEqual(referenceSet([{...row,kind:'Duration',reps:120}],1,true),{weight:60,reps:120});
});
test('feedback compares estimated strength and does not repeat the same best',()=>{
  assert.equal(isImprovement(history,'a',row,[],{weight:65,reps:1}),false);
  const best={...row,weight:62.5};
  assert.equal(isImprovement(history,'a',row,[],best),true);
  assert.equal(isImprovement(history,'a',row,[best],best),false);
  assert.equal(isImprovement(history,'b',row,[],best),false);
  assert.equal(isImprovement(history,'a',{...row,kind:'Duration'},[],best),false);
});
test('rest completion advances exactly the correct task',()=>{
  assert.equal(nextRestStep(false,false,true),'set');
  assert.equal(nextRestStep(true,false,true),'exercise');
  assert.equal(nextRestStep(true,false,false),'review');
  assert.equal(nextRestStep(true,true,true),'edit');
});
test('review keeps skipped and unfinished sets separate',()=>{
  assert.deepEqual(workoutProgress({exercises:[{sets:3},{sets:2}],sets:[row,{...row,skipped:true}]}),{planned:5,logged:1,skipped:1,unlogged:3});
});

test('the session clock respects hour boundaries and device clock corrections', async () => {
  const {sessionClock} = await import('../src/avalen/workout-presentation.js');
  assert.equal(sessionClock(-3000), '00:00');
  assert.equal(sessionClock(59999), '00:59');
  assert.equal(sessionClock(60000), '01:00');
  assert.equal(sessionClock(3665000), '1:01:05');
});
