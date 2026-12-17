import fs from 'node:fs';
import { Box3, HalfFloatType, Mesh, PerspectiveCamera, Quaternion, Raycaster, Texture, Vector2, Vector3 } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { durations } from '../lib/machine.ts';
import { createSeatView } from '../three/seatedView.ts';
import { stageDesk } from '../three/listeningDesk.ts';
import { deskFov, frameDesk } from '../three/framing.ts';
import { approachDrop, positionJacket, sampleOutboundTransfer, sampleReturnTransfer, transferExit, transferPlate, type OutboundPhase } from '../three/transfer.ts';

const phases: OutboundPhase[] = ['extracting', 'travelling', 'placing'];
const sleeveNames = ['Work', 'About', 'Skills', 'Journey', 'Contact'];
const axisTurn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

async function loadScene() {
  const bytes = fs.readFileSync(new URL('../public/models/world-v2.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'geometry-only-test', loadTexture: () => Promise.resolve(new Texture()) }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  stageDesk(scene);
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

test('the record fills the closer desktop view and leaves room for the sleeve controls', async () => {
  const { get, plate } = await loadScene();
  const target = new Vector3();
  for (const aspect of [1.5,16/9,1920/945]) {
    const camera = new PerspectiveCamera(deskFov,aspect,.01,30);
    frameDesk(aspect,plate.y,camera.position,target,plate.x);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld,0);
    const edge = (sign:number) => plate.clone().addScaledVector(right,sign*.15).project(camera).x;
    const diameter = (edge(1)-edge(-1))/2;
    // The reference's 3:2 crop has a large record just above center.
    // Limit magnification on wide displays to keep the transfer in shot.
    assert.ok(diameter >= Math.min(.248,.41/aspect));
    const center = plate.clone().project(camera);
    assert.ok(Math.abs(center.x)<.05 && center.y>0 && center.y<.15);
    for (const name of sleeveNames) {
      const front = get('Sleeve_'+name+'_Front') as Mesh;
      const vertices = front.geometry.attributes.position;
      const point = new Vector3();
      for (let i=0; i<vertices.count; i++) {
        point.fromBufferAttribute(vertices,i).applyMatrix4(front.matrixWorld).project(camera);
        assert.ok(Math.abs(point.x)<1 && Math.abs(point.y)<1,name+' cover cropped');
      }
    }
  }
});

test('all five vinyl titles are visible and pickable from above and from the chair', async () => {
  const { get, plate, collectionBounds, chassisBounds } = await loadScene();
  assert.ok(chassisBounds.every(box => !box.intersectsBox(collectionBounds)));
  const rack = get('VINYL_COLLECTION_Root');
  const ray = new Raycaster();
  const home = new Vector3(), target = new Vector3();
  for (const aspect of [1.5, 16/9, 1920/945, 768/1024, 390/844, 320/660]) {
    frameDesk(aspect, 0, home, target, plate.x);
    const camera = new PerspectiveCamera(deskFov, aspect, .01, 30);
    const path = createSeatView();
    for (const view of ['desk', 'seated'] as const) {
      if (view==='desk' && aspect<1) continue; // Phones use a separate compact panel.
      path.frame(camera, home, target, deskFov, aspect, view, {x:0,y:0}, 0, true, true);
      camera.updateMatrixWorld();
      for (const [i, name] of sleeveNames.entries()) {
        const front = get('Sleeve_'+name+'_Front');
        // Probe both ends of the printed title, including its baseline.
        // Work has a masthead above the title. The rest show just the strip.
        for (const x of [.051, .136]) for (const inset of i===0 ? [.046,.057] : [.006,.018]) {
          const point = new Vector3(x, .1575-inset, 0).applyMatrix4(front.matrixWorld).project(camera);
          const label = name+' at '+aspect+' in '+view;
          assert.ok(Math.abs(point.x)<1 && Math.abs(point.y)<1, label+' is cropped');
          ray.setFromCamera(new Vector2(point.x, point.y), camera);
          assert.equal(ray.intersectObject(rack, true)[0]?.object.name, front.name, label+' is obscured');
        }
      }
    }
  }
});

test('the lower edge stays put and the record slides within the moving jacket plane', async () => {
  const { get, collectionBounds, plate, flat, pose } = await loadScene();
  for (const name of sleeveNames) {
    const sleeve = get('Sleeve_' + name);
    const jacket = sleeve.clone(false);
    const home = sleeve.position;
    const rest = sleeve.quaternion;
    const foot = new Vector3(0, -.1575, 0).applyQuaternion(rest).add(home);
    const exit = transferExit(home, rest, collectionBounds.max.y, .15);
    const above = plate.clone();
    above.y = exit.y - approachDrop;
    const record = rest.clone().multiply(axisTurn);
    for (let i = 0; i <= 30; i++) {
      const tip = sampleOutboundTransfer('extracting', i/30, home, exit, above, plate,
        record, flat, pose.position, pose.rotation);
      positionJacket(home, rest, tip, jacket);
      const pivot = new Vector3(0, -.1575, 0).applyQuaternion(jacket.quaternion).add(jacket.position);
      assert.ok(foot.distanceTo(pivot) < 1e-8);
      const normal = new Vector3(0, 0, 1).applyQuaternion(jacket.quaternion);
      assert.ok(Math.abs(pose.position.clone().sub(jacket.position).dot(normal)) < 1e-8);
      assert.ok(pose.rotation.angleTo(jacket.quaternion.clone().multiply(axisTurn)) < 1e-6);
    }
  }
});

test('desktop framing keeps the disc on screen throughout every sleeve transfer', async () => {
  const { get, collectionBounds, plate, flat, pose } = await loadScene();
  const target = new Vector3(), edge = new Vector3();
  for (const aspect of [1.1,1.5,16/9,1920/945]) {
    const camera = new PerspectiveCamera(deskFov,aspect,.01,30);
    for (const name of sleeveNames) {
      const sleeve = get('Sleeve_'+name);
      const q = sleeve.quaternion.clone().multiply(axisTurn);
      const exit = transferExit(sleeve.position,sleeve.quaternion,collectionBounds.max.y,.15);
      const above = plate.clone();
      above.y = exit.y - approachDrop;
      for (const phase of phases) for (let i=0; i<=24; i++) {
        sampleOutbound(phase,i/24,sleeve.position,exit,above,plate,q,flat,pose);
        frameDesk(aspect,pose.position.y,camera.position,target,pose.position.x);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        for (let j=0; j<32; j++) {
          const angle = j*Math.PI/16;
          edge.set(.15*Math.cos(angle),0,.15*Math.sin(angle)).applyQuaternion(pose.rotation);
          edge.add(pose.position).project(camera);
          assert.ok(Math.abs(edge.x)<.99 && Math.abs(edge.y)<.99,
            `${name} clipped during ${phase} at ${aspect} (${edge.x}, ${edge.y})`);
        }
      }
    }
  }
});

test('the transfer follows the record without zooming or pulling the desk out of place', async () => {
  const { get, collectionBounds, plate, flat, pose } = await loadScene();
  const camera = new PerspectiveCamera(deskFov,1920/945,.01,30);
  const target = new Vector3(), position = new Vector3(), aim = new Vector3();
  frameDesk(camera.aspect,0,camera.position,target,plate.x);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const distance = camera.position.distanceTo(target);
  const origin = plate.clone().project(camera);
  const dt = 1/60, follow = 1-Math.exp(-dt*5);
  for (const name of sleeveNames) {
    const sleeve = get('Sleeve_'+name);
    const q = sleeve.quaternion.clone().multiply(axisTurn);
    const exit = transferExit(sleeve.position,sleeve.quaternion,collectionBounds.max.y,.15);
    const above = plate.clone();
    above.y = exit.y - approachDrop;
    frameDesk(camera.aspect,0,camera.position,target,plate.x);
    const previous = origin.clone();
    let travel = 0;
    for (const phase of phases) {
      const frames = Math.round(durations[phase]!/dt);
      for (let i=1; i<=frames; i++) {
        sampleOutbound(phase,i/frames,sleeve.position,exit,above,plate,q,flat,pose);
        frameDesk(camera.aspect,pose.position.y,position,aim,pose.position.x);
        camera.position.lerp(position,follow);
        target.lerp(aim,follow);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        const center = plate.clone().project(camera);
        const shift = Math.hypot((center.x-origin.x)/2,(center.y-origin.y)/2);
        travel = Math.max(shift,travel);
        assert.ok(Math.abs(camera.position.distanceTo(target)-distance)<1e-7);
        assert.ok(shift < .03, name+' exceeds 3% of the view');
        assert.ok(center.distanceTo(previous) < .0026, name+' moves abruptly');
        previous.copy(center);
      }
    }
    assert.ok(travel>.005 && previous.distanceTo(origin)<.009);
  }
});

test('the V2 sleeve artwork and lamp emitters each have an editable material', async () => {
  const { get } = await loadScene();
  const covers = sleeveNames.map(name => `Sleeve_${name}_Front`);
  for (const name of [...covers, 'Lamp_Diffuser', 'Lamp_Opal_Rim']) {
    const mesh = get(name);
    assert.ok(mesh instanceof Mesh, name);
    assert.ok(!Array.isArray(mesh.material) && mesh.material.isMeshStandardMaterial, name);
    if (covers.includes(name)) assert.ok(mesh.geometry.hasAttribute('uv'), name);
    else assert.ok(mesh.material.emissive.getHex() !== 0, name);
  }
});

test('the prefiltered V2 reflection is a readable 128 px CubeUV environment', () => {
  const bytes = fs.readFileSync(new URL('../public/models/world-v2-reflection.exr', import.meta.url));
  const texture = new EXRLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(texture.width, 3 * 128);
  assert.equal(texture.height, 4 * 128);
  assert.equal(texture.type, HalfFloatType);
  assert.equal(texture.data.length, texture.width * texture.height * 4);
});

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
  return sampleOutboundTransfer(phase, progress, home, exit, above, plate, sleeveRotation, flat, pose.position, pose.rotation);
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
  return sampleReturnTransfer(progress, start, startRotation, home, exit, clearanceHeight, sleeveRotation, flat, retractToSleeve, pose.temp, pose.position, pose.rotation);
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
    above.y = exit.y - approachDrop;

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
        const lifted = sleeve.clone(false);
        positionJacket(home,sleeve.quaternion,1,lifted);
        assert.ok(outboundRotation.angleTo(lifted.quaternion.multiply(axisTurn)) < 1e-3,
          name+' exits at the same angle as the tipped sleeve');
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
    above.y = exit.y - approachDrop;

    const cases: { label: string; phase: OutboundPhase | 'platter'; progress: number }[] = [
      { label: 'normal return', phase: 'platter', progress: 1 },
      { label: 'cancel during extraction', phase: 'extracting', progress: .4 },
      { label: 'cancel early in travel', phase: 'travelling', progress: .05 },
      { label: 'cancel during travel', phase: 'travelling', progress: .4 },
      { label: 'cancel late in travel', phase: 'travelling', progress: .89 },
      { label: 'cancel during placement', phase: 'placing', progress: .4 },
    ];

    for (const current of cases) {
      let tip = 0;
      let start: Vector3;
      let startRotation: Quaternion;
      const retractToSleeve = current.phase === 'extracting';
      if (current.phase === 'platter') {
        start = plate.clone();
        startRotation = flat.clone();
      } else {
        tip = sampleOutbound(current.phase, current.progress, home, exit, above, plate, sleeveRotation, flat, pose);
        start = pose.position.clone();
        startRotation = pose.rotation.clone();
      }

      const returnTip = sampleReturn(0, start, startRotation, home, exit, above.y, sleeveRotation, flat, retractToSleeve, pose);
      assert.ok(Math.abs(returnTip - tip) < 1e-6, name + ': no jacket jump on ' + current.label);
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
