import fs from 'node:fs';
import { Box3, Quaternion, Texture, Vector3 } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sampleOutboundTransfer, sampleReturnTransfer, transferExit, transferPlate, type OutboundPhase } from '../three/transfer.ts';

const phases: OutboundPhase[] = ['extracting', 'travelling', 'placing'];
const sleeveNames = ['Work', 'About', 'Skills', 'Journey', 'Contact'];
const axisTurn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

async function loadScene() {
  const bytes = fs.readFileSync(new URL('../public/models/world.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'geometry-only-test', loadTexture: () => Promise.resolve(new Texture()) }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  scene.updateMatrixWorld(true);
  const get = (name: string) => {
    const object = scene.getObjectByName(name);
    if (!object) throw new Error(`Missing GLB object ${name}`);
    return object;
  };
  const root = get('VINYL_RECORD_Root');
  const record = get('Vinyl_Record_Main');
  const plate = transferPlate(root, get('Turntable_Platter'), record);
  const collectionBounds = new Box3().setFromObject(get('VINYL_COLLECTION_Root'));
  const chassisBounds = ['Turntable_Body', 'Turntable_Top_Deck'].map(name => new Box3().setFromObject(get(name)));
  const recordBounds = new Box3();
  const pose = { position: new Vector3(), rotation: new Quaternion(), temp: new Vector3() };
  const flat = new Quaternion();
  return { scene, get, root, plate, collectionBounds, chassisBounds, recordBounds, pose, flat };
}

function sampleOutbound(
  phase: OutboundPhase,
  progress: number,
  home: Vector3,
  exit: Vector3,
  above: Vector3,
  plate: Vector3,
  sleeveRotation: Quaternion,
  flat: Quaternion,
  pose: { position: Vector3; rotation: Quaternion },
) {
  sampleOutboundTransfer(phase, progress, home, exit, above, plate, sleeveRotation, flat, pose.position, pose.rotation);
}

function sampleReturn(
  progress: number,
  start: Vector3,
  startRotation: Quaternion,
  home: Vector3,
  exit: Vector3,
  clearanceHeight: number,
  sleeveRotation: Quaternion,
  flat: Quaternion,
  retractToSleeve: boolean,
  pose: { position: Vector3; rotation: Quaternion; temp: Vector3 },
) {
  sampleReturnTransfer(progress, start, startRotation, home, exit, clearanceHeight, sleeveRotation, flat, retractToSleeve, pose.temp, pose.position, pose.rotation);
}

test('production trajectories clear the chassis and collection on all five outbound routes', async () => {
  const { scene, get, root, plate, collectionBounds, chassisBounds, recordBounds, pose, flat } = await loadScene();
  let reproducedOriginalCollision = false;

  for (const name of sleeveNames) {
    const sleeve = get(`Sleeve_${name}`);
    const home = sleeve.position.clone();
    const sleeveRotation = sleeve.quaternion.clone().multiply(axisTurn);
    const exit = transferExit(home, sleeve.quaternion, collectionBounds.max.y, .15);
    const above = plate.clone();
    above.y = exit.y;

    assert.ok(exit.y - .15 > collectionBounds.max.y, `${name}: record clears the collection before rotating`);
    const outboundEnd = new Vector3();
    const outboundRotation = new Quaternion();
    for (const phase of phases) {
      for (let i = 0; i <= 100; i++) {
        sampleOutbound(phase, i / 100, home, exit, above, plate, sleeveRotation, flat, pose);
        root.position.copy(pose.position);
        root.quaternion.copy(pose.rotation);
        scene.updateMatrixWorld(true);
        recordBounds.setFromObject(root);
        assert.ok(chassisBounds.every(bounds => !bounds.intersectsBox(recordBounds)), `${name}: chassis collision during ${phase} at sample ${i}`);
        if (phase === 'travelling') {
          assert.ok(!collectionBounds.intersectsBox(recordBounds), `${name}: collection collision during travel at sample ${i}`);
        }
      }
      outboundEnd.copy(pose.position);
      outboundRotation.copy(pose.rotation);
      if (phase === 'extracting') {
        assert.ok(outboundEnd.distanceTo(exit) < 1e-8, `${name}: extraction ends at the production exit`);
        assert.ok(outboundRotation.angleTo(sleeveRotation) < 1e-3);
      } else if (phase === 'travelling') {
        assert.ok(outboundEnd.distanceTo(above) < 1e-8, `${name}: travel ends above the production platter target`);
        assert.ok(outboundRotation.angleTo(flat) < 1e-3);
      } else {
        assert.ok(outboundEnd.distanceTo(plate) < 1e-8, `${name}: placement ends at the production platter target`);
        assert.ok(outboundRotation.angleTo(flat) < 1e-3);
      }
    }

    const oldExit = home.clone().add(new Vector3(.335, 0, 0));
    for (let i = 0; i <= 100; i++) {
      root.position.lerpVectors(home, oldExit, i / 100);
      root.quaternion.copy(sleeveRotation);
      scene.updateMatrixWorld(true);
      recordBounds.setFromObject(root);
      if (chassisBounds.some(bounds => bounds.intersectsBox(recordBounds))) reproducedOriginalCollision = true;
    }
  }

  assert.ok(reproducedOriginalCollision, 'the historical direct extraction path must still reproduce its chassis collision');
});

test('production returns and interrupted returns are continuous and restore every sleeve', async () => {
  const { scene, get, root, plate, collectionBounds, chassisBounds, recordBounds, pose, flat } = await loadScene();

  for (const name of sleeveNames) {
    const sleeve = get(`Sleeve_${name}`);
    const home = sleeve.position.clone();
    const sleeveRotation = sleeve.quaternion.clone().multiply(axisTurn);
    const exit = transferExit(home, sleeve.quaternion, collectionBounds.max.y, .15);
    const above = plate.clone();
    above.y = exit.y;

    const cases: { label: string; phase: OutboundPhase | 'platter'; progress: number }[] = [
      { label: 'normal return', phase: 'platter', progress: 1 },
      { label: 'cancel during extraction', phase: 'extracting', progress: .4 },
      { label: 'cancel during travel', phase: 'travelling', progress: .4 },
      { label: 'cancel during placement', phase: 'placing', progress: .4 },
    ];

    for (const current of cases) {
      let start: Vector3;
      let startRotation: Quaternion;
      const retractToSleeve = current.phase === 'extracting';
      if (current.phase === 'platter') {
        start = plate.clone();
        startRotation = flat.clone();
      } else {
        sampleOutbound(current.phase, current.progress, home, exit, above, plate, sleeveRotation, flat, pose);
        start = pose.position.clone();
        startRotation = pose.rotation.clone();
      }

      sampleReturn(0, start, startRotation, home, exit, above.y, sleeveRotation, flat, retractToSleeve, pose);
      assert.ok(pose.position.distanceTo(start) < 1e-8, `${name}: ${current.label} starts without a position jump`);
      assert.ok(pose.rotation.angleTo(startRotation) < 1e-3, `${name}: ${current.label} starts without a rotation jump`);

      for (let i = 0; i <= 100; i++) {
        const progress = i / 100;
        sampleReturn(progress, start, startRotation, home, exit, above.y, sleeveRotation, flat, retractToSleeve, pose);
        root.position.copy(pose.position);
        root.quaternion.copy(pose.rotation);
        scene.updateMatrixWorld(true);
        recordBounds.setFromObject(root);
        assert.ok(chassisBounds.every(bounds => !bounds.intersectsBox(recordBounds)), `${name}: ${current.label} chassis collision at sample ${i}`);
        if (!retractToSleeve && progress < .7) {
          assert.ok(!collectionBounds.intersectsBox(recordBounds), `${name}: ${current.label} collection collision before sleeve insertion at sample ${i}`);
        }
      }

      assert.ok(pose.position.distanceTo(home) < 1e-8, `${name}: ${current.label} restores the sleeve position`);
      assert.ok(pose.rotation.angleTo(sleeveRotation) < 1e-3, `${name}: ${current.label} restores the sleeve orientation`);
    }
  }
});
