'use client';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { durations, canSelect, type State, type Section } from '../lib/machine';
import { advanceSectionProgress, sectionPresentation } from '../lib/sectionPresentation';
import { sections } from '../lib/content';
import Lighting, { moods } from './Lighting';
import { createDeskLens } from './deskLens';
import { stageDesk } from './listeningDesk';
import { finishDesk, printSleeve } from './finishes';
import { createSeatView } from './seatedView';
import { mountWindow } from './windowView';
import type { Season } from '../lib/windowScenes';
import { seatPicker } from './seatPicking';
import type { LookInput, SeatPhase, SeatSurface } from '../lib/seat';
import { deskFov, fitScene, frameDesk } from './framing';
import { defaultAim, desk, type LampAim } from '../lib/lamp';
import { addLampGlow, mountLampHead } from './lampHead';
import { useDeskDrag } from './useDeskDrag';
import { mountDeskPen, penFlick } from './deskPen';
import { foamDesigns, foamPen, foamResolution, type LatteArt } from '../lib/foam';
import { coverUrls, foamUrls, occlusionUrl, reflectionUrl, worldUrl } from './worldAssets';
import { hoverGlow, fadeGlow } from './hoverGlow';
import type { SpeakerMix, SpeakerSide } from '../lib/speakers';
import { mountPencil } from './pencil';
import type { PencilPhase, SketchSurface } from '../lib/sketch';
import { mountSpeaker } from './speakerDrivers';
import { hoverTarget, type DeskHover } from './hover';
import { approachDrop, positionJacket, sampleOutboundTransfer, sampleReturnTransfer, transferExit, transferPlate } from './transfer';
import { transferProgress } from './mediaTransfer';
import { useDeskPlayer } from './useDeskPlayer';
import { isTransport, type Player, type PlayerChoice, type PlayerFinishes, type Transport } from '../lib/player';
type Props={
 player:Player;
 finishes:PlayerFinishes;
 onPlayer:(choice:PlayerChoice)=>void;
 audio:React.RefObject<HTMLAudioElement|null>;
 onTransport:(key:Transport)=>void;
 seatPhase:SeatPhase;
 seatLook:LookInput;
 seatSurface:SeatSurface;
 season:Season;
 onSeatArrived:(direction:SeatPhase)=>void;
 penAvailable:boolean;
 writing:boolean;
 onWrite:()=>void;
 onFlick:()=>void;
 pencilPhase:PencilPhase;
 sketchSurface:SketchSurface;
 sketchAvailable:boolean;
 onSketch:(x:number,y:number)=>void;
 onPencilArrived:()=>void;
 speakerMix:SpeakerMix;
 soundActive:boolean;
 soundPanel:SpeakerSide|'header'|null;
 onSpeaker:(side:SpeakerSide)=>void;
 onSpeakerWheel:(delta:number)=>void;
 foam:LatteArt;coffeeAvailable:boolean;onCoffee:()=>void;lampAim:LampAim;onLampAim:(point:LampAim)=>void;albumOpen:boolean;albumAvailable:boolean;onAlbum:()=>void;state:State;mood:number;reduced:boolean;hidden:boolean;focus:Section|null;onSelect:(s:Section)=>void;onHover:(s:DeskHover|null)=>void;onMood:()=>void;onDone:(revision:number)=>void;onSectionProgress:(progress:number)=>void;onSectionDone:(revision:number)=>void;onReady:()=>void;onError:()=>void};
const playingPitch=.049233;
function Scene(props:Props){
 const gltf=useGLTF(worldUrl);
 const reflection=useLoader(EXRLoader,reflectionUrl);
 const artwork=useTexture(coverUrls);
 const foamTextures=useTexture(foamUrls);
 const occlusion=useTexture(occlusionUrl);
 const {scene,windowView,setPlinth}=useMemo(()=>{
  const copy=stageDesk(gltf.scene.clone(true));
  const setPlinth=finishDesk(copy,occlusion);
  return {scene:copy,windowView:mountWindow(copy),setPlinth};
 },[gltf.scene,occlusion]);
 const {camera,size,pointer,gl,invalidate,setFrameloop,scene:stage}=useThree();
 const seatView=useMemo(createSeatView,[]);
 useEffect(()=>{const update=()=>{seatView.pause();setFrameloop(document.hidden?'never':'demand');if(!document.hidden)invalidate();};document.addEventListener('visibilitychange',update);update();return()=>document.removeEventListener('visibilitychange',update);},[setFrameloop,invalidate,seatView]);
 const lens=useMemo(()=>createDeskLens(gl),[gl]);
 useEffect(()=>()=>lens?.dispose(),[lens]);
 const nodes=useMemo(()=>{
  scene.updateMatrixWorld(true);
  const get=(name:string)=>{const o=scene.getObjectByName(name);if(!o)throw new Error(`Required model object missing: ${name}`);return o;};
  const root=get('VINYL_RECORD_Root'),record=get('Vinyl_Record_Main');
  const sleeves=sections.map(s=>get('Sleeve_'+s[0]+s.slice(1).toLowerCase()));
  const sleevePos=sleeves.map(s=>s.position.clone());
  const sleeveRest=sleeves.map(s=>s.quaternion.clone());
  const hoverLift=sleeves.map(()=>0);
  sleeves.forEach((s,i)=>{
   const front=get(s.name+'_Front') as THREE.Mesh;
   const material=front.material as THREE.MeshStandardMaterial;
   artwork[i].flipY=false;artwork[i].colorSpace=THREE.SRGBColorSpace;
   material.map=artwork[i];material.color.set(['#fff9ec','#fad3a7','#fff6df','#ffe2c2','#e8d6b9'][i]);material.roughness=.76;
   artwork[i].anisotropy=4;
   if(i>0){
    // Put the section title in the small visible strip of each rear cover.
    artwork[i].offset.y=.13;
    artwork[i].repeat.y=1-artwork[i].offset.y;
   }
   printSleeve(material,sections[i]);
   get(s.name+'_Placeholder_Print').visible=false;
  });
  // Hinge the cover and its markings at the notebook's existing spine.
  const notebook=get('Notebook_Root'),cover=get('Notebook_Cover'),hinge=notebook.getObjectByName('Album_Hinge')??new THREE.Group();
  if(!hinge.parent){
   hinge.name='Album_Hinge';
   hinge.position.set(get('Notebook_Spine').position.x,cover.position.y,0);
   notebook.add(hinge);
   for(const part of [cover,get('Notebook_Elastic'),get('Notebook_Faiq_Stamp'),get('Notebook_Year_Stamp')]){
    part.position.sub(hinge.position);
    hinge.add(part);
   }
  }
  const bookGlow=hoverGlow(cover as THREE.Mesh,'rect');
  const cupGlow=hoverGlow(get('Coffee_Cup') as THREE.Mesh,'round');
  const pen=mountDeskPen(get('Desk_Pen_Root'));
  const holder=get('Pen_Holder_Root');
  const pencil=mountPencil(holder);
  const pencilGlow=hoverGlow(get('Stationery_|_brass-lined_pen_cup001') as THREE.Mesh,'round');
  pencilGlow.position.set(.731,.8326,.049);
  const coffee=get('Coffee_Root');
  const espresso=get('Coffee_Surface') as THREE.Mesh;
  const emitters=['Lamp_Diffuser','Lamp_Opal_Rim'].map(name=>{
   const mesh=get(name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
   const material=mesh.material;
   return {material,strength:material.emissiveIntensity};
  });
  const rim=get('Lamp_Opal_Rim');
  if(!rim.getObjectByName('Opal lens')){
   const lens=new THREE.Mesh(new THREE.SphereGeometry(.065,48,24),emitters[1].material);
   lens.name='Opal lens';
   lens.scale.y=.69;
   rim.add(lens);
  }
  const halo=(rim.getObjectByName('Lamp halo') as THREE.Sprite)??addLampGlow(rim);
  get('Coffee_Foam').visible=false;
  for(const texture of foamTextures)texture.colorSpace=THREE.SRGBColorSpace;
  let milk=coffee.getObjectByName('Latte_Art') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial> | undefined;
  if(!milk){
   milk=new THREE.Mesh(new THREE.PlaneGeometry(.075,.075),new THREE.MeshStandardMaterial({
    map:foamTextures[0],color:'#ffdfaa',transparent:true,depthWrite:false,roughness:.9,
   }));
   milk.name='Latte_Art';
   milk.position.y=espresso.position.y+.0009;
   milk.rotation.x=-Math.PI/2;
   milk.raycast=()=>{};
   coffee.add(milk);
  }
  const platter=get('Turntable_Platter');
  const plate=transferPlate(root,platter,record);
  const top=new THREE.Box3().setFromObject(get('VINYL_COLLECTION_Root')).max.y;
  const exits=sleeves.map((s,i)=>transferExit(sleevePos[i],s.quaternion,top,.15));
  const borders=sleeves.map(s=>{const front=get(s.name+'_Front') as THREE.Mesh;
   const b=new THREE.LineSegments(new THREE.EdgesGeometry(front.geometry),new THREE.LineBasicMaterial({color:'#C79A63',transparent:true,opacity:0,depthWrite:false}));
   b.raycast=()=>{}; // Decorative lines must not become oversized pointer targets.
   b.position.copy(front.position);b.quaternion.copy(front.quaternion);b.scale.copy(front.scale).multiplyScalar(1.015);s.add(b);return b;});
  scene.traverse(o=>{if((o as THREE.Light).isLight)o.visible=false;if((o as THREE.Mesh).isMesh){o.castShadow=true;o.receiveShadow=true;}});
  // The window cookie replaces the exported architecture's hard shadow grid.
  get('ENVIRONMENT_Root').traverse(o=>{o.castShadow=false;});
  get('Desk_Top').traverse(o=>{o.castShadow=false;});
  milk.castShadow=false;
  for(const glow of [bookGlow,cupGlow,pencilGlow,pen.shadow,pen.target]){glow.castShadow=false;glow.receiveShadow=false;}
  const speakers = [mountSpeaker(get('Speaker_L_Root'), 'left'), mountSpeaker(get('Speaker_R_Root'), 'right')];
  const label=scene.getObjectByName('Vinyl_Label_Index');if(label)label.visible=false;
  root.visible=false;
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>([...artwork,...foamTextures]);
  scene.traverse(o=>{
   const renderable=o as THREE.Mesh;
   if(renderable.geometry?.isBufferGeometry)geometries.add(renderable.geometry);
   if(renderable.material){
    for(const material of Array.isArray(renderable.material)?renderable.material:[renderable.material]){
     materials.add(material);
     for(const value of Object.values(material))if(value instanceof THREE.Texture)textures.add(value);
    }
   }
  });
  const bounds=new THREE.Box3();
  for(const name of ['TURNTABLE_Root','VINYL_COLLECTION_Root','DESK_LAMP_Root','Coffee_Root','Notebook_Root'])bounds.expandByObject(get(name));
  const head=get('Lamp_Shade_Pivot');
  const lamp=mountLampHead(head,get('Light_Lamp_Warm'),new THREE.Vector3(defaultAim.x,desk.height,defaultAim.z));
  lamp.light.visible=true;
  lamp.light.color.set('#ffb149');
  lamp.light.angle=.96;
  lamp.light.penumbra=.93;
  // Keep the lamp's own diffuser outside the shadow frustum. The beam,
  // shadow camera and shade share the same movable pivot.
  lamp.light.castShadow=true;
  lamp.light.shadow.mapSize.set(768,768);
  lamp.light.shadow.camera.near=.08;
  lamp.light.shadow.camera.far=2;
  lamp.light.shadow.normalBias=.00085;
  lamp.light.shadow.bias=-.0002;
  lamp.light.shadow.radius=3.6;
  return {pen,pencil,holder,pencilGlow,speakers,milk,halo,emitters,lamp,head,bookGlow,cupGlow,hinge,root,record,sleeves,sleevePos,sleeveRest,hoverLift,plate,rim,exits,borders,geometries,materials,textures,bounds,platter:get('Turntable_Platter'),arm:get('Turntable_Tonearm_Pivot'),lift:get('Turntable_Tonearm_Lift_Pivot'),camera:get('Camera_Main')};
 },[scene,artwork,foamTextures]);
 useEffect(()=>windowView.load(invalidate),[windowView,invalidate]);
 useLayoutEffect(()=>{
  const {selected,marks}=props.foam;
  if(selected!=='Custom'){
   nodes.milk.material.map=foamTextures[foamDesigns.indexOf(selected)];
   invalidate();
   return;
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=foamResolution;
  foamPen(canvas,marks);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  nodes.milk.material.map=texture;
  invalidate();
  return ()=>texture.dispose();
 },[nodes,foamTextures,props.foam,invalidate]);
 useEffect(()=>()=>{nodes.lamp.light.dispose();nodes.materials.forEach(m=>m.dispose());nodes.textures.forEach(t=>t.dispose());nodes.geometries.forEach(g=>g.dispose());},[nodes]);
 const animation=useRef({revision:-1,time:0,done:false,start:new THREE.Vector3(),quat:new THREE.Quaternion(),arm:0,lift:0,previousPhase:"idle",returnFromSleeve:false,media:0,returnFrom:1,returnTime:0});
 const pose=useMemo(()=>({home:new THREE.Vector3(),exit:new THREE.Vector3(),above:new THREE.Vector3(),q:new THREE.Quaternion(),flat:new THREE.Quaternion(),temp:new THREE.Vector3(),cam:new THREE.Vector3(),target:new THREE.Vector3(),axis:new THREE.Vector3(1,0,0),turn:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2)}),[]);
 const hovered=useRef<DeskHover|null>(null);
 const flick=(turns:number)=>{
  if(!props.penAvailable)return;
  if(!props.reduced)nodes.pen.flick(turns);
  hovered.current=null;
  props.onHover(null);
  props.onFlick();
  invalidate();
 };
 const drag=useDeskDrag(props.onLampAim,flick);
 const picker=useMemo(()=>seatPicker(scene,camera,nodes.pen.target),[scene,camera,nodes]);
 useLayoutEffect(()=>{
  setPlinth(props.finishes.turntable);
  invalidate();
 },[setPlinth,props.finishes.turntable,invalidate]);
 const deck=useDeskPlayer(scene,props.player,props.finishes[props.player],props.onPlayer,picker.refresh,invalidate,props.audio);
 const {sketchSurface,pencilPhase}=props;
 useEffect(()=>{
  sketchSurface.desk=gl.domElement;
  sketchSurface.refresh=invalidate;
  return ()=>{sketchSurface.desk=null;sketchSurface.refresh=undefined;};
 },[gl,invalidate,sketchSurface]);
 const hoverCallback=useRef(props.onHover);
 hoverCallback.current=props.onHover;
 useEffect(()=>{
  hovered.current=null;
  hoverCallback.current(null);
  document.body.style.cursor='';
  invalidate();
 },[props.player,invalidate]);
 const wheelCallback=useRef(props.onSpeakerWheel);
 wheelCallback.current=props.onSpeakerWheel;
 useEffect(()=>{
  const canvas=gl.domElement;
  let distance=0, previousTime=0;
  function adjust(event:WheelEvent) {
   if(event.ctrlKey||event.metaKey||!event.deltaY||drag.gesture.current)return;
   if(hovered.current!=='left'&&hovered.current!=='right')return;
   event.preventDefault();
   // Precision pads deliver many small deltas for one gesture.
   if (event.timeStamp-previousTime>160||Math.sign(distance)!==Math.sign(event.deltaY)) distance=0;
   previousTime=event.timeStamp;
   distance+=event.deltaMode===0 ? event.deltaY : event.deltaY*40;
   if(Math.abs(distance)<40)return;
   wheelCallback.current(distance);
   distance=0;
  }
  canvas.addEventListener('wheel',adjust,{passive:false});
  return ()=>canvas.removeEventListener('wheel',adjust);
 },[gl,drag.gesture]);
 useEffect(()=>{
  if(!props.soundPanel&&!props.writing&&pencilPhase==='closed'&&props.seatPhase==='desk')return;
  hovered.current=null;
  hoverCallback.current(null);
  document.body.style.cursor='';
  invalidate();
 },[props.soundPanel,props.writing,pencilPhase,props.seatPhase,invalidate]);
 // Music and transfers already schedule frames. Ambience alone only needs
 // a modest refresh rate for the cloth. Leave the idle desk on demand.
 useEffect(()=>{
  const outside=props.seatPhase==='seated';
  if((!props.soundActive&&!outside)||props.reduced||props.state.phase==='open')return;
  const timer=window.setInterval(()=>{if(!document.hidden)invalidate();},1000/30);
  return ()=>window.clearInterval(timer);
 },[props.soundActive,props.reduced,props.state.phase,invalidate]);
 const penView=useMemo(()=>new THREE.Vector2(),[]);
 const viewport=useRef('');
 const deskPosition=useMemo(()=>camera.position.clone(),[camera]);
 const lookAt=useMemo(()=>new THREE.Vector3(),[]);
 const sectionMotion=useRef({progress:0,reportedRevision:-1});
 // A phone starts with a short desk panel. Open the crop in the same
 // timeline as the camera without reallocating WebGL targets every frame.
 const expand=props.seatPhase!=='desk' && size.width<=900;
 const panel=useMemo(()=>{
  const world=expand ? gl.domElement.closest<HTMLElement>('.world') : null;
  if(!world) return null;
  const {top,height}=world.getBoundingClientRect();
  const trim=(size.height-height)/2;
  return {world,trim,shift:top-trim,height};
 },[expand,gl,size.width,size.height]);
 const panelHeight=panel?.height??size.height;
 const compactFrame=useMemo(()=>fitScene(nodes.bounds,new THREE.Vector3(.32,1.47,1.36),(nodes.camera as THREE.PerspectiveCamera).fov,size.width/panelHeight),[nodes,size.width,panelHeight]);
 const finePointer=useRef(false);
 const selectable=canSelect(props.state);
 useEffect(()=>{if(!selectable||props.albumOpen||(!props.coffeeAvailable&&hovered.current==='COFFEE')){hovered.current=null;hoverCallback.current(null);document.body.style.cursor='';invalidate();}},[selectable,props.albumOpen,props.coffeeAvailable,invalidate]);
 useEffect(()=>{const query=matchMedia('(hover: hover) and (pointer: fine)');const update=()=>{finePointer.current=query.matches;};update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);
 useEffect(()=>{
  const leave=()=>{invalidate();hovered.current=null;hoverCallback.current(null);document.body.style.cursor='';};
  gl.domElement.addEventListener('pointerleave',leave);
  return()=>gl.domElement.removeEventListener('pointerleave',leave);
 },[gl,invalidate]);
 useEffect(()=>{
  let cancelled=false;
  let revealFrame=0;
  const previous=stage.environment;
  // The EXR already contains the filtered cube faces and roughness levels.
  reflection.mapping=THREE.CubeUVReflectionMapping;
  stage.environment=reflection;
  stage.environmentIntensity=moods[props.mood].reflection;
  const lost=(event:Event)=>{event.preventDefault();props.onError();};
  gl.domElement.addEventListener('webglcontextlost',lost);
  // Wait for the mounted scene before compiling. Cancelling this frame also
  // avoids compiling disposed materials on a development-mode remount.
  gl.toneMapping=THREE.AgXToneMapping;
  gl.toneMappingExposure=1;
  scene.visible=false;
  const compileFrame=requestAnimationFrame(async()=>{
   if(cancelled)return;
   try {
    scene.visible=true;
    let compiled;
    try {
     lens?.prepare();
     compiled=gl.compileAsync(stage,camera);
    } finally {
     gl.setRenderTarget(null);
     scene.visible=false;
    }
    await compiled;
    if(cancelled)return;
    scene.visible=true;
    invalidate();
    revealFrame=requestAnimationFrame(()=>props.onReady());
   } catch {if(!cancelled)props.onError();}
  });
  return ()=>{
   cancelled=true;
   cancelAnimationFrame(compileFrame);
   cancelAnimationFrame(revealFrame);
   scene.visible=true;
   stage.environment=previous;
   reflection.dispose();
   gl.domElement.removeEventListener('webglcontextlost',lost);
   document.body.style.cursor='';
  };
 },[stage,scene,gl,camera,nodes,invalidate,reflection,lens]);
 useFrame((_,delta)=>{
  if(process.env.NODE_ENV==='development')gl.domElement.dataset.renderFrames=String(gl.info.render.frame);
  const dt=Math.min(delta,.05),{state,reduced}=props,a=animation.current;
  if(windowView.update(props.season,performance.now(),reduced,props.seatPhase!=='desk'))invalidate();
  nodes.speakers.forEach((speaker,i)=>{
   const moving=props.soundActive&&!reduced;
   const bass=props.speakerMix.sampleBass(i,dt,moving);
   const lit=hovered.current===speaker.side||props.soundPanel===speaker.side;
   if(speaker.update(bass,props.soundActive,lit,reduced,dt))invalidate();
  });
  const aim=drag.preview.current??props.lampAim;
  if(nodes.lamp.aim(aim,dt,reduced))invalidate();
  const aimed=aim.x!==defaultAim.x||aim.z!==defaultAim.z;
  const power=moods[props.mood].lamp||(aimed?1.8:0);
  if(Math.abs(nodes.lamp.light.intensity-power)>.001){
   nodes.lamp.light.intensity=THREE.MathUtils.damp(nodes.lamp.light.intensity,power,6,dt);
   invalidate();
  }
  nodes.halo.material.opacity=Math.min(.73,nodes.lamp.light.intensity*.77);
  for(const {material,strength} of nodes.emitters)material.emissiveIntensity=strength*nodes.lamp.light.intensity/.18;
  const coverAngle=props.albumOpen?Math.PI*.93:0;
  const bookFading=fadeGlow(nodes.bookGlow,props.albumAvailable&&!props.albumOpen&&hovered.current==='ALBUM',dt,reduced);
  const cupFading=fadeGlow(nodes.cupGlow,props.coffeeAvailable&&hovered.current==='COFFEE',dt,reduced);
  const overPen=hovered.current==='PEN'&&props.penAvailable;
  const pixelHeight=(camera as THREE.PerspectiveCamera).getViewSize(camera.position.distanceTo(nodes.pen.root.position),penView).y/size.height;
  if(nodes.pen.update(dt,overPen,reduced,pixelHeight))invalidate();
  const holding=hovered.current==='PENCIL'&&props.sketchAvailable&&pencilPhase==='closed';
  const pencilFading=fadeGlow(nodes.pencilGlow,holding,dt,reduced);
  if(bookFading||cupFading||pencilFading)invalidate();
  const arrived=nodes.pencil.update(pencilPhase,sketchSurface,camera,dt,reduced,holding);
  if(!arrived)invalidate();
  else if(pencilPhase==='lifting'||pencilPhase==='returning')props.onPencilArrived();
  const remaining=coverAngle-nodes.hinge.rotation.z;
  if(Math.abs(remaining)>.001){
   nodes.hinge.rotation.z=reduced?coverAngle:THREE.MathUtils.damp(nodes.hinge.rotation.z,coverAngle,5,dt);
   invalidate();
  }
  const motion=sectionMotion.current,previousProgress=motion.progress;
  motion.progress=advanceSectionProgress(motion.progress,state.sectionView,dt,reduced);
  const presentation=sectionPresentation(motion.progress,reduced),cameraEase=presentation.camera;
  if(motion.progress!==previousProgress)props.onSectionProgress(presentation.content);
  const viewMoving=state.sectionView==='opening'||state.sectionView==='closing';
  if(viewMoving&&(state.sectionView==='opening'?motion.progress===1:motion.progress===0)&&motion.reportedRevision!==state.viewRevision){motion.reportedRevision=state.viewRevision;props.onSectionDone(state.viewRevision);}
  const selected=sections.indexOf(state.section);
  pose.home.copy(nodes.sleevePos[selected]);
  pose.q.copy(nodes.sleeveRest[selected]).multiply(pose.turn);
  pose.exit.copy(nodes.exits[selected]);
  pose.above.copy(nodes.plate);pose.above.y=pose.exit.y-approachDrop;
  if(a.revision!==state.revision){
   if(state.phase==='returning'){
    a.returnFrom=a.media;
    // An early eject retraces only the distance already covered.
    a.returnTime=deck.current?Math.max(.15,3.25*a.media):durations.returning!;
   }
   a.returnFromSleeve=state.phase==='returning'&&a.previousPhase==='extracting';
   a.previousPhase=state.phase;
   a.revision=state.revision;
   a.time=0;
   a.done=false;
   a.start.copy(nodes.root.position);
   // Save an interrupted extraction relative to the jacket before it settles again.
   if(a.returnFromSleeve)a.start.y-=nodes.hoverLift[selected];
   a.quat.copy(nodes.root.quaternion);
   a.arm=nodes.arm.rotation.y;
   a.lift=nodes.lift.rotation.x;
   if(state.phase==='extracting'){
    nodes.root.position.copy(pose.home);
    nodes.root.quaternion.copy(pose.q);
    a.start.copy(pose.home);
    a.quat.copy(pose.q);
    nodes.record.rotation.y=0;
   }
  }
  let tip=0;
  a.time+=dt;
  const duration=state.phase==='returning'?a.returnTime:durations[state.phase]??1;
  const t=reduced?1:Math.min(1,a.time/duration),smooth=(x:number)=>x*x*(3-2*x);
  nodes.root.visible=state.phase!=='idle';
  if(state.phase==='extracting'||state.phase==='travelling'||state.phase==='placing')tip=sampleOutboundTransfer(state.phase,t,pose.home,pose.exit,pose.above,nodes.plate,pose.q,pose.flat,nodes.root.position,nodes.root.quaternion);
  if(state.phase==='ready'||state.phase==='stopping'||state.phase==='stopped'){nodes.root.position.copy(nodes.plate);nodes.root.quaternion.identity();}
  if(state.phase==='starting'){nodes.arm.rotation.y=THREE.MathUtils.lerp(0,-.55,smooth(t));nodes.lift.rotation.x=playingPitch*smooth(t)-Math.sin(Math.PI*t)*.06;}
  if(state.phase==='stopping'){nodes.arm.rotation.y=THREE.MathUtils.lerp(a.arm,0,smooth(t));nodes.lift.rotation.x=THREE.MathUtils.lerp(a.lift,0,smooth(t))-Math.sin(Math.PI*t)*.06;}
  if(state.phase==='stopped'){nodes.arm.rotation.y=0;nodes.lift.rotation.x=0;}
  if(state.phase==='open'||state.phase==='starting'){if(!reduced){nodes.record.rotation.y+=dt*3.49;nodes.platter.rotation.y+=dt*3.49;}}
  if(state.phase==='returning'){
   const park=Math.min(1,t*4);
   nodes.arm.rotation.y=THREE.MathUtils.lerp(a.arm,0,smooth(park));
   nodes.lift.rotation.x=THREE.MathUtils.lerp(a.lift,0,smooth(park))-Math.sin(Math.PI*park)*.06;
   const travel=Math.abs(a.arm)>.001?Math.max(0,(t-.25)/.75):t;
   tip=sampleReturnTransfer(travel,a.start,a.quat,pose.home,pose.exit,pose.above.y,pose.q,pose.flat,a.returnFromSleeve,pose.temp,nodes.root.position,nodes.root.quaternion);
  }
  // Flip only the jackets between the listener and the chosen pocket.
  // Work from the saved rest poses so interrupted transfers never accumulate rotation.
  let settling=false;
  nodes.sleeves.forEach((s,i)=>{
   const highlighted=(canSelect(state)||props.seatPhase==='seated')&&(props.focus??hovered.current)===sections[i];
   // A small lift keeps the title behind the hovered sleeve readable.
   const lift=highlighted&&!reduced?.004:0;
   const offset=nodes.hoverLift[i];
   nodes.hoverLift[i]=reduced||Math.abs(offset-lift)<.00001?lift:THREE.MathUtils.damp(offset,lift,16,dt);
   positionJacket(nodes.sleevePos[i],nodes.sleeveRest[i],!reduced&&i<=selected?tip:0,s);
   s.position.y+=nodes.hoverLift[i];
   const material=nodes.borders[i].material as THREE.LineBasicMaterial;
   const opacity=highlighted?.75:0;
   material.opacity=reduced?opacity:THREE.MathUtils.damp(material.opacity,opacity,16,dt);
   if(Math.abs(nodes.hoverLift[i]-lift)>.00001||Math.abs(material.opacity-opacity)>.001)settling=true;
  });
  if(state.phase==='extracting'||(state.phase==='returning'&&a.returnFromSleeve)){
   nodes.root.position.y+=nodes.hoverLift[selected];
  }
  if(state.phase==='idle'||state.phase==='ready'){nodes.arm.rotation.y=0;nodes.lift.rotation.x=0;}
  if(durations[state.phase]&&t>=1&&!a.done){a.done=true;props.onDone(state.revision);}
  a.media=transferProgress(state.phase,t,a.returnFrom);
  if(deck.current?.frame(state,a.media,dt,reduced,props.focus??hovered.current,props.audio.current,props.speakerMix))settling=true;
  const aspect=size.width/size.height,compact=size.width<=900;
  if(compact){pose.cam.copy(compactFrame.position);pose.target.copy(compactFrame.target);}
  else {
   frameDesk(aspect,reduced||deck.current||!nodes.root.visible?0:nodes.root.position.y,pose.cam,pose.target,nodes.root.position.x);
   if(!reduced&&finePointer.current){pose.cam.x+=pointer.x*.016*(1-cameraEase);pose.cam.y+=pointer.y*.009*(1-cameraEase);}
  }
  if(!reduced&&cameraEase>0){
   pose.axis.copy(pose.cam).sub(pose.target);
   pose.temp.copy(camera.up).cross(pose.axis).normalize().multiplyScalar(compact?0:.18*cameraEase);
   pose.cam.copy(pose.axis).multiplyScalar(1+(compact?.08:.16)*cameraEase).add(pose.target).add(pose.temp);
   pose.target.add(pose.temp);
  }
  const viewportKey=`${size.width}:${size.height}`;
  const snap=reduced||viewMoving||motion.progress>0||previousProgress>0||viewport.current!==viewportKey;
  const follow=snap?1:1-Math.exp(-dt*5);
  // Keep the overhead view independent of the seat so the reverse path
  // can return to the existing record, panel and pointer framing.
  deskPosition.lerp(pose.cam,follow);
  lookAt.lerp(pose.target,follow);
  viewport.current=viewportKey;
  let fov=compact?(nodes.camera as THREE.PerspectiveCamera).fov:deskFov;
  if(panel)fov=2*Math.atan(Math.tan(fov*Math.PI/360)*size.height/panelHeight)*180/Math.PI;
  const moving=seatView.frame(camera as THREE.PerspectiveCamera,deskPosition,lookAt,fov,aspect,
    props.seatPhase,props.seatLook,performance.now(),reduced,!deck.current);
  if(panel){
   const crop=1-seatView.reveal;
   panel.world.style.setProperty('--seat-trim',panel.trim*crop+'px');
   panel.world.style.setProperty('--seat-shift',panel.shift*crop+'px');
  }
  if(!moving&&(props.seatPhase==='entering'||props.seatPhase==='leaving'))props.onSeatArrived(props.seatPhase);
  if(moving||viewMoving||settling||deskPosition.distanceToSquared(pose.cam)>1e-9||lookAt.distanceToSquared(pose.target)>1e-9||durations[state.phase]||(state.phase==='open'&&!reduced))invalidate();
 });
 useFrame(()=>{
  lens?.prepare();
  gl.render(stage,camera);
  lens?.finish(camera as THREE.PerspectiveCamera,deck.current?.focus??nodes.plate,nodes.rim,nodes.lamp.light.intensity);
  if(sketchSurface.capture){
   const capture=sketchSurface.capture;
   sketchSurface.capture=undefined;
   capture(gl.domElement);
  }
 },1);
 const identify=(object:THREE.Object3D):DeskHover|'LAMP'|null=>{
  let o:THREE.Object3D|null=object;
  while(o){
   if(o===nodes.pen.root)return props.penAvailable?'PEN':null;
   if(o===nodes.holder)return props.sketchAvailable?'PENCIL':null;
   if(o===nodes.speakers[0].root)return 'left';
   if(o===nodes.speakers[1].root)return 'right';
   if(o.name==='Coffee_Root')return props.coffeeAvailable?'COFFEE':null;
   if(o.name==='Notebook_Root')return props.albumAvailable?'ALBUM':null;
   if(o.name==='DESK_LAMP_Root')return 'LAMP';
   const target=deck.current?.identify(o);
   if(target)return target;
   const i=nodes.sleeves.indexOf(o);
   if(i!==-1)return sections[i];
   o=o.parent;
  }
  return null;
 };
 const over=(e:ThreeEvent<PointerEvent>)=>{
  if(drag.gesture.current){e.stopPropagation();return;}
  invalidate();
  const target=identify(e.object);
  const id=hoverTarget(e,target,canSelect(props.state)||isTransport(target??''));
  const next=id==='LAMP'?null:id;
  if(hovered.current!==next){hovered.current=next;props.onHover(next);}
  document.body.style.cursor=id==='LAMP'&&nodes.head.getObjectById(e.object.id)?'grab':id?'pointer':'';
 };
 const activate=(id:DeskHover|'LAMP',x:number,y:number)=>{
  if(id==='LAMP')props.onMood();
  else if(id==='ALBUM')props.onAlbum();
  else if(id==='PEN')props.onWrite();
  else if(id==='PENCIL')props.onSketch(x,y);
  else if(id==='COFFEE')props.onCoffee();
  else if(id==='left'||id==='right')props.onSpeaker(id);
  else if(isTransport(id)){
   if(!deck.current?.press(id,props.state))props.onTransport(id);
   invalidate();
  }
  else props.onSelect(id);
 };
 const pick=(e:ThreeEvent<MouseEvent>)=>{
  if(drag.suppressClick.current){e.stopPropagation();return;}
  const id=identify(e.object);
  if(!id)return;
  e.stopPropagation();
  const rect=gl.domElement.getBoundingClientRect();
  activate(id,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
 };
 useLayoutEffect(()=>{
  if(props.seatPhase!=='seated')return;
  const surface=props.seatSurface;
  surface.controls={
   activate,
   hit(x,y){
    const object=picker.hit(x,y);
    if(!object)return null;
    const id=object===windowView.glass?'WINDOW':identify(object);
    return id ? {id,shade:id==='LAMP'&&!!nodes.head.getObjectById(object.id)} : null;
   },
   hover(id){
    const next=id==='WINDOW'||id==='LAMP'?null:id;
    if(hovered.current===next)return;
    hovered.current=next;
    props.onHover(next);
    invalidate();
   },
   aim(x,y,commit){
    const point=picker.aim(x,y);
    if(commit && point)props.onLampAim(point);
    drag.preview.current=commit ? null : point;
    invalidate();
   },
   cancel(){drag.preview.current=null;invalidate();},
   flick(dx,dy,ms){const turns=penFlick(dx,dy,ms);if(turns)flick(turns);},
  };
  return ()=>{surface.controls=undefined;};
 });
 return <primitive object={scene} dispose={null} onPointerDown={(e:ThreeEvent<PointerEvent>)=>drag.start(e,nodes.head,identify(e.object)==='PEN')}
   onPointerMove={over} onClick={pick}/>;
}
export default function World(props:Props){return <div className={`world${props.hidden?' world-hidden':''}`} aria-hidden="true"><Canvas frameloop="demand" shadows="percentage" dpr={[1,1.25]} camera={{position:[.62,2.54,1.28],fov:35,near:.01,far:30}} gl={{antialias:true,powerPreference:'low-power'}} fallback={<p aria-hidden="true">3D is unavailable. Choose “Skip 3D” to continue.</p>}><Lighting mood={props.mood}/><Suspense fallback={null}><Scene {...props}/></Suspense></Canvas></div>;}
