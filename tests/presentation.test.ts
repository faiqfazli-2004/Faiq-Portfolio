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
test('eject runs the same section exit as Close while returning the medium once',()=>{
 for(const phase of ['starting','open','paused','stopping','stopped'] as const){
  for(const sectionView of ['opening','open','closing'] as const){
   const current={...playingSection(),phase,sectionView};
   const hide=reducer(current,{type:'HIDE_SECTION'});
   const eject=reducer(current,{type:'CLOSE'});
   assert.equal(eject.phase,'returning');
   assert.equal(eject.sectionView,'closing');
   assert.equal(eject.viewRevision,hide.viewRevision);
   assert.equal(reducer(eject,{type:'CLOSE'}),eject);
   assert.equal(reducer(eject,{type:'DONE',revision:current.revision}),eject);
   assert.equal(reducer(eject,{type:'SECTION_VIEW_DONE',revision:eject.viewRevision-1}),eject);
   const closed=reducer(eject,{type:'SECTION_VIEW_DONE',revision:eject.viewRevision});
   assert.equal(closed.phase,'returning');
   assert.equal(closed.sectionView,'closed');
   assert.equal(closed.revision,eject.revision);
   assert.equal(canSelect(closed),false);
   assert.equal(canSelect(done(closed)),true);
  }
 }
});

test('CD track changes use the Close animation while the current disc returns',()=>{
 for(const [i,section] of sections.entries())for(const step of [-1,1]){
  const target=sections[(i+step+sections.length)%sections.length];
  for(const phase of ['starting','open','paused','stopping','stopped'] as const){
   for(const sectionView of ['opening','open','closing','closed'] as const){
    const current={...playingSection(section),phase,sectionView};
    const close=reducer(current,{type:'HIDE_SECTION'});
    const change=reducer(current,{type:'CHANGE_TRACK',section:target});
    assert.equal(change.sectionView,close.sectionView);
    assert.equal(change.viewRevision,close.viewRevision);
    assert.equal(change.phase,'returning');
    assert.equal(change.section,section);
    assert.equal(change.pending,target);
    assert.equal(reducer(change,{type:'CHANGE_TRACK',section:'SKILLS'}),change);
    assert.equal(reducer(change,{type:'DONE',revision:current.revision}),change);
    const hidden=reducer(change,{type:'SECTION_VIEW_DONE',revision:change.viewRevision});
    assert.equal(hidden.sectionView,'closed');
    assert.equal(hidden.section,section);
    const loading=done(hidden);
    assert.equal(loading.phase,'extracting');
    assert.equal(loading.section,target);
    assert.equal(loading.pending,null);
   }
  }
 }
});

test('a quick CD return keeps the outgoing content until the fade completes and allows cancel',()=>{
 const loading=reducer(initial,{type:'CHANGE_TRACK',section:'CONTACT'});
 assert.equal(loading.phase,'extracting');
 const ready=done(done(done(loading)));
 const change=reducer(reducer(ready,{type:'PLAY'}),{type:'CHANGE_TRACK',section:'WORK'});
 const returned=done(change);
 assert.equal(returned.phase,'idle');
 assert.equal(returned.section,'CONTACT');
 assert.equal(returned.sectionView,'closing');
 assert.equal(reducer(returned,{type:'CHANGE_TRACK',section:'ABOUT'}),returned);
 assert.equal(reducer(returned,{type:'SECTION_VIEW_DONE',revision:change.viewRevision-1}),returned);
 const finish={type:'SECTION_VIEW_DONE',revision:change.viewRevision} as const;
 const replacement=reducer(returned,finish);
 assert.equal(replacement.phase,'extracting');
 assert.equal(replacement.section,'WORK');
 assert.equal(replacement.sectionView,'closed');
 assert.equal(replacement.pending,null);
 assert.equal(reducer(replacement,finish),replacement);
 const cancelled=reducer(reducer(returned,{type:'CLOSE'}),finish);
 assert.equal(cancelled.phase,'idle');
 assert.equal(cancelled.pending,null);
 assert.equal(cancelled.sectionView,'closed');
});

test('a fast return waits for the panel fade before the desk allows another selection',()=>{
 const eject=reducer(playingSection(),{type:'CLOSE'});
 const returned=done(eject);
 assert.equal(returned.phase,'idle');
 assert.equal(returned.sectionView,'closing');
 assert.equal(canSelect(returned),false);
 assert.equal(canSelect(reducer(returned,{type:'SECTION_VIEW_DONE',revision:eject.viewRevision})),true);
 assert.equal(reducer(closedSection(),{type:'CLOSE'}).sectionView,'closed');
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
