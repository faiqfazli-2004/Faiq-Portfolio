'use client';

import { useEffect, useRef, useState } from 'react';
import { gameProject as game } from '../lib/content';

export default function GameDemo({ muted }: { muted: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [covered, setCovered] = useState(false);

  // Keep native controls available before hydration and when scripts are disabled.
  useEffect(() => {
    if (video.current?.paused && !video.current.currentTime) setCovered(true);
  }, []);

  function start() {
    const player = video.current;
    if (!player) return;
    setCovered(false);
    player.focus({ preventScroll: true });
    // Leave the native controls visible if the browser declines playback.
    void player.play().catch(() => setCovered(false));
  }

  return <figure className="game-demo">
    <div className="game-player">
      <video ref={video} width="1280" height="720" controls={!covered} playsInline preload="none"
        muted={muted} tabIndex={covered ? -1 : 0} aria-label="Trust Me, Bro! gameplay demo"
        poster={game.poster} src={game.video}>
        <track kind="captions" src={game.captions} srcLang="en" label="English" />
        <a href={game.video}>Watch the gameplay demo</a>
      </video>
      {covered && <button className="game-play" type="button" onClick={start}
        aria-label="Play Trust Me, Bro! demo, 28 seconds">
        <svg aria-hidden="true" width="58" height="58" viewBox="0 0 58 58">
          <circle cx="29" cy="29" r="28" fill="#171513" stroke="#fff8e8" strokeWidth="2" />
          <path d="M23 18 41 29 23 40Z" fill="#fff8e8" />
        </svg>
      </button>}
    </div>
    <figcaption><span>GAMEPLAY DEMO</span><span>00:28</span></figcaption>
  </figure>;
}
