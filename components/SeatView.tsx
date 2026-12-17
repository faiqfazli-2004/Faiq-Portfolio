import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { clickWindow, countPresses, homeDelay, type SeatSurface, type LookInput, type SeatPhase } from '../lib/seat';
import { useSeatPointer } from './useSeatPointer';
import { seasons, savedSeason, viewKey, type Season } from '../lib/windowScenes';
import { sections } from '../lib/content';
import { canChangeRecord, type State, type Section } from '../lib/machine';
import PlayerSelector, { TrackTime, type SelectorProps } from './PlayerSelector';
import { players } from '../lib/player';
import './SeatView.css';

export function useSeat() {
  const [surface]=useState<SeatSurface>(()=>({}));
  const [season,setSeason]=useState<Season>('Rain');
  useEffect(()=>{
    try{setSeason(savedSeason(localStorage.getItem(viewKey)));}catch{/* Private mode. */}
  },[]);
  function changeSeason(name:Season){
    setSeason(name);
    try{localStorage.setItem(viewKey,name);}catch{/* Keep the current session usable. */}
  }
  const [phase,setPhase]=useState<SeatPhase>('desk');
  const [hint,setHint]=useState(false);
  const [look]=useState<LookInput>(()=>({x:0,y:0}));
  const presses=useRef<number[]>([]);
  const timer=useRef<number|undefined>(undefined);
  const logo=useRef<HTMLButtonElement>(null);

  function clear() {
    window.clearTimeout(timer.current);
    presses.current=[];
    setHint(false);
  }
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);

  function press(home:()=>void, enter:()=>void) {
    if (phase!=='desk') return;
    window.clearTimeout(timer.current);
    const now=performance.now();
    const times=presses.current=countPresses(presses.current,now);
    if (times.length===5) {
      clear();
      look.x=look.y=0;
      look.hold=false;
      enter();
      setPhase('entering');
      return;
    }
    setHint(times.length===4);
    // Give an ordinary Home press a short grace period. Once a second
    // press arrives, never stop the record for an incomplete sequence.
    timer.current=window.setTimeout(()=>{
      clear();
      if (times.length===1) home();
    },times.length===1 ? homeDelay : clickWindow-(now-times[0]));
  }
  function arrived(direction:SeatPhase) {
    setPhase(current=>current!==direction ? current : direction==='entering'?'seated':'desk');
  }
  function reset() {
    clear();
    setPhase('desk');
  }
  return {phase,surface,season,changeSeason,look,logo,hint,press,clear,reset,arrived,
    leave:()=>setPhase(p=>p==='desk'?'desk':'leaving')};
}

type Menu = 'desk'|'window'|'records';
type Props = {
  selector:SelectorProps; audio:RefObject<HTMLAudioElement|null>;
  phase:SeatPhase; look:LookInput; surface:SeatSurface; leave:()=>void;
  logo:RefObject<HTMLButtonElement|null>; refresh:()=>void; reduced:boolean;
  season:Season; changeSeason:(season:Season)=>void;
  state:State; onRecord:(id:Section)=>void; eject:()=>void; togglePlay:()=>void;
  playing:boolean; loading:boolean; error:string; busy:boolean; album:boolean;
  wheel:(delta:number)=>void; volume:number; resetLamp:()=>void;
};

const symbols={
  Rain:'M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 2 6M9 13l-2 5m7-5-3 8m8-4-1 3',
  Summer:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  Autumn:'M3 21 14 10m-9 9C-2 5 14 7 21 2c1 13-6 20-16 17Z',
  Snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3M4 11l3-2-1-4m12 14-1-4 3-2M4 13l3 2-1 4M18 5l-1 4 3 2',
  Desk:'M3 11h18v3H3zM5 14v7m14-7v7M6 11V4h5l2 4H9l2-4M16 8h3v3',
};
function Icon({name}:{name:keyof typeof symbols}) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={symbols[name]}/></svg>;
}

export default function SeatView(props:Props) {
  const {phase,look,leave,logo,refresh,reduced,surface,season,state,busy}=props;
  const format=players[props.selector.choice.current];
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement|null>(null);
  const [menu,setMenu]=useState<Menu|null>(null);
  const ready=phase==='seated';
  const record=state.phase!=='idle';
  const canPlay=['ready','open','paused','stopped'].includes(state.phase)&&!props.loading;
  const label=props.loading?'Loading':canPlay?(props.playing?'Pause':'Play'):state.phase==='returning'?'Returning':'Loading';
  const interactive=ready&&!busy;

  useLayoutEffect(()=>{
    const node=dialog.current!, old=document.documentElement.style.overflow;
    const button=logo.current;
    document.documentElement.style.overflow='hidden';
    node.showModal();
    // The 3D surface already acts on pointerup. Suppress the subsequent
    // synthetic click so it cannot activate a newly opened dialog underneath
    // the finger. Leave native buttons, sliders and menus alone.
    const touch=(e:TouchEvent)=>{if(e.target===node&&e.cancelable)e.preventDefault();};
    node.addEventListener('touchstart',touch,{passive:false});
    return ()=>{
      node.removeEventListener('touchstart',touch);
      node.close();
      document.documentElement.style.overflow=old;
      button?.focus({preventScroll:true});
    };
  },[logo]);

  function dismiss(){
    setMenu(null);
    trigger.current?.focus({preventScroll:true});
  }
  function open(name:Menu) {
    look.hold=true;
    pointer.clear();
    if(menu===name){dismiss();return;}
    trigger.current=dialog.current?.querySelector(name==='window'?'.seat-weather':'.seat-objects')??null;
    setMenu(name);
  }
  useLayoutEffect(()=>{
    if(menu)dialog.current?.querySelector<HTMLButtonElement>('.seat-list button:not(:disabled)')?.focus({preventScroll:true});
  },[menu]);
  const pointer=useSeatPointer({enabled:interactive,surface,look,reduced,menuOpen:!!menu,
    dismiss,open,refresh,wheel:props.wheel,level:props.volume});
  function escape() {if(menu)dismiss();else leave();}
  const actions=[
    ['left','Speakers'],['LAMP','Change lighting'],['COFFEE','Latte art'],
    ['ALBUM','Photo album'],['PENCIL','Sketch'],['PEN','Write a note'],
  ] as const;

  return <dialog className="seat-view" ref={dialog} aria-label="Seated desk view" data-busy={busy}
    {...pointer.events}
    onCancel={e=>{e.preventDefault();escape();}}
    onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();escape();return;}
      if(e.altKey||e.metaKey||e.ctrlKey||reduced||menu)return;
      const {aim}=pointer;
      switch(e.key) {
        case 'ArrowLeft': aim(look.x-.16,look.y);break;
        case 'ArrowRight': aim(look.x+.16,look.y);break;
        case 'ArrowUp': aim(look.x,look.y-.16);break;
        case 'ArrowDown': aim(look.x,look.y+.16);break;
        case 'Home': aim(0,0);break;
        default: return;
      }
      e.preventDefault();
    }}>
    <button className="seat-return" aria-label="Return to desk view" aria-disabled={phase==='leaving'}
      onClick={leave}
      onPointerUp={e=>{
        if(e.isPrimary && e.pointerType==='touch' && e.currentTarget.contains(document.elementFromPoint(e.clientX,e.clientY))) leave();
      }}>
      <span aria-hidden="true">↖</span> {phase==='leaving'?'Returning to desk…':'Return to desk view'}
    </button>
    {ready&&<>
      <div className="seat-tools" onFocusCapture={e=>{
        if(menu&&e.target.closest('.player-picker'))setMenu(null);
      }}>
        <PlayerSelector {...props.selector}/>
        <button className="seat-weather" aria-label={'Window scenery, '+season} aria-expanded={menu==='window'}
          onClick={()=>open('window')}><Icon name={season}/>{season}<span aria-hidden="true">⌄</span></button>
        <button className="seat-objects" aria-expanded={menu==='desk'||menu==='records'}
          onClick={()=>open(menu==='records'?'records':'desk')}><Icon name="Desk"/>Desk</button>
        {menu&&<section className="seat-list" aria-label={menu==='window'?'Window scenery':menu==='records'?format.collection:'Desk objects'}>
          {menu==='window'&&seasons.map((name,i)=>
            <button key={name} data-season={name} aria-pressed={name===season} onClick={()=>{props.changeSeason(name);dismiss();}}>
              <span className="seat-sample" style={{backgroundPosition:'center '+(i/3*100)+'%'}}/>
              {name}{season===name&&<span aria-hidden="true">✓</span>}
            </button>)}
          {menu==='desk'&&<>
            <button onClick={()=>open('records')}>{format.collection} <span aria-hidden="true">›</span></button>
            {actions.map(([id,name])=><button key={id} disabled={id==='ALBUM'&&!props.album}
              onClick={()=>{dismiss();pointer.activate(id,.65,.55);}}>{name}</button>)}
            <button onClick={()=>{props.resetLamp();dismiss();}}>Reset lamp aim</button>
          </>}
          {menu==='records'&&sections.map((name,i)=>
            <button key={name} data-record={name} disabled={!canChangeRecord(state)} aria-pressed={record&&state.section===name}
              onClick={()=>{props.onRecord(name);dismiss();}}>
              <small>0{i+1}</small>{name}{record&&state.section===name&&<span aria-hidden="true">✓</span>}
            </button>)}
        </section>}
      </div>
      {record&&<div className="seat-track">
        {props.error&&<span role="alert">{props.error}</span>}
        <button onClick={props.togglePlay} disabled={!canPlay} aria-label={label+' '+state.section}>
          <span aria-hidden="true">{props.playing?'Ⅱ':canPlay?'▷':'…'}</span>{state.section}
        </button>
        <TrackTime audio={props.audio}/>
        <button onClick={props.eject} disabled={state.phase==='returning'} aria-label={format.item==='record'?'Return record':'Eject '+format.item}>⏏</button>
      </div>}
    </>}
    <span className="seat-hint" ref={pointer.hint} hidden aria-hidden="true"/>
    <span className="seat-status" role="status">{ready?'Seated view. Use Desk to choose an object. '+(reduced?'':'Use the arrow keys to look around. ')+'Press Escape to return.':''}</span>
  </dialog>;
}
