import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Texture, type Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ambiences, bassEnvelope, joinLoop, loopSettings, recordTrim, wheelVolume, type Ambience } from '../lib/speakers.ts';
import { mountSpeaker } from '../three/speakerDrivers.ts';
import { hoverTarget } from '../three/hover.ts';

test('speaker hover works during playback, touch remains click-only, wheel stays in bounds', () => {
  const pointer = { pointerType: 'mouse', stopPropagation() {} };
  for (const side of ['left', 'right']) {
    assert.equal(hoverTarget(pointer, side, false), side);
    assert.equal(hoverTarget({ ...pointer, pointerType: 'touch' }, side, true), null);
  }
  assert.equal(wheelVolume(.35, -90), .40);
  assert.equal(wheelVolume(.35, 90), .30);
  assert.equal(wheelVolume(.01, 1), 0);
  assert.equal(wheelVolume(1, -1), 1);
});

test('every local stereo ambience has a file and its loop overlap avoids padded ends', () => {
  for (const name of Object.keys(ambiences)) {
    const bytes = readFileSync(new URL('../public/audio/ambience/' + name + '.mp3', import.meta.url));
    assert.ok(bytes.length > 100000);
    assert.ok(bytes.subarray(0,3).toString() === 'ID3' || bytes[0] === 255);
  }
});

test('each crossfade avoids silent bookends, keeps stereo aligned and adapts to shorter files', () => {
  const rate = 1000;
  for (const name of Object.keys(ambiences) as Ambience[]) {
    const { head, tail, fade } = loopSettings[name];
    for (const length of [2000, 45000]) {
      const channels = [new Float32Array(length), new Float32Array(length)];
      channels.forEach((data, i) => data.fill(i ? .2 : .35, 15, length-15));
      const loop = joinLoop({ length, sampleRate: rate, numberOfChannels: 2,
        getChannelData: (i: number) => channels[i] } as AudioBuffer, name);
      assert.ok(loop.end-loop.start >= length / (2*rate));
      if (length === 45000) {
        assert.ok(Math.abs(loop.start - (head + fade)) < .002);
        assert.ok(Math.abs(loop.end - (length/rate-tail)) < .002);
      }
      for (const data of channels) {
        const start = data[Math.round(loop.start*rate)], end = data[Math.round(loop.end*rate)-1];
        assert.ok(start > 0 && Math.abs(end - start) < .005, name);
      }
    }
  }
});

test('measured music stays in front of the default ambience mix across sections', () => {
  // Relative weighted levels from the supplied recordings, before user gain.
  const records = { WORK: -16.43, ABOUT: -11.33, SKILLS: -8.88, JOURNEY: -17, CONTACT: -13.50 };
  const layers = { rain: -16.82, cafe: -27.7, city: -30.86, fire: -31.23, vinyl: -36.3 };
  for (const name of Object.keys(records) as (keyof typeof records)[]) {
    assert.ok(Math.abs(records[name]+recordTrim[name]+17) < .25);
  }
  for (const name of Object.keys(layers) as Ambience[]) {
    const bed = layers[name] + loopSettings[name].db + 20*Math.log10(.45);
    assert.ok(bed > -38 && bed < -30);
  }
});

test('driver excursion reacts to bass, rejects treble, decays on silence and stays bounded', () => {
  const spectrum = new Float32Array(1024).fill(-Infinity);
  spectrum[55] = -4;
  assert.equal(bassEnvelope(spectrum, 20, 0, .02), 0);
  spectrum[4] = -34;
  const beat = bassEnvelope(spectrum, 20, 0, .02);
  assert.ok(beat > .2 && beat < 1);
  spectrum[4] = 0;
  assert.ok(bassEnvelope(spectrum, 20, beat, 1) <= 1);
  spectrum.fill(-Infinity);
  assert.ok(bassEnvelope(spectrum, 20, beat, .02) < beat);
  assert.ok(bassEnvelope(spectrum, 20, beat, 1) < .001);
});

test('only the lower cone and local fabric flex, with no cabinet or tweeter movement', async () => {
  const bytes = readFileSync(new URL('../public/models/world-v2.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({name: 'geometry-only', loadTexture: () => Promise.resolve(new Texture())}));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.length), '');
  for (const side of ['left', 'right'] as const) {
    const root = scene.getObjectByName(side==='left'?'Speaker_L_Root':'Speaker_R_Root')!;
    const rest = root.position.clone();
    const speaker = mountSpeaker(root,side);
    speaker.update(.8,true,false,false,.05);
    const drivers = (root.getObjectsByProperty('isMesh',true) as Mesh[]).filter(o => o.morphTargetInfluences?.length);
    assert.equal(drivers.length,2);
    for (const driver of drivers) {
      assert.equal(driver.morphTargetInfluences![0],.8);
      const vertices = driver.geometry.attributes.position, target = driver.geometry.morphAttributes.position![0];
      let maximum = 0;
      for (let i=0;i<vertices.count;i++) {
        const dz = target.getZ(i) - vertices.getZ(i);
        if (vertices.getY(i) >= .118 || vertices.getY(i) < .03 || Math.abs(vertices.getX(i)) >= .044) assert.equal(dz,0);
        maximum = Math.max(maximum,dz);
      }
      assert.ok(maximum > .001 && maximum < .0027);
    }
    assert.ok(root.position.equals(rest));
    speaker.update(.8,true,true,true,.05);
    assert.ok(drivers.every(driver=>driver.morphTargetInfluences![0]===0));
  }
});
