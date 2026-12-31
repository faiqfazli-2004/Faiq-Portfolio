import type { Metadata } from 'next';
import Link from 'next/link';
import ProjectFeature from '../../../components/ProjectFeature';
import { gameProject as game } from '../../../lib/content';

const title = 'Trust Me, Bro! — Faiq Fazli';
const description = 'Watch a 28-second round of my family presentation game. One phone controls the TV, three judges score the talks and everyone gets a vote.';
const image = { url: game.poster, width: 1280, height: 720, alt: 'Trust Me, Bro! Family Game Show' };

export const metadata: Metadata = {
  title, description, alternates: { canonical: game.path },
  openGraph: { title, description, type: 'website', url: game.path, images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};

export default function TrustMeBroPage() {
  return <main className="project-page">
    <Link className="project-home" href="/">← FAIQ / THE VINYL ARCHIVE</Link>
    <ProjectFeature project={game} standalone />
    <div className="project-notes">
      <section>
        <h2>One TV, many phones</h2>
        <p>In this demo, the wheel picks Nova to prove there’s an alien in the family. The host previews slides, runs the clock and opens Q&amp;A from a phone while the audience watches the TV.</p>
        <p>The judges split 100 points between creativity, humour and persuasion. The audience rates each talk and chooses a separate People’s Choice winner.</p>
      </section>
      <section>
        <h2>Keeping the show in sync</h2>
        <p>I put the clock, draw and scores on the server. WebSockets send updates to each device, and the TV preloads the slides so a brief connection drop won’t interrupt a talk.</p>
        <p>I tested a full game with 15 simulated devices. Ten talks produced 30 scorecards, 90 ratings and 10 votes. The demo uses fictional players.</p>
      </section>
    </div>
  </main>;
}
