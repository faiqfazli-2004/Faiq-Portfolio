import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { countPresses, lookCurve, type SeatPhase } from '../lib/seat.ts';
import { frameDesk, deskFov } from '../three/framing.ts';
import { createSeatView, seatedFov } from '../three/seatedView.ts';

function scene() {
  const camera=new PerspectiveCamera(deskFov,1.6,.01,30);
  const home=new Vector3(), target=new Vector3(), look={x:0,y:0};
  frameDesk(1.6,0,home,target,0);
  const path=createSeatView();
  function frame(phase:SeatPhase, now:number, reduced=false) {
    const moving=path.frame(camera,home,target,deskFov,1.6,phase,look,now,reduced);
    camera.updateMatrixWorld();
    return moving;
  }
  return {camera,home,look,frame,path};
}

test('only five logo clicks inside three seconds form a complete sequence',()=>{
  const count=(clicks:number[])=>clicks.reduce(countPresses,[] as number[]).length;
  assert.equal(count([0,300,900,2100]),4);
  assert.equal(count([0,300,900,2100,2999]),5);
  assert.equal(count([0,300,900,2100,3001]),4);
});

test('the six-second path matches preview 01 and retraces to the exact desk pose',()=>{
  const {camera,home,frame}=scene();
  frame('desk',0);
  const desk=camera.quaternion.clone();
  assert.equal(frame('entering',20000),true);
  assert.ok(camera.position.equals(home));
  for(let t=0;t<3000;t+=20) {
    frame('entering',20000+t);
    const center=new Vector3(0,.89,0).project(camera);
    assert.ok(Math.abs(center.x)<.5 && Math.abs(center.y)<.65 && Math.abs(center.z)<1);
  }
  frame('entering',23000);
  const mid=camera.position.clone();
  assert.equal(frame('entering',25999),true);
  assert.equal(frame('entering',26000),false);
  assert.deepEqual(camera.position.toArray(),[-.195,1.18,.695]);
  const dir=camera.getWorldDirection(new Vector3());
  const deg=180/Math.PI;
  assert.ok(Math.abs(Math.atan2(dir.x,-dir.z)*deg-9.5)<1e-7);
  assert.ok(Math.abs(-Math.asin(dir.y)*deg-17.5)<1e-7);
  assert.ok(Math.abs(2*Math.atan(1.6*Math.tan(camera.fov/deg/2))*deg-93)<1e-7);
  assert.equal(seatedFov(390/844),83);
  frame('seated',26020);
  frame('leaving',90000);
  frame('leaving',93000);
  assert.ok(camera.position.distanceTo(mid)<1e-10);
  assert.equal(frame('leaving',96000),false);
  assert.ok(camera.position.equals(home));
  assert.ok(camera.quaternion.equals(desk));
  assert.equal(camera.fov,deskFov);
});

test('portrait vinyl framing resets on a player change and on return to the desk',()=>{
  const aspect=390/844;
  const {camera,path,home,look}=scene();
  const target=new Vector3();
  frameDesk(aspect,0,home,target,0);
  const frame=(phase:SeatPhase,vinyl:boolean)=>{
    path.frame(camera,home,target,deskFov,aspect,phase,look,0,true,vinyl);
  };
  frame('seated',false);
  const centered=camera.projectionMatrix.clone(),pose=camera.quaternion.clone();
  frame('seated',true);
  assert.ok(camera.filmOffset<0 && camera.quaternion.equals(pose));
  frame('seated',false);
  assert.ok(camera.projectionMatrix.equals(centered));
  frame('seated',true);
  frame('leaving',true);
  assert.equal(camera.filmOffset,0);
  assert.ok(camera.position.equals(home));
});

test('hidden tabs and early exits do not skip ahead or jump to the seat',()=>{
  const {camera,home,frame,path}=scene();
  frame('entering',0);
  frame('entering',1732);
  const pose=camera.position.clone();
  path.pause();
  frame('entering',70000);
  assert.ok(camera.position.equals(pose));
  frame('leaving',70012);
  assert.ok(camera.position.equals(pose));
  assert.equal(frame('leaving',71744),false);
  assert.ok(camera.position.equals(home));
});

test('mouse look eases from a fixed eye, caps angular speed and settles at rest',()=>{
  assert.ok(lookCurve(.25)<.11);
  assert.equal(lookCurve(2),1);
  assert.equal(lookCurve(-.6),-lookCurve(.6));
  const {camera,look,frame}=scene();
  frame('entering',0);
  frame('entering',6000);
  frame('seated',6010);
  const start=camera.quaternion.clone(), eye=camera.position.clone();
  look.x=1;
  assert.equal(frame('seated',6050),true);
  const angle=()=>start.angleTo(camera.quaternion)*180/Math.PI;
  assert.ok(angle()>0 && angle()<=.600001);
  for(let t=6090;t<10050;t+=40)frame('seated',t);
  assert.equal(frame('seated',10050),false);
  assert.ok(Math.abs(angle()-21)<1e-6);
  assert.ok(camera.position.equals(eye));
});

test('reduced motion switches poses immediately and ignores pointer input',()=>{
  const {camera,home,look,frame}=scene();
  assert.equal(frame('entering',0,true),false);
  const start=camera.quaternion.clone();
  look.x=look.y=1;
  frame('seated',1,true);
  assert.equal(frame('seated',1001,true),false);
  assert.ok(camera.quaternion.equals(start));
  assert.equal(frame('leaving',1002,true),false);
  assert.ok(camera.position.equals(home));
});
