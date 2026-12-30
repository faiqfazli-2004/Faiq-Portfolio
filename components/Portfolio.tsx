'use client';
import dynamic from 'next/dynamic';
import { Component, useEffect, useReducer, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { clearFailedAsset, preloadWorld } from '../three/worldAssets';
import PlayerSelector, { TrackTime } from './PlayerSelector';
import { defaultFinishes, defaultPlayer, finishKey, isTransport, players, savedFinishes, transports,
 type Finish, type Player, type Transport } from '../lib/player';
import SketchPad from './SketchPad';
import PenNote from './PenNote';
import SeatView, { useSeat } from './SeatView';
import { SketchBook, type PencilPhase, type SketchSurface } from '../lib/sketch';
import FoamPicker from './FoamPicker';
import { useSpeakers } from './useSpeakers';
import SoundPanel, { SoundIcon } from './SoundPanel';
import type { DeskHover } from '../three/hover';
import type { LatteArt } from '../lib/foam';
import LampControls from './LampControls';
import { defaultAim } from '../lib/lamp';
import { initial, reducer, canSelect, canChangeRecord, canChangeTrack, type Section } from '../lib/machine';
import { sections, content, audioTracks } from '../lib/content';
import { createSoundEffects, type SoundEffect } from '../lib/soundEffects';
import PhotoAlbum from './PhotoAlbum';
import type { AlbumPage } from '../lib/album';
import SectionContent from './SectionContent';
const World = dynamic(()=>import('../three/World'),{ssr:false});
type PlaybackStatus='idle'|'loading'|'playing'|'paused'|'stopped'|'error';
function playbackErrorMessage(error:unknown,mediaError:MediaError|null){
 const name=error instanceof Error?error.name:'';
 if(name==='NotAllowedError')return 'Playback was blocked by the browser. Activate PLAY again to allow audio.';
 if(name==='NotSupportedError'||mediaError?.code===4)return 'This track is missing or uses a format this browser cannot play. You can continue reading.';
 if(mediaError?.code===2)return 'The track could not be loaded because of a network error. You can continue reading.';
 return 'The track could not be played. You can continue reading.';
}
function PlaybackControls({audio,section,status,error,volume,busy,onPlay,onPause,onStop,onVolumeChange}:{audio:React.RefObject<HTMLAudioElement|null>;section:Section;status:PlaybackStatus;error:string;volume:number;busy:boolean;onPlay:()=>void;onPause:()=>void;onStop:()=>void;onVolumeChange:(volume:number)=>void}){
 const track=audioTracks[section];
 const statusText=error||(busy?'Stopping playback.':{idle:`${track.title} is ready. Press PLAY to start.`,loading:`Starting ${track.title}…`,playing:`Playing ${track.title}.`,paused:`${track.title} paused.`,stopped:`${track.title} stopped.`,error:'Audio unavailable. You can continue reading.'}[status]);
 return <section className="playback" aria-label={`${track.title} audio controls`}>
  <p className="playback-track">{track.title} / AUDIO <TrackTime audio={audio} seek/></p>
  {status==='playing'?<button onClick={onPause}>PAUSE Ⅱ</button>:<button onClick={onPlay} disabled={status==='loading'||busy}>{status==='loading'?'STARTING…':status==='paused'?'RESUME ▷':'PLAY ▷'}</button>}
  <button onClick={onStop} disabled={status==='idle'||status==='stopped'||busy}>STOP ■</button>
  <label className="volume-control">VOLUME <input type="range" min="0" max="1" step="0.01" value={volume} onChange={event=>onVolumeChange(Number(event.currentTarget.value))} aria-label="Master volume" aria-valuetext={Math.round(volume*100)+'%'}/></label>
  <p className="audio-status" role={error?'alert':'status'} aria-live={error?'assertive':'polite'}>{statusText}</p>
 </section>;
}
class SceneBoundary extends Component<{children:ReactNode;onError:()=>void},{failed:boolean}> {
 state={failed:false}; static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error){clearFailedAsset(error);this.props.onError();}
 render(){return this.state.failed?null:this.props.children;}
}
export default function Portfolio({pages}:{pages:AlbumPage[]}){
 const seat=useSeat();
 const [choice,setChoice]=useState(defaultPlayer);
 const format=players[choice.current];
 const vinyl=choice.current==='turntable';
 const choosePlayer=(requested:Player)=>setChoice(previous=>({current:previous.current,requested}));
 const [finishes,setFinishes]=useState(defaultFinishes);
 useEffect(()=>{
  try{setFinishes(savedFinishes(localStorage.getItem(finishKey)));}catch{/* Storage can be disabled. */}
 },[]);
 function chooseFinish(finish:Finish){
  const next={...finishes,[choice.requested]:finish};
  setFinishes(next);
  try{localStorage.setItem(finishKey,JSON.stringify(next));}catch{/* The choice still works for this visit. */}
 }
 const selector={choice,onChoose:choosePlayer,finish:finishes[choice.requested],onFinish:chooseFinish};
 const [writing,setWriting]=useState(false);
 const penButton=useRef<HTMLButtonElement>(null);
 const [sketch,setSketch]=useState<PencilPhase>('closed');
 const [book]=useState(()=>new SketchBook());
 const [surface]=useState<SketchSurface>(()=>({x:.7,y:.48,desk:null}));
 const sketchButton=useRef<HTMLButtonElement>(null);
 const [foam,setFoam]=useState<LatteArt>({selected:'Love',marks:[]}),[pickingFoam,setPickingFoam]=useState(false);
 const foamButton=useRef<HTMLButtonElement>(null);
 const [lampAim,setLampAim]=useState(defaultAim);
 const [albumOpen,setAlbumOpen]=useState(false);
 const albumButton=useRef<HTMLButtonElement>(null);
 const [state,dispatch]=useReducer(reducer,initial);
 const container=useRef<HTMLDivElement>(null),sectionCloseButton=useRef<HTMLButtonElement>(null),selectionAccepted=useRef(false),previousSectionView=useRef(state.sectionView),focusAfterSectionClose=useRef<HTMLElement|null>(null);
 const [requested,setRequested]=useState(false),[revealed,setRevealed]=useState(false);
 const [focus,setFocus]=useState<Section|null>(null);
 const [entered,setEntered]=useState(false),[ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 const [flat,setFlat]=useState(false),[flatSection,setFlatSection]=useState<Section>('WORK');
 const [mood,setMood]=useState(2),[systemReduced,setSystemReduced]=useState(false),[manualReduced,setManualReduced]=useState(false);
 const [hover,setHover]=useState<DeskHover|null>(null),[audioError,setAudioError]=useState(''),[playback,setPlayback]=useState<PlaybackStatus>('idle');
 const audio=useRef<HTMLAudioElement|null>(null),lastFocus=useRef<HTMLElement|null>(null);
 const soundEffects=useRef<ReturnType<typeof createSoundEffects>|null>(null),hoverSoundTarget=useRef<DeskHover|null>(null),stopSoundRevision=useRef(-1);
 const sound=useSpeakers(audio,soundEffects);
 const {volume,changeVolume}=sound;
 const soundActive=volume>0&&(playback==='playing'||sound.ambient);
 const overSpeaker=hover==='left'||hover==='right';
 const enterButton=useRef<HTMLButtonElement>(null),skipButton=useRef<HTMLButtonElement>(null),firstSectionButton=useRef<HTMLButtonElement>(null),playButton=useRef<HTMLButtonElement>(null);
 const focusOnReveal=useRef<HTMLElement|null>(null),focusReadingOnModeChange=useRef(false),focusLandingOnModeChange=useRef(false),focusPlayWhenReady=useRef<HTMLElement|null>(null);
 const displaySection=flat?flatSection:state.section;
 const playbackStatus=useRef<PlaybackStatus>('idle'),playRequest=useRef(0),phase=useRef(state.phase),currentSection=useRef(displaySection);
 const active=state.phase==='starting'||state.phase==='open'||state.phase==='paused'||state.phase==='stopping'||state.phase==='stopped';
 const selectable=ready&&!failed&&canSelect(state),sectionVisible=state.sectionView!=='closed';
 const reduced=systemReduced||manualReduced;
 const seated=seat.phase==='seated';
 const coffeeAvailable=revealed&&!flat&&!failed&&(seated||canSelect(state));
 const albumAvailable=pages.length>0&&(flat||coffeeAvailable);
 const sketchAvailable=revealed&&!flat&&!failed&&(seated||(!sectionVisible&&(selectable||state.phase==='ready')));
 const penAvailable=sketchAvailable&&sketch==='closed'&&!albumOpen&&!pickingFoam&&!sound.panel&&!writing;
 function openNote(){
  if(!penAvailable)return;
  clearPendingFocus();
  handleHover(null);
  setFocus(null);
  setWriting(true);
  playSoundEffect('pageFlip');
 }
 function closeNote(){
  setWriting(false);
  requestAnimationFrame(()=>penButton.current?.focus({preventScroll:true}));
 }
 function openSketch(x=.7,y=.48){
  if(!sketchAvailable||sketch!=='closed'||!surface.desk)return;
  clearPendingFocus();
  setHover(null);
  setFocus(null);
  surface.x=x;
  surface.y=y;
  setSketch('lifting');
 }
 function pencilArrived(){
  setSketch(current=>current==='lifting'?'drawing':current==='returning'?'closed':current);
  if(sketch==='returning')requestAnimationFrame(()=>sketchButton.current?.focus({preventScroll:true}));
 }
 function openCoffee(){if(coffeeAvailable){clearPendingFocus();setPickingFoam(true);}}
 function closeCoffee(){setPickingFoam(false);requestAnimationFrame(()=>foamButton.current?.focus({preventScroll:true}));}
 function openAlbum(){if(albumAvailable){initializeSoundEffects();clearPendingFocus();setAlbumOpen(true);}}
 function closeAlbum(){setAlbumOpen(false);requestAnimationFrame(()=>albumButton.current?.focus({preventScroll:true}));}
 phase.current=state.phase;
 currentSection.current=displaySection;
 const setPlaybackStatus=(status:PlaybackStatus)=>{playbackStatus.current=status;setPlayback(status);};
 const moodNames=['DAY','EVENING','NIGHT','CINEMATIC'];
 const initializeSoundEffects=()=>{
  if(!soundEffects.current){
   soundEffects.current=createSoundEffects();
   soundEffects.current.setVolume(volume);
  }
 };
 const playSoundEffect=(effect:SoundEffect)=>soundEffects.current?.play(effect);
 const handleHover=(section:DeskHover|null)=>{
  if(hoverSoundTarget.current===section)return;
  hoverSoundTarget.current=section;
  setHover(section);
  if(section){setFocus(null);if(!reduced)playSoundEffect('uiHover');}
 };
 const clearPendingFocus=()=>{focusOnReveal.current=null;focusPlayWhenReady.current=null;focusAfterSectionClose.current=null;};
 const stopAudio=(status:PlaybackStatus='stopped')=>{playRequest.current++;soundEffects.current?.stop('vinylStart');const player=audio.current;if(player){player.pause();player.currentTime=0;}setPlaybackStatus(status);};
 const select=(section:Section,keyboard=false)=>{
  if(flat){clearPendingFocus();setFlatSection(section);return;}
  if(!(seated?canChangeRecord(state):selectable)||selectionAccepted.current)return;
  if(seated&&state.phase!=='idle'&&section===state.section)return;
  selectionAccepted.current=true;focusOnReveal.current=null;
  lastFocus.current=document.querySelector<HTMLButtonElement>(`nav button[data-section="${section}"]`);
  const reopening=state.phase!=='idle'&&section===state.section;
  focusPlayWhenReady.current=!reopening&&keyboard&&document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(!reopening&&state.phase!=='idle')stopAudio();
  dispatch({type:'SELECT',section,seated});
  if(!reopening)playSoundEffect('uiSelect');
 };
 const close=()=>{clearPendingFocus();stopAudio();dispatch({type:'CLOSE'});};
 const hideSection=()=>{clearPendingFocus();focusAfterSectionClose.current=document.activeElement instanceof HTMLElement?document.activeElement:null;dispatch({type:'HIDE_SECTION'});};
 function brandPress(){
  if(flat){setFlatSection('WORK');return;}
  if(!revealed||!ready||failed){close();return;}
  seat.press(close,()=>{
   clearPendingFocus();
   setFocus(null);
   handleHover(null);
   if(!reduced)sound.mix.chairSound();
  });
 }
 const failScene=()=>{seat.reset();setWriting(false);setSketch('closed');sound.leaveDesk();clearPendingFocus();stopAudio();setFailed(true);setReady(false);hoverSoundTarget.current=null;dispatch({type:'RESET'});};
 function skip(event?:MouseEvent<HTMLButtonElement>){seat.reset();sound.leaveDesk();clearPendingFocus();stopAudio();hoverSoundTarget.current=null;focusReadingOnModeChange.current=!!event?.currentTarget.matches(':focus-visible');focusLandingOnModeChange.current=false;setFlatSection(state.section);setHover(null);setFocus(null);document.body.style.cursor='';dispatch({type:'RESET'});setFlat(true);setEntered(true);setRequested(false);setReady(false);}
 function enterScene(event?:MouseEvent<HTMLButtonElement>){setChoice(defaultPlayer);initializeSoundEffects();clearPendingFocus();stopAudio('idle');hoverSoundTarget.current=null;focusLandingOnModeChange.current=!!event?.currentTarget.matches(':focus-visible');focusReadingOnModeChange.current=false;setEntered(false);setRequested(false);setReady(false);setRevealed(false);setFlat(false);setFailed(false);dispatch({type:'RESET'});}
 useEffect(()=>{const q=matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setSystemReduced(q.matches);update();q.addEventListener('change',update);return()=>q.removeEventListener('change',update);},[]);
 useEffect(()=>{if(state.phase==='idle'&&!sectionVisible)lastFocus.current?.focus();},[state.phase,sectionVisible]);
 useEffect(()=>{selectionAccepted.current=false;},[state.revision,state.viewRevision]);
 useEffect(()=>{if(!selectable){hoverSoundTarget.current=null;setHover(null);setFocus(null);document.body.style.cursor='';}},[selectable]);
 useEffect(()=>{
  const previous=previousSectionView.current;previousSectionView.current=state.sectionView;
  if(state.sectionView==='opening'&&previous==='closed')container.current?.querySelector('.record-panel')?.scrollTo(0,0);
  if(state.sectionView==='open'&&previous==='opening'&&document.activeElement===document.body)sectionCloseButton.current?.focus({preventScroll:true});
  if(state.sectionView==='closed'&&selectable&&focusAfterSectionClose.current){
   const expected=focusAfterSectionClose.current;focusAfterSectionClose.current=null;
   if(document.activeElement===document.body||document.activeElement===expected)lastFocus.current?.focus();
  }
 },[state.sectionView,selectable]);
 useEffect(()=>{
  if(flat){window.scrollTo(0,0);if(focusReadingOnModeChange.current){document.querySelector<HTMLElement>('.flat-content #section-title')?.focus();focusReadingOnModeChange.current=false;}}
  else if(focusLandingOnModeChange.current){enterButton.current?.focus();focusLandingOnModeChange.current=false;}
 },[flat,flatSection]);
 useEffect(()=>{if(!revealed||!focusOnReveal.current)return;const expectedFocus=focusOnReveal.current;focusOnReveal.current=null;if(document.activeElement===document.body||document.activeElement===expectedFocus)firstSectionButton.current?.focus();},[revealed]);
 useEffect(()=>{if(state.phase==='ready'&&focusPlayWhenReady.current){const expectedFocus=focusPlayWhenReady.current;focusPlayWhenReady.current=null;if(document.activeElement===document.body||document.activeElement===expectedFocus)playButton.current?.focus();}else if(state.phase==='idle')focusPlayWhenReady.current=null;},[state.phase]);
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{
  if(e.key!=='Escape'||e.defaultPrevented||flat||seat.phase!=='desk'||albumOpen||pickingFoam||sound.panel||writing||sketch!=='closed')return;
  e.preventDefault();
  if(state.sectionView!=='closed')hideSection();else close();
 };window.addEventListener('keydown',fn);return()=>window.removeEventListener('keydown',fn);},[flat,state.sectionView,albumOpen,pickingFoam,sound.panel,writing,sketch,seat.phase]);
 useEffect(()=>{const player=audio.current;if(!player)return;playRequest.current++;player.pause();player.currentTime=0;setAudioError('');setPlaybackStatus('idle');},[displaySection]);
 useEffect(()=>()=>{playRequest.current++;audio.current?.pause();soundEffects.current?.dispose();},[]);
 async function startPlayback(){
  const player=audio.current,section=displaySection;
  if(!player||playbackStatus.current==='loading'||playbackStatus.current==='playing'||phase.current==='starting'||phase.current==='open'||phase.current==='stopping')return;
  const request=++playRequest.current;
  setAudioError('');
  sound.mix.prepareMusic(player,section);
  if(player.error)player.load();
  if(player.ended)player.currentTime=0;
  setPlaybackStatus('loading');
  try{await player.play();}
  catch(error){if(request===playRequest.current){setAudioError(playbackErrorMessage(error,player.error));setPlaybackStatus('error');}return;}
  if(request!==playRequest.current||currentSection.current!==section||player!==audio.current)return;
  if(player.paused){setPlaybackStatus('paused');return;}
  setPlaybackStatus('playing');
  if(phase.current==='ready'||phase.current==='paused'||phase.current==='stopped'){
   if(!flat&&(phase.current==='ready'||phase.current==='stopped'))playSoundEffect(vinyl?'vinylStart':'uiSelect');
   dispatch({type:'PLAY'});
  }
 }
 function pausePlayback(){
  playRequest.current++;
  audio.current?.pause();
  setPlaybackStatus('paused');
  if(phase.current==='open')dispatch({type:'PAUSE'});
  else if(phase.current==='starting'){soundEffects.current?.stop('vinylStart');dispatch({type:'STOP'});}
 }
 function stopPlayback(){
  const shouldPlayEffect=!flat&&(phase.current==='starting'||phase.current==='open'||phase.current==='paused')&&stopSoundRevision.current!==state.revision;
  stopAudio();
  if(phase.current==='starting'||phase.current==='open'||phase.current==='paused'){
   if(shouldPlayEffect){stopSoundRevision.current=state.revision;soundEffects.current?.stop('vinylStart');playSoundEffect(vinyl?'vinylStop':'uiSelect');}
   dispatch({type:'STOP'});
  }
 }
 function transport(key:Transport){
  const {phase,section}=state;
  if(key==='eject'){close();return;}
  if(key==='stop'){stopPlayback();return;}
  if(key==='previous'||key==='next'){
   if(!canChangeTrack(state))return;
   const index=(sections.indexOf(section)+(key==='next'?1:-1)+sections.length)%sections.length;
   clearPendingFocus();
   if(phase!=='idle')stopAudio();
   dispatch({type:'CHANGE_TRACK',section:sections[index]});
   playSoundEffect('uiSelect');
   return;
  }
  if(key==='rewind'||key==='forward'){
   const player=audio.current;
   if(player&&Number.isFinite(player.duration))player.currentTime=Math.max(0,Math.min(player.duration,player.currentTime+(key==='rewind'?-10:10)));
   return;
  }
  if(key==='pause'||(key==='toggle'&&playback==='playing')){
   if(playback==='playing')pausePlayback();
  }else if(phase==='idle')select(section);
  else if(['paused','ready','stopped'].includes(phase))void startPlayback();
 }
 function handleAudioError(event:React.SyntheticEvent<HTMLAudioElement>){
  const player=event.currentTarget,expected=new URL(audioTracks[displaySection].src,window.location.href).href;
  if(player.currentSrc&&player.currentSrc!==expected)return;
  playRequest.current++;
  player.pause();
  setAudioError(playbackErrorMessage(undefined,player.error));
  setPlaybackStatus('error');
  if(phase.current==='starting'||phase.current==='open'||phase.current==='paused'){soundEffects.current?.stop('vinylStart');dispatch({type:'STOP'});}
 }
 function handleUnexpectedPause(event:React.SyntheticEvent<HTMLAudioElement>){
  if(event.currentTarget.ended){handleAudioEnded();return;}
  if(playbackStatus.current!=='playing')return;
  setPlaybackStatus('paused');
  if(phase.current==='open')dispatch({type:'PAUSE'});
  else if(phase.current==='starting'){soundEffects.current?.stop('vinylStart');dispatch({type:'STOP'});}
 }
 function handleAudioEnded(){
  if(playbackStatus.current!=='playing')return;
  setPlaybackStatus('stopped');
  if(phase.current==='starting'||phase.current==='open'||phase.current==='paused'){soundEffects.current?.stop('vinylStart');dispatch({type:'STOP'});}
 }

 useEffect(()=>{if(!requested||!ready||failed)return;setEntered(true);const timer=setTimeout(()=>setRevealed(true),reduced?0:700);return()=>clearTimeout(timer);},[requested,ready,failed,reduced]);
 const body=<SectionContent section={displaySection}/>;
 return <div ref={container} data-player={choice.current} data-seat={seat.phase} data-sketch={sketch!=='closed'} data-phase={state.phase} data-section-view={state.sectionView} data-mood={moodNames[mood]} data-ready={ready} data-reduced-motion={reduced} className={flat?'portfolio flat':entered?'portfolio desk':'portfolio'}>
  <a className="skip-link" href="#portfolio-main">Skip to main content</a>
  <header><button className="brand" ref={seat.logo} data-hint={seat.hint} onBlur={seat.clear} onClick={brandPress} aria-label="Faiq home">FAIQ<span>THE {flat?'VINYL':format.archive} ARCHIVE</span></button>
   {entered&&<nav aria-label="Portfolio sections">{sections.map((s,i)=><button key={s} ref={i===0?firstSectionButton:undefined} data-section={s} disabled={!flat&&!selectable} aria-current={displaySection===s?'location':undefined} onFocus={e=>setFocus(e.currentTarget.matches(':focus-visible')?s:null)} onBlur={()=>setFocus(null)} onClick={e=>select(s,e.currentTarget.matches(':focus-visible'))}><small>0{i+1}</small>{s}</button>)}</nav>}
   <div className="utilities">
    {revealed&&!flat&&!failed&&<PlayerSelector {...selector}/>}
    {revealed&&!flat&&!failed&&<button className="sound-trigger" ref={sound.trigger} aria-label="Sound controls"
      aria-haspopup="dialog" aria-expanded={!!sound.panel} data-active={soundActive||overSpeaker}
      onClick={()=>sound.setPanel('header')}>
     {overSpeaker?<output>{Math.round(volume*100)}%</output>:<span className="sound-trigger-label">Sound</span>}
     <SoundIcon name={volume?'wave':'muted'}/>
    </button>}
    {revealed&&!flat&&!failed&&<LampControls aim={lampAim} onAim={setLampAim}/>}{(flat||revealed)&&pages.length>0&&<button ref={albumButton} disabled={!albumAvailable} onClick={openAlbum}>Photo album</button>}{flat?<button onClick={enterScene}>ENTER 3D ↗</button>:<button className="mood-trigger" onClick={()=>setMood(m=>(m+1)%4)} aria-label="Change lighting mood" title={moodNames[mood]}>{moodNames[mood]} <span aria-hidden>◐</span></button>}</div>
  </header>
  <main id="portfolio-main" tabIndex={-1}>
  {requested&&!flat&&!failed&&<SceneBoundary onError={failScene}><World
   player={choice.requested} finishes={finishes} onPlayer={setChoice} audio={audio} onTransport={transport}
   seatPhase={seat.phase} seatLook={seat.look} seatSurface={seat.surface} season={seat.season} onSeatArrived={seat.arrived}
   penAvailable={penAvailable} writing={writing} onWrite={openNote} onFlick={()=>playSoundEffect('uiSelect')}
   pencilPhase={sketch} sketchSurface={surface} sketchAvailable={sketchAvailable} onSketch={openSketch} onPencilArrived={pencilArrived}
   speakerMix={sound.mix} soundActive={soundActive} soundPanel={sound.panel}
   onSpeaker={sound.setPanel} onSpeakerWheel={sound.wheel}
   foam={foam} coffeeAvailable={coffeeAvailable&&!pickingFoam&&!albumOpen} onCoffee={openCoffee} lampAim={lampAim} onLampAim={setLampAim} albumOpen={albumOpen} albumAvailable={albumAvailable} onAlbum={openAlbum} hidden={false} state={state} mood={mood} reduced={reduced} focus={focus} onSelect={select} onHover={handleHover} onMood={()=>setMood(m=>(m+1)%4)} onDone={revision=>dispatch({type:'DONE',revision})} onSectionProgress={progress=>{container.current?.style.setProperty('--section-progress',String(progress));container.current?.style.setProperty('--section-visibility',progress>0?'visible':'hidden');}} onSectionDone={revision=>dispatch({type:'SECTION_VIEW_DONE',revision})} onReady={()=>setReady(true)} onError={failScene}/></SceneBoundary>}
  {!flat&&!revealed&&<section className={`entry entry-overlay ${requested?'entry-requested':''} ${entered?'entry-reveal':''}`}><img src="/preview.webp" alt="Warm wooden desk with a turntable, vinyl sleeves and a lamp"/><div className="entry-copy"><p className="eyebrow">WORK, LIFE & THE RECORDS BETWEEN</p><h1>A space for<br/>work <em>& music.</em></h1><p>Step inside. Find a record.<br/>Get to know the person behind the work.</p><button ref={enterButton} className="primary" disabled={requested} onClick={e=>{preloadWorld();initializeSoundEffects();focusPlayWhenReady.current=null;focusOnReveal.current=e.currentTarget.matches(':focus-visible')?skipButton.current:null;setReady(false);setFailed(false);setRequested(true);if(focusOnReveal.current)skipButton.current?.focus();}}>ENTER THE SPACE <span>↗</span></button><button ref={skipButton} className="text-button" onClick={skip}>Skip 3D — view portfolio</button></div><span className="edition">FAIQ / THE VINYL ARCHIVE · 01—05</span></section>}
  {!flat&&failed&&<div className="loading" role="alert"><h2>The 3D space couldn’t load.</h2><p>You can still explore every section.</p><button className="primary" onClick={skip}>VIEW PORTFOLIO</button></div>}
  {entered&&!flat&&ready&&!failed&&<>
   <div className="desk-caption" hidden={sectionVisible} inert={!revealed}><p className="eyebrow">FAIQ / THE {format.archive} ARCHIVE</p><h1>{state.phase==='idle'?'Every '+format.item+' tells a story.':content[state.section].title}</h1><p role="status" aria-live="polite">{hover&&isTransport(hover)?transports[hover]:hover==='PEN'?(reduced?'Pen — write a note to Faiq':'Pen — click to write · flick to spin'):hover==='PENCIL'?'Pencil holder — sketch on the desk':overSpeaker?'Speakers — click to mix · scroll for volume':state.phase==='idle'?(hover==='COFFEE'?'Coffee — choose your latte art':hover==='ALBUM'?'Photo album — open the book':hover?`${hover} — select this ${format.item}`:`Select a ${format.cover} or use the navigation above.`):audioError|| (state.phase==='ready'?`Your ${format.item} is ready. Press PLAY to explore.`:state.phase==='returning'?`Returning your ${format.item}…`:active?'':vinyl?'Setting the needle for a new story…':`Loading your ${format.item}…`)}</p>
    {state.phase==='ready'&&<button ref={playButton} className="primary" onClick={startPlayback}>PLAY {state.section} <span>▷</span></button>}
    {state.phase!=='idle'&&!active&&<button className="text-button" disabled={state.phase==='returning'} onClick={close}>{vinyl?'Return record':'Eject '+format.item} <span>↙</span></button>}
    {active&&!sectionVisible&&<>
     <button className="primary" disabled={!selectable} onClick={()=>select(state.section)}>EXPLORE {state.section} <span>↗</span></button>
     <PlaybackControls audio={audio} section={state.section} status={playback} error={audioError} volume={volume} busy={state.phase==='stopping'} onPlay={startPlayback} onPause={pausePlayback} onStop={stopPlayback} onVolumeChange={changeVolume}/>
     <button className="text-button" onClick={close}>{vinyl?'Return record':'Eject '+format.item} ↙</button>
    </>}
   </div>
   <footer inert={!revealed}><button onClick={skip}>SKIP 3D → VIEW PORTFOLIO</button><button aria-pressed={reduced} disabled={systemReduced} onClick={()=>setManualReduced(r=>!r)}>{systemReduced?'SYSTEM REDUCED MOTION':reduced?'REDUCED MOTION':'FULL MOTION'}</button><button ref={sketchButton} disabled={!sketchAvailable} onClick={()=>openSketch()} aria-haspopup="dialog">Sketch</button><button ref={penButton} disabled={!penAvailable} onClick={openNote} aria-haspopup="dialog">Write a note</button><button ref={foamButton} disabled={!coffeeAvailable} onClick={openCoffee}>Latte art</button></footer>
  </>}
  {flat&&<section className="flat-content" aria-labelledby="reading-title"><p className="eyebrow">THE COLLECTION / READING MODE</p><h1 id="reading-title">Work, life & music.</h1>{body}<PlaybackControls audio={audio} section={displaySection} status={playback} error={audioError} volume={volume} busy={state.phase==='stopping'} onPlay={startPlayback} onPause={pausePlayback} onStop={stopPlayback} onVolumeChange={changeVolume}/><button className="text-button" onClick={enterScene}>Back to the 3D space ↗</button></section>}
  {!flat&&(active||sectionVisible)&&<section className="section-panel record-panel" aria-labelledby="section-title" hidden={!sectionVisible} inert={!active}>
   <div className="panel-toolbar"><button ref={sectionCloseButton} onClick={hideSection} aria-label={`Close ${state.section}; keep music playing`}>CLOSE {state.section} ×</button><button onClick={skip}>READING MODE ↗</button></div>
   {sectionVisible && body}
   <PlaybackControls audio={audio} section={state.section} status={playback} error={audioError} volume={volume} busy={state.phase==='stopping'} onPlay={startPlayback} onPause={pausePlayback} onStop={stopPlayback} onVolumeChange={changeVolume}/>
   <button className="text-button" onClick={hideSection}>Back to the desk · keep listening ↙</button>
  </section>}
  {seat.phase!=='desk'&&<SeatView selector={selector} audio={audio} phase={seat.phase} look={seat.look} leave={seat.leave} logo={seat.logo}
    surface={seat.surface} season={seat.season} changeSeason={seat.changeSeason} state={state}
    onRecord={select} eject={close} togglePlay={playback==='playing'?pausePlayback:startPlayback}
    playing={playback==='playing'} loading={playback==='loading'} error={audioError}
    busy={writing||sketch!=='closed'||pickingFoam||albumOpen||!!sound.panel} album={albumAvailable}
    wheel={sound.wheel} volume={volume} resetLamp={()=>setLampAim(defaultAim)}
    refresh={()=>surface.refresh?.()} reduced={reduced}/>}
  <PenNote open={writing} onClose={closeNote}/>
  {sketch!=='closed'&&ready&&!failed&&<SketchPad phase={sketch} book={book} surface={surface} mix={sound.mix} onReturn={()=>setSketch('returning')}/>}
  {sound.panel&&revealed&&!failed&&!flat&&<SoundPanel sound={sound} active={soundActive} reduced={reduced}/>}
  {pickingFoam&&coffeeAvailable&&<FoamPicker art={foam} onChoose={design=>{setFoam(design);closeCoffee();}} onClose={closeCoffee}/>}
  {albumOpen&&<PhotoAlbum pages={pages} onTurn={()=>playSoundEffect('pageFlip')} onClose={closeAlbum}/>}
  <audio ref={audio} src={audioTracks[displaySection].src} preload="none" onError={handleAudioError} onPause={handleUnexpectedPause} onEnded={handleAudioEnded} aria-hidden="true" tabIndex={-1}/>
  </main>
 </div>;
}
