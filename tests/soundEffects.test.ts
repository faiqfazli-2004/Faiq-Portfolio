import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSoundEffects } from '../lib/soundEffects.ts';

class MockAudio {
  currentTime = 3;
  volume = 1;
  preload = 'none';
  plays = 0;
  pauses = 0;
  loads = 0;
  source: string;
  listeners = new Set<EventListener>();
  playResult: Promise<void> = Promise.resolve();

  constructor(source: string) {
    this.source = source;
  }

  play() {
    this.plays++;
    return this.playResult;
  }

  pause() {
    this.pauses++;
  }

  load() {
    this.loads++;
  }

  addEventListener(_type: string, listener: EventListener) {
    this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: EventListener) {
    this.listeners.delete(listener);
  }

  removeAttribute(name: string) {
    if (name === 'src') this.source = '';
  }

  fail() {
    for (const listener of this.listeners) listener(new Event('error'));
  }
}

test('registered effects point to the supplied, decodable audio assets', () => {
  const created: MockAudio[] = [];
  const sounds = createSoundEffects(source => {
    const player = new MockAudio(source);
    created.push(player);
    return player;
  });

  assert.equal(created.length, 5);
  for (const player of created) {
    const filename = decodeURIComponent(new URL(player.source, 'https://portfolio.test').pathname.split('/').at(-1)!);
    const bytes = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../public/sound effect', filename));
    assert.ok(bytes.length > 0);
    if (filename.endsWith('.wav')) {
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WAVE');
      assert.equal(bytes.readUInt16LE(20), 1);
      assert.equal(bytes.readUInt16LE(22), 2);
      assert.equal(bytes.readUInt32LE(24), 44100);
      assert.equal(bytes.readUInt16LE(34), 16);
    } else {
      assert.ok(bytes.subarray(0, 3).toString('ascii') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
    }
  }
  sounds.dispose();
});

test('players are created once, preloaded only on initialization, and replay from the beginning', () => {
  const created: MockAudio[] = [];
  const sounds = createSoundEffects(source => {
    const player = new MockAudio(source);
    created.push(player);
    return player;
  });

  assert.equal(created.length, 5);
  assert.ok(created.every(player => player.preload === 'auto' && player.loads === 1 && player.plays === 0));
  sounds.play('uiHover');
  sounds.play('uiHover');
  assert.equal(created[0].plays, 2);
  assert.equal(created[0].currentTime, 0);
  assert.ok(created.slice(1).every(player => player.plays === 0));
  sounds.play('pageFlip');
  assert.equal(created.find(player => player.source.endsWith('/flipping-page.mp3'))?.plays, 1);
  sounds.dispose();
});

test('playback rejections are handled, failed files are disabled, and disposal releases players', async () => {
  const created: MockAudio[] = [];
  const warnings: string[] = [];
  const sounds = createSoundEffects(
    source => {
      const player = new MockAudio(source);
      created.push(player);
      return player;
    },
    message => warnings.push(message),
  );

  created[1].playResult = Promise.reject(new Error('autoplay blocked'));
  sounds.play('uiSelect');
  await Promise.resolve();
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /could not be played/);

  created[1].fail();
  sounds.play('uiSelect');
  assert.equal(created[1].plays, 1);
  sounds.dispose();
  sounds.play('uiHover');
  assert.equal(created[0].plays, 0);
  assert.ok(created.every(player => player.pauses === 1 && player.source === ''));
  assert.ok(created.every(player => player.listeners.size === 0 && player.loads === 2));
});

test('speaker mute silences desk effects and the default level restores their original balance', () => {
  const players: MockAudio[] = [];
  const sounds = createSoundEffects(src => {
    const player = new MockAudio(src);
    players.push(player);
    return player;
  });
  const original = players.map(player => player.volume);
  sounds.setVolume(0);
  assert.ok(players.every(player => player.volume === 0));
  sounds.setVolume(1);
  assert.ok(players.every(player => player.volume > 0 && player.volume <= 1));
  sounds.setVolume(.35);
  assert.ok(players.every((player, i) => Math.abs(player.volume - original[i]) < 1e-8));
  sounds.dispose();
});
