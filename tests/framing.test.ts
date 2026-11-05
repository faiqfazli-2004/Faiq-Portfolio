import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { fitScene } from '../three/framing.ts';

test('all interactive objects fit portrait, tablet and landscape viewports', () => {
  const bounds = new Box3(new Vector3(-.7,.75,-.45),new Vector3(.7,1.4,.45));
  for (const [width,height] of [[320,260],[390,380],[768,480],[844,220]]) {
    const camera = new PerspectiveCamera(35,width/height,.01,30);
    const { position, target } = fitScene(bounds,new Vector3(.6,1.7,1.2),35,width/height);
    camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
      const p = new Vector3(x,y,z).project(camera);
      assert.ok(Math.abs(p.x)<.95 && Math.abs(p.y)<.95, `Clipped object at ${width}×${height}`);
      assert.ok(p.z>-1 && p.z<1);
    }
  }
});
