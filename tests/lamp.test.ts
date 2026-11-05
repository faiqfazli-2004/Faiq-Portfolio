import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Object3D, Plane, Ray, Vector3 } from 'three';
import { desk, deskAim, defaultAim } from '../lib/lamp.ts';
import { mountLampHead } from '../three/lampHead.ts';

test('the beam passes through the chosen spot while the head remains attached to the arm', () => {
  const arm = new Group(), head = new Group(), bulb = new Object3D();
  arm.position.set(.2,.76,-.2);
  arm.rotation.y=.3;
  head.position.set(.2,.53,.1);
  arm.add(head);
  bulb.position.set(.47,1.17,-.135);
  const origin=head.getWorldPosition(new Vector3());
  const rig=mountLampHead(head,bulb,new Vector3(defaultAim.x,desk.height,defaultAim.z));
  const surface=new Plane(new Vector3(0,1,0),-desk.height);
  for(const target of [deskAim(-2,3),deskAim(2,-3),defaultAim]){
    rig.aim(target,.016,true);
    const source=rig.light.getWorldPosition(new Vector3());
    const axis=rig.light.target.getWorldPosition(new Vector3()).sub(source).normalize();
    const hit=new Ray(source,axis).intersectPlane(surface,new Vector3());
    assert.ok(hit && hit.distanceTo(new Vector3(target.x,desk.height,target.z))<1e-6);
    assert.ok(origin.distanceTo(head.getWorldPosition(new Vector3()))<1e-9);
  }
  assert.deepEqual(deskAim(-2,3),{x:desk.left,z:desk.front});
});
