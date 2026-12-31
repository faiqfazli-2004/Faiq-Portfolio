import type { Metadata } from 'next';
import Link from 'next/link';
import ProjectFeature from '../../../components/ProjectFeature';
import { deenProject as project } from '../../../lib/content';

const title = 'DeenStrive — Faiq Fazli';
const description = 'Follow a student from mosque check-in to a café voucher in a 28-second animated walkthrough of my Flutter and Firebase app.';
const image = { url: project.poster, width: 1280, height: 720, alt: 'DeenStrive mobile app and student dashboard' };

export const metadata: Metadata = {
  title, description, alternates: { canonical: project.path },
  openGraph: { title, description, type: 'website', url: project.path, images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};

export default function DeenStrivePage() {
  return <main className="project-page">
    <Link className="project-home" href="/">← FAIQ / THE VINYL ARCHIVE</Link>
    <ProjectFeature project={project} standalone />
    <div className="project-notes">
      <section>
        <h2>From check-in to a café voucher</h2>
        <p>Noor checks in for Zohor at Pusat Islam. Her balance rises from 420 to 445 points, and her streak reaches seven days. She spends 200 points on a café voucher.</p>
        <p>I recreated the app screens for this animation. The student, scores and reward are examples.</p>
      </section>
      <section>
        <h2>Building the mobile app</h2>
        <p>I built the Flutter app for my final-year project at Politeknik Sultan Mizan Zainal Abidin. Students can tap an entrance tag or use their location if their phone doesn’t support NFC.</p>
        <p>Both methods send a check-in request to the same Firebase function. The dashboard listens for changes in Firestore so students can see their updated points.</p>
      </section>
    </div>
  </main>;
}
