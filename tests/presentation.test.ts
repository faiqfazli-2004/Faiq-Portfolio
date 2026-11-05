import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, reducer, canSelect, type State, type Section } from '../lib/machine.ts';
import { advanceSectionProgress, sectionPresentation } from '../lib/sectionPresentation.ts';

const done = (s:State) => reducer(s,{type:'DONE',revision:s.revision});
const sections:Section[]=['WORK','ABOUT','SKILLS','JOURNEY','CONTACT'];
function playingSection(section:Section='WORK'){
 let s=reducer(initial,{type:'SELECT',section});
 for(let i=0;i<3;i++)s=done(s);
 s=reducer(s,{type:'PLAY'});
 assert.equal(s.sectionView,'opening',section);
 return done(s);
}
function closedSection(section:Section='WORK'){
 let s=reducer(playingSection(section),{type:'HIDE_SECTION'});
 return reducer(s,{type:'SECTION_VIEW_DONE',revision:s.viewRevision});
}
test('closing and reopening a section never changes its mechanical playback state',()=>{
 for(const section of sections)for(const phase of ['open','paused','stopped'] as const){
  const playing={...playingSection(section),phase};
  const closing=reducer(playing,{type:'HIDE_SECTION'});
  assert.equal(closing.phase,phase);assert.equal(closing.revision,playing.revision);
  assert.equal(canSelect(closing),false);
  const closed=reducer(closing,{type:'SECTION_VIEW_DONE',revision:closing.viewRevision});
  assert.equal(canSelect(closed),true);
  const reopened=reducer(closed,{type:'SELECT',section});
  assert.equal(reopened.phase,phase);assert.equal(reopened.revision,playing.revision);
  assert.equal(reopened.sectionView,'opening');assert.equal(reopened.pending,null);
 }
});
test('switching returns the outgoing record before loading exactly one requested record',()=>{
 for(const origin of sections)for(const section of sections){
  if(section===origin)continue;
  const closed=closedSection(origin);
  const switching=reducer(closed,{type:'SELECT',section});
  assert.equal(switching.phase,'returning');assert.equal(switching.section,origin);
  assert.equal(switching.pending,section);
  assert.equal(reducer(switching,{type:'SELECT',section:origin}),switching);
  assert.equal(reducer(switching,{type:'DONE',revision:closed.revision}),switching);
  let next=done(switching);
  assert.equal(next.phase,'extracting');assert.equal(next.section,section);assert.equal(next.pending,null);
  for(let i=0;i<3;i++)next=done(next);
  assert.equal(next.phase,'ready');assert.equal(done(next),next);
 }
});
test('cancellation and reset clear queued records; stale view completions cannot reopen content',()=>{
 const switching=reducer(closedSection(),{type:'SELECT',section:'ABOUT'});
 const cancelled=reducer(switching,{type:'CLOSE'});
 assert.equal(cancelled.pending,null);assert.equal(done(cancelled).phase,'idle');
 assert.equal(reducer(switching,{type:'RESET'}).pending,null);
 const opening=playingSection(),closing=reducer(opening,{type:'HIDE_SECTION'});
 assert.equal(reducer(closing,{type:'SECTION_VIEW_DONE',revision:opening.viewRevision}),closing);
 assert.equal(reducer(closing,{type:'SELECT',section:'ABOUT'}),closing);
 const reset=reducer(closing,{type:'RESET'});
 assert.equal(reducer(reset,{type:'SECTION_VIEW_DONE',revision:closing.viewRevision}),reset);
});
test('presentation reverses from current progress and reaches exact endpoints',()=>{
 const opening=advanceSectionProgress(0,'opening',.2,false);
 assert.ok(opening>0&&opening<1);
 const closing=advanceSectionProgress(opening,'closing',.05,false);
 assert.ok(closing<opening&&closing>0);
 assert.equal(advanceSectionProgress(.98,'opening',.1,false),1);
 assert.equal(advanceSectionProgress(.02,'closing',.1,false),0);
 assert.equal(advanceSectionProgress(.8,'closed',.01,false),0);
 assert.ok(advanceSectionProgress(0,'opening',.1,true)>opening);
});
test('Section content stays hidden during the slow zoom, then fades in after the camera settles',()=>{
 const halfway=advanceSectionProgress(0,'opening',1.2,false);
 assert.ok(halfway<.7);
 assert.ok(sectionPresentation(halfway,false).camera>0);
 assert.equal(sectionPresentation(halfway,false).content,0);
 assert.deepEqual(sectionPresentation(.7,false),{camera:1,content:0});
 const reveal=sectionPresentation(.85,false);
 assert.equal(reveal.camera,1);assert.ok(reveal.content>0&&reveal.content<1);
 assert.deepEqual(sectionPresentation(1,false),{camera:1,content:1});
 const closing=advanceSectionProgress(1,'closing',.3,false);
 assert.equal(sectionPresentation(closing,false).camera,1);
 assert.ok(sectionPresentation(closing,false).content<1);
 assert.deepEqual(sectionPresentation(1,true),{camera:0,content:1});
});
