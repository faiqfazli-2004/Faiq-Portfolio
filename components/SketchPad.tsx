import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPen, pointOnDesk, type PencilPhase, type SketchBook, type SketchSurface, type Stroke } from '../lib/sketch';
import type { SpeakerMix } from '../lib/speakers';
import './SketchPad.css';

const palette = [
  ['Ivory','#fff3d5'], ['Honey','#ffbf4c'], ['Coral','#ff785e'],
  ['Mint','#78dfbc'], ['Sky','#88c9ff'], ['Graphite','#251e1b'],
];
const glyphs = {
  undo: 'M9 5 3 11l6 6 M4 11h10a6 6 0 0 1 6 6v2',
  redo: 'M15 5l6 6-6 6 M20 11H10a6 6 0 0 0-6 6v2',
  eraser: 'm4 16 10-12a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-9 10H8l-4-3q-1-1 0-2M8 11l8 7M11 21h11',
  clear: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  pencil: 'm4 16 13-13 4 4-13 13-6 2zM4 16l4 4M14 6l4 4',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  muted: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
};
function Icon({ name }: { name: keyof typeof glyphs }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={glyphs[name]}/></svg>;
}

type Props = {
  phase: PencilPhase;
  book: SketchBook;
  surface: SketchSurface;
  mix: SpeakerMix;
  onReturn: () => void;
};

export default function SketchPad({ phase, book, surface, mix, onReturn }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pen = useRef<ReturnType<typeof createPen> | null>(null);
  const scratch = useRef<ReturnType<SpeakerMix['pencilSound']> | null>(null);
  const current = useRef<{ stroke: Stroke; id: number; time: number } | null>(null);
  const [color, setColor] = useState(palette[0][1]);
  const [size, setSize] = useState(1);
  const [eraser, setEraser] = useState(false);
  const [audible, setAudible] = useState(true);
  const [message, setMessage] = useState('');
  const [, refresh] = useState(0);
  const ready = phase === 'drawing';

  useLayoutEffect(() => {
    const node = dialog.current!, overlay = canvas.current!, desk = surface.desk!;
    const scroll = document.documentElement.style.overflow;
    const top = window.scrollY;
    window.scrollTo(0,0);
    document.documentElement.style.overflow = 'hidden';
    node.showModal();
    const tool = pen.current = createPen(overlay);
    function layout() {
      const rect = desk.getBoundingClientRect();
      Object.assign(overlay.style, { left: rect.x+'px', top: rect.y+'px', width: rect.width+'px', height: rect.height+'px' });
      const scale = Math.min(2, Math.max(1, window.devicePixelRatio), 4096/Math.max(rect.width,rect.height));
      overlay.width = Math.round(rect.width*scale);
      overlay.height = Math.round(rect.height*scale);
      tool.redraw(book.marks);
    }
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(desk);
    window.addEventListener('resize',layout);
    window.addEventListener('scroll',layout);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize',layout);
      window.removeEventListener('scroll',layout);
      document.documentElement.style.overflow = scroll;
      node.close();
      window.scrollTo(0,top);
      scratch.current?.stop();
      scratch.current = null;
      surface.capture = undefined;
    };
  }, [book,surface]);

  function commit() {
    const drawing = current.current;
    if (!drawing) return;
    current.current = null;
    const { stroke } = drawing;
    if (!stroke.points.length) return;
    stroke.points.push(stroke.points[stroke.points.length-1]);
    pen.current!.segment(stroke,stroke.points.length-1);
    refresh(n=>n+1);
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    if (!ready && phase!=='lifting') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const drawing = current.current;
    if (drawing && drawing.id !== event.pointerId) return;
    const native = event.nativeEvent;
    const samples = native.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [native]) {
      const p = pointOnDesk(sample.clientX,sample.clientY,rect,sample.pointerType==='pen' ? sample.pressure : 1);
      surface.x = p.x;
      surface.y = p.y;
      if (!drawing) continue;
      const { stroke } = drawing;
      const last = stroke.points[stroke.points.length-1];
      if (last) {
        const length = Math.hypot((p.x-last.x)*rect.width,(p.y-last.y)*rect.height);
        if (length < .45) continue;
        if (audible) scratch.current?.move(1000*length/Math.max(1,sample.timeStamp-drawing.time),p.pressure);
      }
      drawing.time = sample.timeStamp;
      stroke.points.push(p);
      pen.current!.segment(stroke,stroke.points.length-1);
    }
  }

  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || e.button!==0 || current.current || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const width = (eraser ? [12,26,46] : [2,4,8])[size] / Math.min(rect.width,rect.height);
    const stroke: Stroke = { color: eraser ? null : color, width, points: [] };
    book.add(stroke);
    current.current = { stroke, id:e.pointerId, time:e.timeStamp };
    setMessage('');
    if (audible && !scratch.current && mix.volume) {
      try { scratch.current = mix.pencilSound(); } catch { setAudible(false); }
    }
    draw(e);
  }

  function edit(action: 'undo'|'redo'|'clear') {
    if (!ready) return;
    commit();
    if (action === 'clear') book.add('clear');
    else book[action]();
    pen.current!.redraw(book.marks);
    setMessage('');
    refresh(n=>n+1);
  }

  function save() {
    if (book.blank || !ready) return;
    commit();
    const ink = canvas.current!;
    // Read WebGL immediately after the lens pass. No persistent drawing
    // buffer or UI screenshot is required to export the actual desk.
    surface.capture = desk => {
      const image = document.createElement('canvas');
      image.width = Math.max(desk.width,ink.width);
      image.height = Math.max(desk.height,ink.height);
      const ctx = image.getContext('2d')!;
      ctx.drawImage(desk,0,0,image.width,image.height);
      ctx.drawImage(ink,0,0,image.width,image.height);
      image.toBlob(blob=>{
        if (!blob) { setMessage('Save failed. Try again.'); return; }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'faiq-desk-sketch.png';
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        setMessage('PNG ready');
      });
    };
    surface.refresh?.();
  }

  function leave() {
    commit();
    onReturn();
  }

  return <dialog className="sketch-pad" ref={dialog} aria-labelledby="sketch-title" data-phase={phase}
    onCancel={event=>{event.preventDefault();leave();}}
    onKeyDown={event=>{
      const key = event.key.toLowerCase();
      if ((event.ctrlKey||event.metaKey) && ['z','y','s'].includes(key)) {
        event.preventDefault();
        if (key==='s') save();
        else edit(key==='y'||event.shiftKey?'redo':'undo');
      }
      if (!event.ctrlKey&&!event.metaKey&&!event.altKey && (key==='e'||key==='p')) setEraser(key==='e');
    }}>
    <canvas className="sketch-ink" ref={canvas} data-eraser={eraser} aria-label="Draw on the desk"
      onPointerDown={begin} onPointerMove={draw} onPointerUp={e=>{if(e.pointerId===current.current?.id){draw(e);commit();}}}
      onLostPointerCapture={e=>{if(e.pointerId===current.current?.id)commit();}}/>
    <div className="sketch-heading">
      <h2 id="sketch-title"><Icon name="pencil"/>Sketch mode</h2>
      <button className="sketch-return" onClick={leave}>Return pencil <span aria-hidden>↘</span></button>
    </div>
    <div className="sketch-dock" inert={!ready}>
      <p role="status">{phase==='lifting'?'Picking up the pencil…':phase==='returning'?'Returning the pencil…':message || (book.blank?'Draw anywhere on the desk':'')}</p>
      <div className="sketch-tools">
        <div role="group" aria-label="Pencil colour" className="swatches">
          {palette.map(([name,hex])=><button key={name} aria-label={name} title={name}
            aria-pressed={!eraser && color===hex} onClick={()=>{setColor(hex);setEraser(false);}}>
            <span style={{ backgroundColor:hex }}/></button>)}
        </div>
        <div role="group" aria-label="Stroke width" className="nibs">
          {['Fine','Medium','Bold'].map((name,i)=><button key={name} aria-pressed={i===size} title={name} aria-label={name}
            onClick={()=>setSize(i)}><span style={{width:4+4*i}}/></button>)}
        </div>
        <div role="group" aria-label="Edit drawing" className="sketch-edit">
          <button title="Eraser (E) / Pencil (P)" aria-label="Eraser" aria-pressed={eraser} onClick={()=>setEraser(!eraser)}><Icon name="eraser"/></button>
          <button title="Undo" aria-label="Undo" disabled={!book.marks.length} onClick={()=>edit('undo')}><Icon name="undo"/></button>
          <button title="Redo" aria-label="Redo" disabled={!book.undone.length} onClick={()=>edit('redo')}><Icon name="redo"/></button>
          <button title="Clear drawing" aria-label="Clear drawing" disabled={book.blank} onClick={()=>edit('clear')}><Icon name="clear"/></button>
          <button title="Pencil sound" aria-label="Pencil sound" aria-pressed={audible} onClick={()=>setAudible(!audible)}><Icon name={audible?'sound':'muted'}/></button>
        </div>
        <button className="sketch-save" onClick={save} disabled={book.blank}><Icon name="save"/>Save PNG</button>
      </div>
    </div>
  </dialog>;
}
