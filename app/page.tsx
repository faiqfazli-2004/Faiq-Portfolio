import path from 'node:path';
import Portfolio from '../components/Portfolio';
import { readAlbum } from '../lib/album';

export default async function Page() {
  const pages = await readAlbum(path.join(process.cwd(), 'public', 'album'));
  return <Portfolio pages={pages}/>;
}
