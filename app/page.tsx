import path from 'node:path';
import Portfolio from '../components/Portfolio';
import GameProject from '../components/GameProject';
import { readAlbum } from '../lib/album';
import { contactLinks, content } from '../lib/content';

export default async function Page() {
  const pages = await readAlbum(path.join(process.cwd(), 'public', 'album'));
  return <>
    <noscript>
      <main className="static-intro">
        <p className="eyebrow">FAIQ / THE VINYL ARCHIVE</p>
        <h1>Work, life &amp; music.</h1>
        <p>{content.ABOUT.paragraphs[0]}</p>
        <GameProject />
        <h2>{content.WORK.title}</h2>
        <p>{content.WORK.paragraphs[0]}</p>
        <div className="content-links">
          {content.WORK.links?.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
        </div>
        <h2>{content.CONTACT.title}</h2>
        <div className="content-links">
          {contactLinks.map(link => <a key={link.href} href={link.href} download={link.download}>{link.label}</a>)}
        </div>
        <p>Enable JavaScript to explore the interactive listening room.</p>
      </main>
    </noscript>
    <Portfolio pages={pages}/>
  </>;
}
