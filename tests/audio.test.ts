import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { audioTracks, sections } from '../lib/content.ts';

const audioDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../public/audio');
const expectedFiles = {
  WORK: 'WORK.mp3',
  ABOUT: 'ABOUT.mp3',
  SKILLS: 'SKILLS.mp3',
  JOURNEY: 'JOURNEY.mp3',
  CONTACT: 'CONTACT.mp3',
} as const;

test('every portfolio section has a matching existing MP3 track', () => {
  assert.deepEqual(Object.keys(audioTracks), sections);
  for (const section of sections) {
    const track = audioTracks[section];
    assert.equal(track.title, section);
    assert.equal(track.src, `/audio/${expectedFiles[section]}`);
    const bytes = readFileSync(resolve(audioDirectory, expectedFiles[section]));
    assert.ok(bytes.length > 0, `${expectedFiles[section]} must not be empty`);
    assert.equal(bytes.subarray(0, 3).toString('ascii'), 'ID3');
  }
});
