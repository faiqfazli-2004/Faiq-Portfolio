import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mountDeskPen, penFlick } from '../three/deskPen.ts';
import { stageDesk } from '../three/listeningDesk.ts';
import { emailDraft, letterText } from '../lib/note.ts';

test('tapping and flicking are distinct, direction and momentum are bounded', () => {
  assert.equal(penFlick(3, 4, 10), 0);
  assert.equal(penFlick(12, 0, 300), 1);
  assert.equal(penFlick(-80, 10, 100), -2);
  assert.equal(penFlick(0, -180, 100), 3);
  assert.equal(penFlick(0, 5000, 0), -3);
});

test('pen pivots about the shaft, stays on the desk and settles exactly, including reduced motion', async () => {
  const file = readFileSync(new URL('../public/models/world-v2.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'geometry-only', loadTexture: () => Promise.resolve(new Texture()) }));
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  stageDesk(scene);
  const root = scene.getObjectByName('Desk_Pen_Root')!;
  const rest = root.position.clone(), angle = root.rotation.y;
  const center = root.getObjectByName('Desk_Pen')!;
  const start = center.getWorldPosition(new Vector3());
  const pen = mountDeskPen(root);
  const details = scene.getObjectByName('Desk_Pen_Root__Details')!;
  const bounds = new Box3();
  pen.flick(2);
  for (let i=0; i<120; i++) {
    pen.update(1/60, false, false, .001);
    const p = center.getWorldPosition(new Vector3());
    assert.ok(Math.hypot(p.x-start.x, p.z-start.z)<1e-6);
    bounds.setFromObject(details,true);
    assert.ok(bounds.max.z<.4 && bounds.min.y>=.76);
    if (i===8) {
      assert.ok(root.rotation.y > angle);
      pen.flick(-1);
    }
  }
  assert.ok(root.position.distanceTo(rest)<1e-6);
  assert.equal(root.rotation.y,angle);
  pen.flick(3);
  assert.equal(pen.update(1/60,true,true,.002),false);
  assert.equal(root.rotation.y,angle);
  assert.equal(mountDeskPen(root).target,pen.target);
});

test('an empty message has no email action and a signature is optional', () => {
  assert.equal(letterText('   ','Visitor'),'');
  assert.equal(emailDraft('mailto:example@example.org',''),undefined);
  assert.equal(letterText(' Hello! ',''),'Dear Faiq,\n\nHello!');
});

test('email contains only the intended recipient, fixed subject and escaped note body', () => {
  const text = letterText('Design & music?\n+ coffee #1 🎶&bcc=other@example.org','A visitor');
  const address = 'mailto:example@example.org';
  const draft = new URL(emailDraft(address,text)!);
  assert.equal(draft.pathname,'example@example.org');
  assert.deepEqual([...draft.searchParams.keys()],['subject','body']);
  assert.equal(draft.searchParams.get('body'),text.replaceAll('\n','\r\n'));
  assert.equal(emailDraft('https://example.org/',text),undefined);
});
