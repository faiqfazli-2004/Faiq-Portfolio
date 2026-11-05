import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, reducer } from '../lib/machine.ts';
test('selection waits for explicit PLAY and closes to idle', () => {
  let s = reducer(initial, {type:'SELECT',section:'WORK'});
  for(const phase of ['travelling','placing','ready']) { s=reducer(s,{type:'DONE',revision:s.revision}); assert.equal(s.phase,phase); }
  assert.equal(reducer(s,{type:'DONE',revision:s.revision}).phase,'ready');
  s=reducer(s,{type:'PLAY'}); assert.equal(s.phase,'starting');
  s=reducer(s,{type:'DONE',revision:s.revision}); assert.equal(s.phase,'open');
  s=reducer(s,{type:'PAUSE'}); assert.equal(s.phase,'paused');
  s=reducer(s,{type:'PLAY'}); assert.equal(s.phase,'open');
  s=reducer(s,{type:'CLOSE'});s=reducer(s,{type:'DONE',revision:s.revision});assert.equal(s.phase,'idle');
});
test('stopping during startup cancels spin and resets the tonearm',()=>{
  let state=reducer(initial,{type:'SELECT',section:'WORK'});
  for(const _phase of ['travelling','placing','ready'])state=reducer(state,{type:'DONE',revision:state.revision});
  state=reducer(state,{type:'PLAY'});
  assert.equal(state.phase,'starting');
  state=reducer(state,{type:'STOP'});
  assert.equal(state.phase,'stopping');
  state=reducer(state,{type:'DONE',revision:state.revision});
  assert.equal(state.phase,'stopped');
  assert.equal(reducer(state,{type:'PLAY'}).phase,'starting');
});
test('rapid selections and stale animation completions cannot corrupt state',()=>{
  const s=reducer(initial,{type:'SELECT',section:'ABOUT'});
  assert.equal(reducer(s,{type:'SELECT',section:'CONTACT'}),s);
  const returning=reducer(s,{type:'CLOSE'});
  assert.equal(reducer(returning,{type:'DONE',revision:s.revision}),returning);
  assert.equal(reducer(returning,{type:'CLOSE'}),returning);
  assert.equal(reducer(returning,{type:'DONE',revision:returning.revision}).phase,'idle');
});
test('every section supports cancellation and reset',()=>{
  for(const section of ['WORK','ABOUT','SKILLS','JOURNEY','CONTACT'] as const){
    const s=reducer(initial,{type:'SELECT',section});
    assert.equal(reducer(s,{type:'PLAY'}),s);
    assert.equal(reducer(s,{type:'RESET'}).phase,'idle');
    assert.equal(reducer(s,{type:'CLOSE'}).phase,'returning');
  }
});
