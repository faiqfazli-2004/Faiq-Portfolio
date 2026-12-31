import type { Metadata } from 'next';
import Link from 'next/link';
import ProjectFeature from '../../../components/ProjectFeature';
import { vinylProject as project } from '../../../lib/content';

const title = 'The Vinyl Archive — Faiq Fazli';
const description = 'Take a 28-second tour of my interactive 3D portfolio. Watch a record slide out of its sleeve, load a cassette and take a seat by the window.';
const image = { url: project.poster, width: 1280, height: 720, alt: 'The Vinyl Archive, a turntable on a warmly lit desk' };

export const metadata: Metadata = {
  title, description, alternates: { canonical: project.path },
  openGraph: { title, description, type: 'website', url: project.path, images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};

export default function VinylArchivePage() {
  return <main className="project-page">
    <Link className="project-home" href="/">← FAIQ / THE VINYL ARCHIVE</Link>
    <ProjectFeature project={project} standalone />
    <div className="project-notes">
      <section>
        <h2>Five records, five stories</h2>
        <p>I wanted choosing a project to feel like picking an album off a shelf. Each sleeve opens a different part of my portfolio. Press play on Work to see my projects, or choose Journey to follow my path into software development.</p>
        <p>Try changing the player, the lighting or even the pattern on the coffee.</p>
        <div className="content-links">
          <Link href="/" className="project-live-link">Visit the listening room <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <section>
        <h2>Behind the desk</h2>
        <p>I used Three.js and React Three Fiber to animate the room. Each player has its own loading sequence, from the turntable’s moving tonearm to the cassette sliding into the deck.</p>
        <p>Reading mode shares the same content with the 3D room. Visitors can skip the animation and go straight to the demos, source code and project notes.</p>
      </section>
    </div>
  </main>;
}
