import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera } from 'three';
import { pointOnDesk, SketchBook } from '../lib/sketch.ts';
import { mountPencil } from '../three/pencil.ts';

test('ink stays in desk coordinates on resize, including pressure and edge clipping', () => {
  const desk = { left: 20, top: 50, width: 800, height: 400 };
  const sample = pointOnDesk(220, 250, desk, .4);
  assert.deepEqual(sample, { x: .25, y: .5, pressure: .4 });
  assert.deepEqual(pointOnDesk(120, 150, { ...desk, width: 400, height: 200 }, .4), sample);
  assert.deepEqual(pointOnDesk(-1, 500, desk, 2), { x: 0, y: 1, pressure: 1 });
});

test('clear and eraser are undoable, and a new stroke discards future edits', () => {
  const book = new SketchBook();
  const line = { color: '#fff', width: .01, points: [{ x: .2, y: .3, pressure: 1 }] };
  const erase = { ...line, color: null };
  book.add(line);
  book.add(erase);
  book.add('clear');
  assert.ok(book.blank);
  book.undo();
  assert.ok(!book.blank);
  assert.deepEqual(book.marks, [line, erase]);
  book.undo();
  assert.deepEqual(book.marks, [line]);
  book.redo();
  assert.deepEqual(book.marks, [line, erase]);
  book.add(line);
  book.redo();
  assert.deepEqual(book.marks, [line, erase, line]);
});

test('pencil clears the cup before rolling, hands off to the pointer and returns to rest', () => {
  const holder = new Group();
  holder.position.set(-.255, 0, -.04);
  const camera = new PerspectiveCamera(35, 1.5, .01, 30);
  camera.position.set(.62, 2.54, 1.28);
  camera.lookAt(0, .75, 0);
  const surface = { x: .3, y: .4, desk: null };
  const { mesh, update } = mountPencil(holder);
  const rest = mesh.position.clone(), angle = mesh.quaternion.clone();
  const frame = (phase: Parameters<typeof update>[0], reduced = false) =>
    update(phase, surface, camera, .01, reduced, false);
  for (let i=0; i<39; i++) frame('lifting');
  assert.ok(mesh.position.y-rest.y > .10 && mesh.quaternion.equals(angle));
  for (let i=0; i<25; i++) frame('lifting');
  assert.ok(!mesh.quaternion.equals(angle) && mesh.visible);
  for (let i=0; i<30; i++) frame('lifting');
  assert.ok(!mesh.visible);
  for (let i=0; i<94; i++) frame('returning');
  assert.ok(mesh.visible && mesh.position.equals(rest) && mesh.quaternion.equals(angle));
  assert.equal(mesh.scale.x, 1);
  assert.ok(frame('lifting', true) && !mesh.visible);
  assert.ok(frame('returning', true) && mesh.position.equals(rest));
  assert.equal(mountPencil(holder).mesh, mesh);
});
