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

test('the live album pairs photo titles with their captions', async () => {
  const pages = await readAlbum(path.resolve(import.meta.dirname, '../public/album'));
  const talent = pages.find(page => page.caption === 'WINNER KOLEJ KOMUNITI TALENT');
  assert.ok(talent?.description.includes('Kolej Komuniti Talent Competition'));
  assert.ok(pages.every(page => !page.caption.includes('WINNIER')));
});
