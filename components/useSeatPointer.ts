import { useLayoutEffect, useRef, type PointerEvent, type WheelEvent } from 'react';
import { lookCurve, type SeatHit, type SeatSurface, type LookInput, type SeatTarget } from '../lib/seat';
import { sections } from '../lib/content';
import { transports } from '../lib/player';

const hints:Record<string,string>={
  ...transports,
  ALBUM:'Photo album',COFFEE:'Latte art',PEN:'Write a note · Flick to spin',
  PENCIL:'Sketch',left:'Sound · Scroll for volume',right:'Sound · Scroll for volume',
  LAMP:'Change lighting',WINDOW:'Change scenery',
};
type Drag = {
  id:number; x:number; y:number; startX:number; startY:number;
  hit:SeatHit|null; time:number; moved:boolean;
};
type Options = {
  enabled:boolean; surface:SeatSurface; look:LookInput; reduced:boolean;
  menuOpen:boolean; dismiss:()=>void; open:(name:'window'|'records')=>void;
  refresh:()=>void; level:number; wheel:(delta:number)=>void;
};
type Pointer=PointerEvent<HTMLDialogElement>;

export function useSeatPointer({enabled,surface,look,reduced,menuOpen,dismiss,open,refresh,wheel,level}:Options) {
  const drag=useRef<Drag|null>(null);
  const hint=useRef<HTMLSpanElement>(null);
  const volume=useRef({delta:0,last:0});

  const speakerHint='Volume '+Math.round(level*100)+'% · Scroll to adjust';
  useLayoutEffect(()=>{
    const tag=hint.current;
    if(tag?.dataset.speaker==='true')tag.textContent=speakerHint;
  },[speakerHint]);

  function aim(x:number,y:number) {
    if(!enabled||reduced)return;
    look.hold=false;
    look.x=Math.max(-1,Math.min(1,x));
    look.y=Math.max(-1,Math.min(1,y));
    refresh();
  }
  function clear() {
    surface.controls?.hover(null);
    if(hint.current)hint.current.hidden=true;
  }
  function hover(e:Pointer,hit:SeatHit|null) {
    const id=hit?.id;
    const tag=hint.current!;
    surface.controls?.hover(id??null);
    e.currentTarget.style.cursor=hit?.shade?'grab':id?'pointer':'';
    tag.hidden=!id||id==='WINDOW';
    if(!tag.hidden && id){
      const speaker=id==='left'||id==='right';
      tag.dataset.speaker=String(speaker);
      tag.textContent=speaker?speakerHint:hit?.shade?'Change lighting · Drag to aim':hints[id]??'Browse the collection';
      tag.style.left=Math.max(100,Math.min(e.clientX,innerWidth-100))+'px';
      tag.style.top=(e.clientY<65?e.clientY+56:e.clientY-16)+'px';
    }
  }
  function activate(id:SeatTarget,x:number,y:number){
    clear();
    look.hold=true;
    if(id==='WINDOW')open('window');
    else if(sections.some(section=>section===id))open('records');
    else surface.controls?.activate(id,x,y);
  }
  function cancel(e:Pointer) {
    if(drag.current?.id!==e.pointerId)return;
    drag.current=null;
    surface.controls?.cancel();
    e.currentTarget.style.cursor='';
  }

  const events={
    onPointerDown(e:Pointer) {
      if(!enabled||!e.isPrimary||e.button!==0||e.target!==e.currentTarget)return;
      clear();
      if(menuOpen){dismiss();return;}
      const x=e.clientX, y=e.clientY;
      const hit=surface.controls?.hit(x/innerWidth,y/innerHeight)??null;
      drag.current={id:e.pointerId,x,y,startX:look.x,startY:look.y,hit,time:e.timeStamp,moved:false};
      look.hold=true;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e:Pointer) {
      if(!enabled||!e.isPrimary)return;
      const x=e.clientX/innerWidth, y=e.clientY/innerHeight;
      const down=drag.current;
      if(down?.id===e.pointerId){
        if(!down.moved && Math.hypot(e.clientX-down.x,e.clientY-down.y)<(down.hit?.shade?5:8))return;
        down.moved=true;
        if(down.hit?.shade || down.hit?.id==='PEN'){
          e.currentTarget.style.cursor='grabbing';
          if(down.hit.shade)surface.controls?.aim(x,y,false);
        } else if(e.pointerType!=='mouse'){
          aim(down.startX+2*(down.x/innerWidth-x),down.startY+3*(down.y/innerHeight-y));
        }
        return;
      }
      if(e.target!==e.currentTarget||menuOpen){
        e.currentTarget.style.cursor='';
        clear();
        return;
      }
      if(e.pointerType!=='mouse')return;
      const hit=surface.controls?.hit(x,y)??null;
      hover(e,hit);
      // Let small targets stay under the cursor. The room and glass still
      // use the original, gently damped mouse curve.
      if(hit && hit.id!=='WINDOW' && hints[hit.id])look.hold=true;
      else aim(lookCurve(2*x-1),lookCurve(2*y-1));
    },
    onPointerUp(e:Pointer) {
      const down=drag.current;
      if(down?.id!==e.pointerId)return;
      drag.current=null;
      e.currentTarget.style.cursor='';
      if(!enabled||!down.hit)return;
      const x=e.clientX/innerWidth, y=e.clientY/innerHeight;
      const dx=e.clientX-down.x,dy=e.clientY-down.y;
      if(down.moved||Math.hypot(dx,dy)>=8){
        if(down.hit.shade)surface.controls?.aim(x,y,true);
        else if(down.hit.id==='PEN')surface.controls?.flick(dx,dy,e.timeStamp-down.time);
      } else activate(down.hit.id,x,y);
    },
    onPointerCancel:cancel,
    onLostPointerCapture:cancel,
    onPointerLeave(e:Pointer) {
      if(drag.current)return;
      clear();
      if(!menuOpen&&e.pointerType==='mouse')aim(0,0);
    },
    onWheel(e:WheelEvent<HTMLDialogElement>){
      if(!enabled||menuOpen||e.target!==e.currentTarget||e.ctrlKey||e.metaKey)return;
      const id=surface.controls?.hit(e.clientX/innerWidth,e.clientY/innerHeight)?.id;
      if(id!=='left'&&id!=='right')return;
      const v=volume.current;
      if(e.timeStamp-v.last>160 || Math.sign(v.delta)!==Math.sign(e.deltaY))v.delta=0;
      v.last=e.timeStamp;
      v.delta+=e.deltaMode===0?e.deltaY:e.deltaY*40;
      if(Math.abs(v.delta)>=40){wheel(v.delta);v.delta=0;}
    },
  };
  return {events,aim,hint,clear,activate};
}
