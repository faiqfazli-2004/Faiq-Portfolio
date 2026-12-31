import { content, contactLinks, portrait, projectImages, type ContentLink } from '../lib/content';
import type { Section } from '../lib/machine';
import Image from 'next/image';
import { WorkProjects } from './ProjectFeature';

export default function SectionContent({ section }: { section: Section }) {
  const info = content[section];
  const links: ContentLink[] = section === 'CONTACT' ? contactLinks : info.links ?? [];
  return <article className={`record-content record-${section.toLowerCase()}`} aria-labelledby="section-title">
    {section === 'WORK' ? <WorkProjects /> : <>
    <div className="record-cover"><img src={`/artwork/${section.toLowerCase()}.svg`} alt={`${section} sleeve, catalogue FAIQ—00${['WORK','ABOUT','SKILLS','JOURNEY','CONTACT'].indexOf(section)+1}`} width="640" height="640" /></div>
    <p className="eyebrow">{info.subtitle}</p>
    <h2 id="section-title" tabIndex={-1}>{info.title}</h2>
    {info.paragraphs.map(p => <p key={p}>{p}</p>)}
    {info.tracks.length > 0 && <ul className="tracklist">{info.tracks.map((t,i) => <li key={t}><span>{String(i+1).padStart(2,'0')}</span>{t}</li>)}</ul>}
    {links.length > 0 && <div className="content-links">{links.map(link => <a key={link.href} href={link.href} download={link.download} target={link.external ? '_blank' : undefined} rel={link.external ? 'noopener noreferrer' : undefined} className={link.featured ? 'project-live-link' : undefined} aria-label={link.external ? `${link.label} (opens in a new tab)` : undefined}>{link.label} <span aria-hidden="true">↗</span></a>)}</div>}
    </>}
    {section === 'ABOUT' && <figure className="portrait">
      {portrait && <Image src={portrait.src} alt={portrait.alt} width={portrait.width} height={portrait.height} sizes="(max-width: 600px) calc(100vw - 64px), (max-width: 900px) 50vw, 672px" loading="lazy" decoding="async" />}
      <figcaption>FAIQ</figcaption>
    </figure>}
    {section === 'WORK' && <p className="eyebrow">DEENSTRIVE / DEVELOPMENT NOTES</p>}
    <div className={section === 'JOURNEY' ? 'content-blocks timeline' : 'content-blocks'}>
      {info.blocks.map((block,i) => <section className="content-block" key={block.title} aria-labelledby={`content-${section.toLowerCase()}-block-${i}`}>
        {block.label && <p className="eyebrow">{block.label}</p>}
        <h3 id={`content-${section.toLowerCase()}-block-${i}`}>{block.title}</h3>
        {block.paragraphs?.map(p => <p key={p}>{p}</p>)}
        {block.items && <ul className={section === 'SKILLS' ? 'tracklist' : 'detail-list'}>{block.items.map((item,i) => <li key={item}>{section === 'SKILLS' && <span>{String(i+1).padStart(2,'0')}</span>}{item}</li>)}</ul>}
      </section>)}
    </div>
    {section === 'WORK' && projectImages.length > 0 && <div className="project-gallery">{projectImages.map(img => <figure key={img.src}><img src={img.src} alt={img.alt} loading="lazy"/><figcaption>{img.caption}</figcaption></figure>)}</div>}
  </article>;
}
