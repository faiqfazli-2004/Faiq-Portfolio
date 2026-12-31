'use client';

import { useEffect, useRef, useState } from 'react';
import type { FeaturedProject } from '../lib/content';

export default function ProjectDemo({ project, muted }: { project: FeaturedProject; muted: boolean }) {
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

  return <figure className="project-demo">
    <div className="project-player">
      <video ref={video} width="1280" height="720" controls={!covered} playsInline preload="none"
        muted={muted} tabIndex={covered ? -1 : 0} aria-label={`${project.title} ${project.demoLabel.toLowerCase()}`}
        poster={project.poster} src={project.video}
        onPlay={event => {
          const current = event.currentTarget;
          current.closest('article')?.querySelectorAll<HTMLVideoElement>('.project-demo video')
            .forEach(other => { if (other !== current && !other.paused) other.pause(); });
        }}>
        <track kind="captions" src={project.captions} srcLang="en" label="English" />
        <a href={project.video}>Watch the {project.title} demo</a>
      </video>
      {covered && <button className="project-play" type="button" onClick={start}
        aria-label={`Play ${project.title} demo, ${project.duration} seconds`}>
        <svg aria-hidden="true" width="58" height="58" viewBox="0 0 58 58">
          <circle cx="29" cy="29" r="28" fill="#171513" stroke="#fff8e8" strokeWidth="2" />
          <path d="M23 18 41 29 23 40Z" fill="#fff8e8" />
        </svg>
      </button>}
    </div>
    <figcaption><span>{project.demoLabel.toUpperCase()}</span>
      <span>{String(Math.floor(project.duration / 60)).padStart(2, '0')}:{String(project.duration % 60).padStart(2, '0')}</span>
    </figcaption>
  </figure>;
}
