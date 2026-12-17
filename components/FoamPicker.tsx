import { useLayoutEffect, useRef, useState } from 'react';
import { foamArtwork, foamDesigns, foamPen, type LatteArt } from '../lib/foam';
import FoamEditor from './FoamEditor';
import './FoamPicker.css';

export default function FoamPicker({ art, onChoose, onClose }: {
  art: LatteArt; onChoose: (art: LatteArt) => void; onClose: () => void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const sample=useRef<HTMLCanvasElement>(null);
  const [editing,setEditing]=useState(false);
  const hasDrawing=art.marks.length>0;
  useLayoutEffect(()=>{
    const picker=dialog.current!;
    picker.showModal();
    picker.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    return ()=>picker.close();
  },[]);
  useLayoutEffect(()=>{
    if(sample.current)foamPen(sample.current,art.marks);
    dialog.current?.scrollTo(0,0);
  },[editing,art.marks]);

  function back(){
    setEditing(false);
    requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>('.foam-custom')?.focus());
  }
  return <dialog ref={dialog} className="foam-picker" aria-labelledby="foam-title"
    onCancel={event=>{event.preventDefault();if(editing)back();else onClose();}}>
    <div className="foam-heading">
      <h2 id="foam-title">{editing?'Custom latte art':'Choose your latte art'}</h2>
      <button onClick={onClose} aria-label="Close latte art picker">×</button>
    </div>
    {editing?
      <FoamEditor marks={art.marks} onBack={back} onApply={marks=>onChoose({selected:'Custom',marks})}/>:
      <div className="foam-choices">
        {foamDesigns.map(design=>
          <button key={design} aria-pressed={art.selected===design} onClick={()=>onChoose({...art,selected:design})}>
            <span className="foam-sample"><img src={foamArtwork(design)} alt=""/></span>
            <span>{design}</span>
          </button>
        )}
        <button className="foam-custom" aria-pressed={art.selected==='Custom'} onClick={()=>setEditing(true)}>
          <span className="foam-sample" aria-hidden="true">
            {hasDrawing?<canvas width="128" height="128" ref={sample}/>:
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
                <path d="m4 16 13-13a2 2 0 0 1 3 3L7 19l-5 2zM14 6l4 4"/>
              </svg>}
          </span>
          <span>Custom<small>{hasDrawing?'Edit your drawing':'Draw your own'}</small></span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>
        </button>
      </div>}
  </dialog>;
}
