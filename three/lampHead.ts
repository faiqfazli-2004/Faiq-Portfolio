import * as THREE from 'three';
import type { LampAim } from '../lib/lamp';

// Local falloff around the opal lens. The depth-tested sprite follows the hinge
// and avoids a full-canvas bloom pass over typography and bright paper.
export function addLampGlow(rim:THREE.Object3D) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#ffce72');
  gradient.addColorStop(.3,'#ff992b6b');
  gradient.addColorStop(.6,'#ff750d21');
  gradient.addColorStop(1,'#ff640000');
  context.fillStyle = gradient;
  context.fillRect(0,0,128,128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
  }));
  halo.name = 'Lamp halo';
  halo.scale.set(.37,.32,1);
  halo.position.y=.042;
  halo.raycast=()=>{};
  rim.add(halo);
  return halo;
}

// The shade, bulb and beam share the pivot at the end of the upper arm.
export function mountLampHead(pivot: THREE.Object3D, bulb: THREE.Object3D, restTarget: THREE.Vector3) {
  const axis = pivot.worldToLocal(restTarget.clone()).normalize();
  const distance = pivot.worldToLocal(bulb.getWorldPosition(new THREE.Vector3())).length();
  let light = pivot.getObjectByName('Adjustable spotlight') as THREE.SpotLight | undefined;
  if (!light) {
    light = new THREE.SpotLight('#ffca87', 2.7, 2, .68, .6, 2);
    light.name = 'Adjustable spotlight';
    light.position.copy(axis).multiplyScalar(distance);
    light.target.position.copy(axis);
    pivot.add(light, light.target);
  }
  const direction = new THREE.Vector3(), rotation = new THREE.Quaternion();
  return { light, aim(point: LampAim, dt: number, reduced: boolean) {
    direction.set(point.x, restTarget.y, point.z);
    pivot.parent!.worldToLocal(direction).sub(pivot.position).normalize();
    rotation.setFromUnitVectors(axis, direction);
    if (reduced || pivot.quaternion.angleTo(rotation) < .0005) {
      pivot.quaternion.copy(rotation);
      return false;
    }
    pivot.quaternion.slerp(rotation, 1 - Math.exp(-16 * dt));
    return true;
  }};
}
