import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { foamPen, foamResolution } from '../lib/foam';
import { pointOnDesk, SketchBook, type Mark, type Point, type Stroke } from '../lib/sketch';

const icons={
  milk:'M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12ZM8.5 15a3.5 3.5 0 0 0 3.5 3.5',
  erase:'m3 14 11-11a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3L10 21H8l-5-5a1.5 1.5 0 0 1 0-2Zm5-5 8 8M9 21h12',
  undo:'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',
  redo:'M15 5l6 6-6 6M20 11H10a6 6 0 0 0-6 6v2',
};
function Icon({name}:{name:keyof typeof icons}){
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>;
}

type Props={marks:Mark[];onApply:(marks:Mark[])=>void;onBack:()=>void};

export default function FoamEditor({marks,onApply,onBack}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const cursor=useRef<HTMLSpanElement>(null);
  const pen=useRef<ReturnType<typeof foamPen>|null>(null);
  const active=useRef<{id:number|'keys';stroke:Stroke}|null>(null);
  const position=useRef<Point>({x:.5,y:.5,pressure:1});
  const [erase,setErase]=useState(false);
  const [size,setSize]=useState(7);
  const [,refresh]=useState(0);
  // Edit a private history so Back and Escape never change the applied cup.
  const [book]=useState(()=>{
    const draft=new SketchBook();
    draft.marks=marks.slice();
    return draft;
  });

  useLayoutEffect(()=>{
    pen.current=foamPen(canvas.current!,book.marks);
    canvas.current!.focus({preventScroll:true});
  },[book]);

  function move(point:Point){
    position.current=point;
    const style=cursor.current!.style;
    style.left=point.x*100+'%';
    style.top=point.y*100+'%';
    const stroke=active.current?.stroke;
    if(!stroke)return;
    stroke.points.push(point);
    pen.current!.segment(stroke,stroke.points.length-1);
  }

  function begin(id:number|'keys',point:Point){
    if(active.current||(erase&&book.blank))return;
    active.current={id,stroke:{color:erase?null:'#ffedc9',width:size/100,points:[]}};
    move(point);
  }

  function finish(){
    if(!active.current)return;
    // The smoothing curve ends at the midpoint of its last two samples.
    move(position.current);
    book.add(active.current.stroke);
    active.current=null;
    refresh(n=>n+1);
  }

  function draw(e:PointerEvent<HTMLCanvasElement>){
    if(active.current&&active.current.id!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect();
    const samples=e.nativeEvent.getCoalescedEvents?.();
    for(const p of samples?.length?samples:[e.nativeEvent]){
      move(pointOnDesk(p.clientX,p.clientY,rect,p.pointerType==='pen'?p.pressure:1));
    }
  }

  function edit(action:'undo'|'redo'|'clear'){
    finish();
    if(action==='clear')book.add('clear');
    else book[action]();
    pen.current!.redraw(book.marks);
    refresh(n=>n+1);
  }

  function steer(e:KeyboardEvent<HTMLCanvasElement>){
    if(active.current&&active.current.id!=='keys')return;
    if(e.key!==' '&&!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    if(Math.hypot(position.current.x-.5,position.current.y-.5)>.5)move({x:.5,y:.5,pressure:1});
    if(e.key===' '){
      if(!e.repeat)begin('keys',position.current);
      return;
    }
    const step=e.shiftKey ? .05 : .0125;
    const x=position.current.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0);
    const y=position.current.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0);
    if(Math.hypot(x-.5,y-.5)<=.5)move({x,y,pressure:1});
  }

  function apply(){
    finish();
    onApply(book.marks.slice(book.marks.lastIndexOf('clear')+1));
  }

  return <div className="foam-editor" onKeyDown={e=>{
    const key=e.key.toLowerCase();
    if((e.ctrlKey||e.metaKey)&&(key==='z'||key==='y')){
      e.preventDefault();
      edit(key==='y'||e.shiftKey?'redo':'undo');
    }
  }}>
    <div className="foam-cup">
      <canvas ref={canvas} width={foamResolution} height={foamResolution} tabIndex={0}
        aria-label="Draw latte art" aria-describedby="foam-hint"
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0||active.current)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          begin(e.pointerId,pointOnDesk(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect(),e.pointerType==='pen'?e.pressure:1));
        }}
        onPointerMove={draw}
        onPointerUp={e=>{if(active.current?.id===e.pointerId){draw(e);finish();}}}
        onLostPointerCapture={e=>{if(active.current?.id===e.pointerId)finish();}}
        onKeyDown={steer} onKeyUp={e=>{if(e.key===' '&&active.current?.id==='keys')finish();}}
        onBlur={()=>{if(active.current?.id==='keys')finish();}}/>
      <span ref={cursor} className="foam-tip" data-erase={erase} style={{width:size+'%'}}/>
    </div>
    <p id="foam-hint"><span>Draw directly on the coffee.</span><span>Use arrows to move. Hold Space to draw.</span></p>
    <div className="foam-tools">
      <button aria-pressed={!erase} onClick={()=>setErase(false)}><Icon name="milk"/>Milk</button>
      <button aria-pressed={erase} onClick={()=>setErase(true)}><Icon name="erase"/>Erase</button>
      <button aria-label="Undo" title="Undo" disabled={!book.marks.length} onClick={()=>edit('undo')}><Icon name="undo"/></button>
      <button aria-label="Redo" title="Redo" disabled={!book.undone.length} onClick={()=>edit('redo')}><Icon name="redo"/></button>
      <button onClick={()=>edit('clear')} disabled={book.blank}>Clear</button>
    </div>
    <label className="foam-size">Brush size
      <input type="range" min="2" max="18" value={size} onChange={e=>setSize(e.currentTarget.valueAsNumber)}/>
      <span aria-hidden="true"><i style={{width:size*1.3}}/></span>
    </label>
    <div className="foam-actions">
      <button onClick={onBack}>Back</button>
      <button disabled={book.blank} onClick={apply}>Apply to cup</button>
    </div>
  </div>;
}
