import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { content, contactLinks, deenProject, featuredProjects, gameProject, portrait, projectImages, sections, vinylProject } from '../lib/content.ts';

const publicDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../public');

test('all sections contain substantive copy without visible pending placeholders', () => {
  for (const section of sections) {
    const info = content[section];
    assert.ok(info.title.trim(), `${section} must have a title`);
    assert.ok(info.paragraphs.some(paragraph => paragraph.trim()), `${section} must have introductory copy`);
    const visibleCopy = [
      ...info.paragraphs,
      ...info.tracks,
      ...info.blocks.flatMap(block => [...(block.paragraphs ?? []), ...(block.items ?? [])]),
    ].join(' ');
    assert.doesNotMatch(visibleCopy, /to be added|portrait to follow|self-assessment will be added|began planning/i);
  }
});

test('DeenStrive features the confirmed live project URL and project details', () => {
  const project = content.WORK;
  assert.match(project.subtitle, /featured project/i);
  assert.deepEqual(project.tracks, ['Solo project', 'Complete', 'Flutter / Dart / Firebase']);
  assert.match(project.paragraphs.join(' '), /gamified smart mosque attendance and engagement system/i);
  assert.doesNotMatch(project.paragraphs.join(' '), /users|adoption|award|testimonial/i);

  const liveProject = project.links?.find(link => link.label === 'Visit Live Project');
  assert.ok(liveProject);
  assert.equal(liveProject.href, 'https://deenstrive.web.app/');
  assert.equal(liveProject.external, true);
  assert.equal(liveProject.featured, true);
  assert.ok(project.links?.some(link => link.href === 'https://github.com/faiqfazli-2004/DeenStrive-Application'));
});

test('Work links to the game, mobile app and portfolio with distinct demos', () => {
  assert.equal(content.WORK.title, 'Selected work');
  assert.deepEqual(featuredProjects, [gameProject, deenProject, vinylProject]);
  assert.equal(gameProject.repository, 'https://github.com/faiqfazli-2004/Trust-Me-Bro');
  assert.equal(deenProject.repository, 'https://github.com/faiqfazli-2004/DeenStrive-Application');
  assert.equal(deenProject.site, 'https://deenstrive.web.app/');
  assert.equal(deenProject.path, '/work/deenstrive');
  assert.equal(vinylProject.repository, 'https://github.com/faiqfazli-2004/Faiq-Portfolio');
  assert.equal(vinylProject.path, '/work/the-vinyl-archive');
  for (const key of ['path', 'video', 'poster', 'captions'] as const) {
    assert.equal(new Set(featuredProjects.map(p => p[key])).size, featuredProjects.length);
  }
});

for (const project of featuredProjects) test(`${project.title} includes a web-ready demo and captions`, () => {
  const file = (path: string) => readFileSync(resolve(publicDirectory, `.${path}`));
  const video = file(project.video);
  assert.equal(video.subarray(4, 8).toString(), 'ftyp');
  assert.ok(video.indexOf('moov') > 0 && video.indexOf('moov') < video.indexOf('mdat'));
  assert.equal(file(project.poster).subarray(8, 12).toString(), 'WEBP');
  assert.match(file(project.captions).toString(), /^WEBVTT/);
});

test('portrait, sleeve artwork and available project media resolve to local public files', () => {
  assert.ok(portrait.alt.trim());
  const photo = readFileSync(resolve(publicDirectory, `.${portrait.src}`));
  assert.ok(photo.length > 0 && photo.length < 512 * 1024, 'Export the public portrait under 512 KiB');
  assert.equal(photo.includes(Buffer.from('Exif\0\0')), false, 'Remove EXIF before publishing');
  for (const section of sections) {
    const artwork = `/artwork/${section.toLowerCase()}.svg`;
    assert.ok(statSync(resolve(publicDirectory, `.${artwork}`)).size > 0, `${artwork} must exist`);
  }
  for (const image of projectImages) {
    assert.ok(image.alt.trim());
    assert.ok(statSync(resolve(publicDirectory, `.${image.src}`)).size > 0, `${image.src} must exist`);
  }
});

test('contact options use valid destinations and the CV is a named PDF download', () => {
  const email = contactLinks.find(link => link.href.startsWith('mailto:'));
  assert.ok(email);
  assert.match(email.href, /^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/);
  assert.ok(contactLinks.some(link => link.href === 'https://github.com/faiqfazli-2004'));

  const cv = contactLinks.find(link => link.href === '/media/CV_FAIQ.pdf');
  assert.ok(cv);
  assert.equal(cv.download, 'FAIQ-CV.pdf');
  assert.equal(readFileSync(resolve(publicDirectory, 'media/CV_FAIQ.pdf')).subarray(0, 5).toString('ascii'), '%PDF-');
});
