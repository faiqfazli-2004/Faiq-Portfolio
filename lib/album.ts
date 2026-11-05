import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export type AlbumPage = {
  kind: 'photo' | 'video';
  src: string;
  caption: string;
  description: string;
};

export async function readAlbum(folder: string): Promise<AlbumPage[]> {
  const files = await readdir(folder, { withFileTypes: true });
  const names = files.filter(file => file.isFile()).map(file => file.name);
  const notes = new Set(names);
  const media = names.filter(name => /\.(jpe?g|png|webp|avif|mp4|webm)$/i.test(name));
  media.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return Promise.all(media.map(async name => {
    const stem = path.parse(name).name;
    const note = stem + '.txt';
    return {
      kind: /\.(mp4|webm)$/i.test(name) ? 'video' : 'photo',
      src: '/album/' + encodeURIComponent(name),
      caption: stem.replace(/^\d+[\s._-]+/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled',
      description: notes.has(note) ? (await readFile(path.join(folder, note), 'utf8')).trim() : '',
    };
  }));
}
