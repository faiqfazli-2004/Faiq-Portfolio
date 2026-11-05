import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readAlbum } from '../lib/album.ts';

test('mixed media keep their numeric order and optional plain-text descriptions', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'album-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const note = 'The performance.\n\nA second paragraph.';
  for (const [name, value] of [
    ['10 - Encore.MP4', ''], ['2 - On stage #1.jpg', ''], ['2 - On stage #1.txt', note], ['Unused.txt', ''],
  ]) await writeFile(path.join(folder, name), value);
  assert.deepEqual(await readAlbum(folder), [
    { kind: 'photo', src: '/album/2%20-%20On%20stage%20%231.jpg', caption: 'On stage #1', description: note },
    { kind: 'video', src: '/album/10%20-%20Encore.MP4', caption: 'Encore', description: '' },
  ]);
});
