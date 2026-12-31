import Link from 'next/link';
import ProjectDemo from './ProjectDemo';
import { featuredProjects, type FeaturedProject } from '../lib/content';
import './ProjectFeature.css';

export function WorkProjects() {
  return featuredProjects.map((project, index) => <ProjectFeature key={project.path} project={project}
    headingId={index === 0 ? 'section-title' : `${project.path.split('/').at(-1)}-title`} />);
}

export default function ProjectFeature({ project, standalone = false, headingId = 'section-title' }:
  { project: FeaturedProject; standalone?: boolean; headingId?: string }) {
  const Heading = standalone ? 'h1' : 'h2';
  return <section className={standalone ? 'project-feature project-full' : 'project-feature'} aria-labelledby={headingId}>
    <div className="project-intro">
      <p className="eyebrow">{project.label}</p>
      <Heading id={headingId} tabIndex={-1}>{project.title}</Heading>
      <p>{project.summary}</p>
      <div className="project-stack">{project.stack}</div>
      <div className="content-links">
        <a className="project-live-link" href={project.repository} target="_blank" rel="noopener noreferrer"
          aria-label={`View ${project.title} on GitHub (opens in a new tab)`}>View on GitHub <span aria-hidden="true">↗</span></a>
        {project.site && <a href={project.site} target="_blank" rel="noopener noreferrer"
          aria-label={`Visit Live Project for ${project.title} (opens in a new tab)`}>Visit Live Project <span aria-hidden="true">↗</span></a>}
        {!standalone && <Link href={project.path} aria-label={`${project.title} project notes`} prefetch={false}>Project notes <span aria-hidden="true">→</span></Link>}
      </div>
    </div>
    <ProjectDemo project={project} muted={!standalone} />
  </section>;
}
