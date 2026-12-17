import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { createSeatView } from '../three/seatedView.ts';
import { deskFov, frameDesk } from '../three/framing.ts';
import { initial, reducer, canSelect, canChangeRecord, type State } from '../lib/machine.ts';
import { seasons, savedSeason } from '../lib/windowScenes.ts';

test('season names match the four rows of the local WebP and invalid storage falls back to Rain',()=>{
  assert.deepEqual(seasons,['Rain','Summer','Autumn','Snow']);
  for(const name of seasons)assert.equal(savedSeason(name),name);
  assert.equal(savedSeason(null),'Rain');
  assert.equal(savedSeason('unknown'),'Rain');
  const atlas=readFileSync(new URL('../public/artwork/lakeside.webp',import.meta.url));
  assert.equal(atlas.toString('ascii',8,12),'WEBP');
  assert.equal(atlas.toString('ascii',12,16),'VP8 ');
  assert.equal(atlas.readUInt16LE(26),1792);
  assert.equal(atlas.readUInt16LE(28)/seasons.length,672);
  assert.ok(atlas.length<600*1024);
});

test('pointing at a small object holds the exact view until mouse look resumes',()=>{
  const camera=new PerspectiveCamera(),path=createSeatView();
  const start=new Vector3(),aim=new Vector3();
  frameDesk(1.6,0,start,aim,0);
  const look={x:.8,y:.2,hold:false};
  const frame=(now:number)=>path.frame(camera,start,aim,deskFov,1.6,'seated',look,now,false);
  path.frame(camera,start,aim,deskFov,1.6,'entering',look,0,false);
  frame(20);frame(6020);frame(6060);
  const pose=camera.quaternion.clone();
  look.hold=true;
  assert.equal(frame(9000),false);
  assert.ok(camera.quaternion.equals(pose));
  look.hold=false;
  assert.equal(frame(9020),true);
  assert.ok(pose.angleTo(camera.quaternion)>0);
  assert.deepEqual(camera.position.toArray(),[-.195,1.18,.695]);
});

test('seated switching preserves the original selection rules and ignores stale transfers',()=>{
  for(const phase of ['ready','open','paused','stopped'] as const){
    const current:State={...initial,phase,revision:15,sectionView:phase==='ready'?'closed':'open'};
    assert.equal(canSelect(current),false);
    assert.equal(canChangeRecord(current),true);
    assert.equal(reducer(current,{type:'SELECT',section:'ABOUT'}),current);
    assert.equal(reducer(current,{type:'SELECT',section:'WORK',seated:true}),current);
    const next=reducer(current,{type:'SELECT',section:'ABOUT',seated:true});
    assert.equal(next.phase,'returning');
    assert.equal(next.sectionView,'closed');
    assert.equal(next.pending,'ABOUT');
    assert.equal(canChangeRecord(next),false);
    assert.equal(reducer(next,{type:'SELECT',section:'SKILLS',seated:true}),next);
    assert.equal(reducer(next,{type:'DONE',revision:current.revision}),next);
    const replacement=reducer(next,{type:'DONE',revision:next.revision});
    assert.equal(replacement.section,'ABOUT');
    assert.equal(replacement.phase,'extracting');
    assert.equal(replacement.pending,null);
  }
});

test('an ejected seated record cannot queue another sleeve until the return completes',()=>{
  const picked=reducer(initial,{type:'SELECT',section:'JOURNEY',seated:true});
  assert.equal(picked.phase,'extracting');
  const eject=reducer(picked,{type:'CLOSE'});
  assert.equal(eject.phase,'returning');
  assert.equal(eject.pending,null);
  assert.equal(reducer(eject,{type:'SELECT',section:'ABOUT',seated:true}),eject);
  assert.equal(reducer(eject,{type:'DONE',revision:eject.revision}).phase,'idle');
});
