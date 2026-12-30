import Link from 'next/link';
import GameDemo from './GameDemo';
import { gameProject as game } from '../lib/content';
import './GameProject.css';

export default function GameProject({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? 'h1' : 'h2';
  return <section className={standalone ? 'game-feature game-full' : 'game-feature'} aria-labelledby="section-title">
    <div className="game-intro">
      <p className="eyebrow">FAIQ—001 / SIDE A · FULL-STACK GAME</p>
      <Heading id="section-title" tabIndex={-1}>{game.title}</Heading>
      <p>{game.summary}</p>
      <div className="game-stack">{game.stack}</div>
      <div className="content-links">
        <a className="project-live-link" href={game.repository} target="_blank" rel="noopener noreferrer"
          aria-label="View Trust Me, Bro! on GitHub (opens in a new tab)">View on GitHub <span aria-hidden="true">↗</span></a>
        {!standalone && <Link href={game.path} prefetch={false}>Project notes <span aria-hidden="true">→</span></Link>}
      </div>
    </div>
    <GameDemo muted={!standalone} />
  </section>;
}
