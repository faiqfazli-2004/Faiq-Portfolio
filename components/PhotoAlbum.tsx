import './PhotoAlbum.css';
import { useEffect, useRef, useState } from 'react';
import type { AlbumPage } from '../lib/album';

function AlbumPrint({ item, turning = false }: { item?: AlbumPage; turning?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!item) return <div className="album-print" aria-hidden="true"/>;
  return <figure className="album-print">
    {item.kind === 'photo'
      ? <img src={item.src} alt={turning ? '' : item.caption}/>
      : turning ? <span className="album-video-space"/> : <video src={item.src} controls playsInline
          preload="metadata" aria-label={item.caption} onError={()=>setFailed(true)}/>}
    {failed && <p role="status">This browser could not play the video.</p>}
    <figcaption>{item.caption}{item.description && <span className="album-description">{item.description}</span>}</figcaption>
  </figure>;
}

export default function PhotoAlbum({ pages, onClose, onTurn }: { pages: AlbumPage[]; onClose: () => void; onTurn: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [first, setFirst] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const forward = previous !== null && first > previous;
  const hasRight = first + 1 < pages.length;
  const hasNext = first + 2 < pages.length;

  useEffect(() => {
    const book = dialog.current!;
    book.showModal();
    return () => book.close();
  }, []);

  function turn(step: number) {
    const next = first + 2 * step;
    if (next < 0 || next >= pages.length) return;
    dialog.current?.querySelectorAll('video').forEach(video => video.pause());
    onTurn();
    setPrevious(first);
    setFirst(next);
  }

  return <dialog ref={dialog} className="photo-album" aria-labelledby="album-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.target instanceof HTMLVideoElement || event.defaultPrevented) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        turn(event.key === 'ArrowRight' ? 1 : -1);
      }
    }}>
    <div className="album-toolbar"><h2 id="album-title">Photo album</h2><button autoFocus onClick={onClose}>Close album ×</button></div>
    <div className="album-spread">
      <AlbumPrint key={first} item={pages[first]}/>
      <AlbumPrint key={first+1} item={pages[first+1]}/>
      {previous !== null && <div key={'turn-'+first} className={'album-leaf ' + (forward ? 'turn-forward' : 'turn-back')}
        aria-hidden="true" onAnimationEnd={() => setPrevious(null)}>
        <div className="leaf-photo"><AlbumPrint item={pages[(forward ? previous : first)+1]} turning/></div>
        <div className="leaf-back"><AlbumPrint item={pages[forward ? first : previous]} turning/></div>
      </div>}
    </div>
    <div className="album-controls">
      <button aria-disabled={!first} onClick={() => turn(-1)}>← Previous</button>
      <span role="status">{hasRight ? `Pages ${first+1}–${first+2}` : `Page ${first+1}`} of {pages.length}</span>
      <button aria-disabled={!hasNext} onClick={() => turn(1)}>Next →</button>
    </div>
  </dialog>;
}
