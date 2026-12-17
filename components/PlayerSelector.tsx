import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { elapsedTime, finishIds, finishes, players, type Finish, type Player, type PlayerChoice } from '../lib/player';
import './PlayerSelector.css';

type FinishProps={finish:Finish; onFinish:(id:Finish)=>void};
export type SelectorProps = FinishProps & { choice:PlayerChoice; onChoose:(player:Player)=>void };

const playerIds=Object.keys(players) as Player[];

function MediaIcon({player}:{player:Player}){
  if(player!=='cassette')return <i className={'player-disc '+player} aria-hidden="true"/>;
  return <svg width="23" height="18" viewBox="0 0 46 36" aria-hidden="true">
    <rect x="1" y="2" width="44" height="32" rx="4" fill="#302a26" stroke="#b9a891" strokeWidth="1.5"/>
    <rect x="5" y="6" width="36" height="19" rx="2" fill="#ead9bc"/>
    <path fill="#b54b2f" d="M5 9h36v4H5z"/>
    <rect x="9" y="13" width="28" height="10" rx="5" fill="#201c19"/>
    <g fill="none" stroke="#f1e4cd" strokeWidth="3">
      <circle cx="15" cy="18" r="2.8"/><circle cx="31" cy="18" r="2.8"/>
    </g>
    <path fill="#847567" d="M10 33l2-5h22l2 5z"/>
  </svg>;
}

type Menu='player'|'finish';

export default function PlayerSelector({choice,onChoose,finish,onFinish}:SelectorProps) {
  const {current,requested,failed}=choice;
  const loading=current!==requested;
  const player=players[requested].title;
  const palette=finishes[requested];
  const sample=(id:Finish)=><i className="finish-sample" style={{backgroundColor:palette[id].colour}} aria-hidden="true"/>;
  const [open,setOpen]=useState<Menu|null>(null);
  const id=useId();
  const panel=useRef<HTMLDivElement>(null);
  function dismiss(){
    panel.current?.querySelector<HTMLButtonElement>('[aria-expanded=true]')?.focus({preventScroll:true});
    setOpen(null);
  }
  useEffect(()=>{
    if(!open)return;
    panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus({preventScroll:true});
    function outside(e:PointerEvent){
      if(!panel.current?.contains(e.target as Node))setOpen(null);
    }
    document.addEventListener('pointerdown',outside);
    return ()=>document.removeEventListener('pointerdown',outside);
  },[open]);

  function trigger(menu:Menu,description:string,children:ReactNode){
    return <button type="button" className={menu+'-trigger'} aria-label={description} title={description}
      aria-busy={menu==='player'?loading:undefined} aria-expanded={open===menu}
      aria-controls={open===menu?id:undefined} onClick={()=>setOpen(open===menu?null:menu)}>
      {children}
      <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4"/>
      </svg>
    </button>;
  }

  function options<T extends string>(title:string,keys:readonly T[],value:T,onChange:(value:T)=>void,render:(key:T)=>ReactNode){
    return <fieldset key={open} className={'picker-options '+open+'-options'} id={id}>
      <legend>{title}</legend>
      {keys.map(key=><label key={key}>
        <input type="radio" name={id} value={key} checked={value===key} onChange={()=>onChange(key)}
          onClick={e=>{if(e.detail>0&&window.matchMedia('(max-width:600px)').matches)dismiss();}}/>
        {render(key)}
        {key===value&&<span aria-hidden="true">✓</span>}
      </label>)}
    </fieldset>;
  }

  return <div className="player-picker" ref={panel}
    onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(null);}}
    onKeyDown={e=>{
      if(!open)return;
      e.stopPropagation();
      if(e.key==='Escape'||(e.key==='Enter'&&e.target instanceof HTMLInputElement)){
        e.preventDefault();
        dismiss();
      }
    }}>
    {trigger('player','Player, '+player,<><span>Player</span>{player}</>)}
    {trigger('finish',player+' finish, '+finish+' · '+palette[finish].name,<><span>Finish</span>{sample(finish)}</>)}
    <div className="picker-panel" data-menu={open}>
      {open==='player'&&options('Player',playerIds,requested,onChoose,
        key=><><MediaIcon player={key}/>{players[key].title}</>)}
      {open==='finish'&&options(player+' finish',finishIds,finish,onFinish,
        key=><>{sample(key)}<b>{key}</b>{palette[key].name}</>)}
      <div role="status">{loading?'Loading '+player+'…':failed?
        <button onClick={()=>onChoose(failed)}>Couldn’t load {players[failed].title}. Retry ↗</button>:null}</div>
    </div>
  </div>;
}

// A legible companion to the physical LEDs on small screens. Update just
// this text when a whole second changes, without re-rendering the portfolio.
export function TrackTime({audio,seek=false}:{audio:RefObject<HTMLAudioElement|null>;seek?:boolean}) {
  const [position,setPosition]=useState(()=>Math.floor(audio.current?.currentTime??0));
  const [duration,setDuration]=useState(0);
  const time=elapsedTime(position);
  useEffect(()=>{
    const player=audio.current;
    if(!player)return;
    const update=()=>{
      setPosition(Math.floor(player.currentTime));
      setDuration(Number.isFinite(player.duration)?Math.floor(player.duration):0);
    };
    const events=['timeupdate','seeking','seeked','emptied','ended','durationchange'];
    update();
    for(const event of events)player.addEventListener(event,update);
    return ()=>{for(const event of events)player.removeEventListener(event,update);};
  },[audio]);
  return <span className="track-time">{time}
    {seek&&duration>0&&<>
      <input type="range" min={0} max={duration} step={1} value={position}
        aria-label="Track position" aria-valuetext={time+' of '+elapsedTime(duration)}
        onChange={event=>{if(audio.current)audio.current.currentTime=event.currentTarget.valueAsNumber;}}/>
      {elapsedTime(duration)}
    </>}
  </span>;
}
