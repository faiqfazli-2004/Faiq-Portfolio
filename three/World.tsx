'use client';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { durations, canSelect, type State, type Section } from '../lib/machine';
import { advanceSectionProgress, sectionPresentation } from '../lib/sectionPresentation';
import { sections } from '../lib/content';
import { fitScene } from './framing';
import { defaultAim, desk, type LampAim } from '../lib/lamp';
import { mountLampHead } from './lampHead';
import { useLampDrag } from './useLampDrag';
import { foamArtwork, foamDesigns, type FoamDesign } from '../lib/foam';
import { hoverGlow, fadeGlow } from './hoverGlow';
import { hoverTarget } from './hover';
import { sampleOutboundTransfer, sampleReturnTransfer, transferExit, transferPlate } from './transfer';
type Props={foam:FoamDesign;coffeeAvailable:boolean;onCoffee:()=>void;lampAim:LampAim;onLampAim:(point:LampAim)=>void;albumOpen:boolean;albumAvailable:boolean;onAlbum:()=>void;state:State;mood:number;reduced:boolean;hidden:boolean;focus:Section|null;onSelect:(s:Section)=>void;onHover:(s:Section|'ALBUM'|'COFFEE'|null)=>void;onMood:()=>void;onDone:(revision:number)=>void;onSectionProgress:(progress:number)=>void;onSectionDone:(revision:number)=>void;onReady:()=>void;onError:()=>void};
const moods=[{bg:'#302d27',ambient:1.25,key:4.5,lamp:0,fill:1.1,color:'#fff0dc'},{bg:'#241b15',ambient:.65,key:3,lamp:1.8,fill:.55,color:'#ffcb91'},{bg:'#100e0c',ambient:.55,key:1.3,lamp:2.7,fill:.28,color:'#ffddb2'},{bg:'#080807',ambient:.22,key:3.1,lamp:2,fill:.2,color:'#ffd1a0'}];
function Lighting({mood}:{mood:number}){
 const ambient=useRef<THREE.AmbientLight>(null),key=useRef<THREE.DirectionalLight>(null),fill=useRef<THREE.DirectionalLight>(null);
 const color=useMemo(()=>new THREE.Color(),[]);
 const {scene,invalidate}=useThree();
 useFrame((_,dt)=>{const p=moods[mood],a=1-Math.exp(-dt*4);if(ambient.current&&Math.abs(ambient.current.intensity-p.ambient)>.0001)invalidate();if(!scene.background)scene.background=new THREE.Color(p.bg);(scene.background as THREE.Color).lerp(color.set(p.bg),a);if(ambient.current)ambient.current.intensity=THREE.MathUtils.lerp(ambient.current.intensity,p.ambient,a);if(key.current){key.current.intensity=THREE.MathUtils.lerp(key.current.intensity,p.key,a);key.current.color.lerp(color.set(p.color),a);}if(fill.current)fill.current.intensity=THREE.MathUtils.lerp(fill.current.intensity,p.fill,a);});
 return <><ambientLight ref={ambient} intensity={.35}/><directionalLight ref={key} position={[-2.4,2.3,-.1]} intensity={1.6} color="#ffddb2" castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-1.4} shadow-camera-right={1.4} shadow-camera-top={1.4} shadow-camera-bottom={-1.4} shadow-camera-near={.1} shadow-camera-far={8} shadow-normalBias={.001} shadow-radius={4}/><directionalLight ref={fill} position={[0,2.3,1]} intensity={.28} color="#aebfd5"/></>;
}
function Scene(props:Props){
 const gltf=useGLTF('/models/world.glb');
 const artwork=useTexture(sections.map(s=>`/artwork/${s.toLowerCase()}.svg`));
 const foamTextures=useTexture(foamDesigns.map(foamArtwork));
 const scene=useMemo(()=>gltf.scene.clone(true),[gltf.scene]);
 const {camera,size,pointer,gl,invalidate,setFrameloop}=useThree();
 useEffect(()=>{const update=()=>{setFrameloop(document.hidden?'never':'demand');if(!document.hidden)invalidate();};document.addEventListener('visibilitychange',update);update();return()=>document.removeEventListener('visibilitychange',update);},[setFrameloop,invalidate]);
 const drag=useLampDrag(props.onLampAim);
 const nodes=useMemo(()=>{
  scene.updateMatrixWorld(true);
  const get=(name:string)=>{const o=scene.getObjectByName(name);if(!o)throw new Error(`Required model object missing: ${name}`);return o;};
  const root=get('VINYL_RECORD_Root'),record=get('Vinyl_Record_Main');
  const sleeves=sections.map(s=>get('Sleeve_'+s[0]+s.slice(1).toLowerCase()));
  const sleevePos=sleeves.map(s=>s.position.clone());
  const coverMaterials=sleeves.map((s,i)=>{
   const front=get(s.name+'_Front') as THREE.Mesh;
   const material=(front.material as THREE.MeshStandardMaterial).clone();
   artwork[i].flipY=false;artwork[i].colorSpace=THREE.SRGBColorSpace;
   material.map=artwork[i];material.color.set('#ffffff');material.roughness=.85;
   front.material=material;get(s.name+'_Placeholder_Print').visible=false;
   return material;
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
  const coffee=get('Coffee_Root');
  const espresso=get('Coffee_Surface') as THREE.Mesh;
  // A diffuse crema surface keeps the milk legible directly beneath the movable lamp.
  if(!(espresso.material instanceof THREE.MeshLambertMaterial)){
   espresso.material=new THREE.MeshLambertMaterial({color:'#452711'});
  }
  get('Coffee_Foam').visible=false;
  for(const texture of foamTextures)texture.colorSpace=THREE.SRGBColorSpace;
  let milk=coffee.getObjectByName('Latte_Art') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial> | undefined;
  if(!milk){
   milk=new THREE.Mesh(new THREE.PlaneGeometry(.075,.075),new THREE.MeshStandardMaterial({
    map:foamTextures[0],transparent:true,depthWrite:false,roughness:.9,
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
  milk.castShadow=false;
  for(const glow of [bookGlow,cupGlow]){glow.castShadow=false;glow.receiveShadow=false;}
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
  return {milk,lamp,head,bookGlow,cupGlow,hinge,root,record,sleeves,sleevePos,plate,exits,borders,geometries,materials,textures,bounds,platter:get('Turntable_Platter'),arm:get('Turntable_Tonearm_Pivot'),lift:get('Turntable_Tonearm_Lift_Pivot'),camera:get('Camera_Main')};
 },[scene,artwork,foamTextures]);
 useEffect(()=>{nodes.milk.material.map=foamTextures[foamDesigns.indexOf(props.foam)];invalidate();},[nodes,foamTextures,props.foam,invalidate]);
 useEffect(()=>()=>{nodes.materials.forEach(m=>m.dispose());nodes.textures.forEach(t=>t.dispose());nodes.geometries.forEach(g=>g.dispose());},[nodes]);
 const animation=useRef({revision:-1,time:0,done:false,start:new THREE.Vector3(),quat:new THREE.Quaternion(),arm:0,lift:0,previousPhase:"idle",returnFromSleeve:false});
 const pose=useMemo(()=>({home:new THREE.Vector3(),exit:new THREE.Vector3(),above:new THREE.Vector3(),q:new THREE.Quaternion(),flat:new THREE.Quaternion(),temp:new THREE.Vector3(),cam:new THREE.Vector3(),target:new THREE.Vector3(),axis:new THREE.Vector3(1,0,0),turn:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2)}),[]);
 const hovered=useRef<Section|'ALBUM'|'COFFEE'|null>(null);
 const viewport=useRef('');
 const sectionMotion=useRef({progress:0,reportedRevision:-1});
 const compactFrame=useMemo(()=>fitScene(nodes.bounds,new THREE.Vector3(.3,1.7,1.2),(nodes.camera as THREE.PerspectiveCamera).fov,size.width/size.height),[nodes,size.width,size.height]);
 const finePointer=useRef(false);
 const hoverCallback=useRef(props.onHover);
 hoverCallback.current=props.onHover;
 const selectable=canSelect(props.state);
 useEffect(()=>{if(!selectable||props.albumOpen||(!props.coffeeAvailable&&hovered.current==='COFFEE')){hovered.current=null;hoverCallback.current(null);document.body.style.cursor='';invalidate();}},[selectable,props.albumOpen,props.coffeeAvailable,invalidate]);
 useEffect(()=>{const query=matchMedia('(hover: hover) and (pointer: fine)');const update=()=>{finePointer.current=query.matches;};update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);
 useEffect(()=>{
  const leave=()=>{invalidate();hovered.current=null;hoverCallback.current(null);document.body.style.cursor='';};
  gl.domElement.addEventListener('pointerleave',leave);
  return()=>gl.domElement.removeEventListener('pointerleave',leave);
 },[gl,invalidate]);
 useEffect(()=>{let cancelled=false;gl.compileAsync(scene,camera).then(()=>{if(!cancelled){invalidate();props.onReady();}}).catch(()=>{if(!cancelled)props.onError();});const lost=(e:Event)=>{e.preventDefault();props.onError();};gl.domElement.addEventListener('webglcontextlost',lost);return()=>{cancelled=true;gl.domElement.removeEventListener('webglcontextlost',lost);document.body.style.cursor='';};},[scene]); // Scene load is the readiness boundary.
 useFrame((_,delta)=>{
  if(process.env.NODE_ENV==='development')gl.domElement.dataset.renderFrames=String(gl.info.render.frame);
  const dt=Math.min(delta,.05),{state,reduced}=props,a=animation.current;
  const aim=drag.preview.current??props.lampAim;
  if(nodes.lamp.aim(aim,dt,reduced))invalidate();
  const aimed=aim.x!==defaultAim.x||aim.z!==defaultAim.z;
  const power=moods[props.mood].lamp||(aimed?1.8:0);
  if(Math.abs(nodes.lamp.light.intensity-power)>.001){
   nodes.lamp.light.intensity=THREE.MathUtils.damp(nodes.lamp.light.intensity,power,6,dt);
   invalidate();
  }
  const coverAngle=props.albumOpen?Math.PI*.93:0;
  const bookFading=fadeGlow(nodes.bookGlow,props.albumAvailable&&!props.albumOpen&&hovered.current==='ALBUM',dt,reduced);
  const cupFading=fadeGlow(nodes.cupGlow,props.coffeeAvailable&&hovered.current==='COFFEE',dt,reduced);
  if(bookFading||cupFading)invalidate();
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
  const selected=nodes.sleeves[sections.indexOf(state.section)];
  pose.home.copy(nodes.sleevePos[sections.indexOf(state.section)]);
  pose.q.copy(selected.quaternion).multiply(pose.turn);
  pose.exit.copy(nodes.exits[sections.indexOf(state.section)]);
  pose.above.copy(nodes.plate);pose.above.y=pose.exit.y;
  if(a.revision!==state.revision){a.returnFromSleeve=state.phase==='returning'&&a.previousPhase==='extracting';a.previousPhase=state.phase;a.revision=state.revision;a.time=0;a.done=false;a.start.copy(nodes.root.position);a.quat.copy(nodes.root.quaternion);a.arm=nodes.arm.rotation.y;a.lift=nodes.lift.rotation.x;if(state.phase==='extracting'){nodes.root.position.copy(pose.home);nodes.root.quaternion.copy(pose.q);a.start.copy(pose.home);a.quat.copy(pose.q);nodes.record.rotation.y=0;}}
  a.time+=dt;
  const duration=durations[state.phase]??1,t=reduced?1:Math.min(1,a.time/duration),smooth=(x:number)=>x*x*(3-2*x);
  nodes.root.visible=state.phase!=='idle';
  if(state.phase==='extracting'||state.phase==='travelling'||state.phase==='placing')sampleOutboundTransfer(state.phase,t,pose.home,pose.exit,pose.above,nodes.plate,pose.q,pose.flat,nodes.root.position,nodes.root.quaternion);
  if(state.phase==='ready'||state.phase==='stopping'||state.phase==='stopped'){nodes.root.position.copy(nodes.plate);nodes.root.quaternion.identity();}
  if(state.phase==='starting'){nodes.arm.rotation.y=THREE.MathUtils.lerp(0,-.55,smooth(t));nodes.lift.rotation.x=-Math.sin(Math.PI*t)*.06;}
  if(state.phase==='stopping'){nodes.arm.rotation.y=THREE.MathUtils.lerp(a.arm,0,smooth(t));nodes.lift.rotation.x=THREE.MathUtils.lerp(a.lift,0,smooth(t));}
  if(state.phase==='stopped'){nodes.arm.rotation.y=0;nodes.lift.rotation.x=0;}
  if(state.phase==='open'||state.phase==='starting'){if(!reduced){nodes.record.rotation.y+=dt*3.49;nodes.platter.rotation.y+=dt*3.49;}}
  if(state.phase==='returning'){
   nodes.arm.rotation.y=THREE.MathUtils.lerp(a.arm,0,smooth(Math.min(1,t*4)));nodes.lift.rotation.x=-Math.sin(Math.PI*Math.min(1,t*4))*.06;
   sampleReturnTransfer(t,a.start,a.quat,pose.home,pose.exit,pose.above.y,pose.q,pose.flat,a.returnFromSleeve,pose.temp,nodes.root.position,nodes.root.quaternion);
  }
  if(state.phase==='idle'||state.phase==='ready'){nodes.arm.rotation.y=0;nodes.lift.rotation.x=0;}
  if(durations[state.phase]&&t>=1&&!a.done){a.done=true;props.onDone(state.revision);}
  let settling=false;
  nodes.sleeves.forEach((s,i)=>{const highlighted=canSelect(state)&&(props.focus??hovered.current)===sections[i];const lift=highlighted&&!reduced?.025:0;const target=nodes.sleevePos[i].y+lift;s.position.y=reduced?target:Math.abs(s.position.y-target)<.00001?target:THREE.MathUtils.damp(s.position.y,target,16,dt);const material=nodes.borders[i].material as THREE.LineBasicMaterial;if(Math.abs(s.position.y-target)>.00001||Math.abs(material.opacity-(highlighted?.75:0))>.001)settling=true;material.opacity=reduced?(highlighted?.75:0):THREE.MathUtils.damp(material.opacity,highlighted?.75:0,16,dt);});
  const aspect=size.width/size.height,compact=size.width<=900;
  if(compact){pose.cam.copy(compactFrame.position);pose.target.copy(compactFrame.target);}
  else {
   nodes.camera.getWorldPosition(pose.cam);pose.target.set(.035,.82,.055);
   pose.cam.sub(pose.target).multiplyScalar(Math.max(.86,1.25/aspect)).add(pose.target);
   if(!reduced&&finePointer.current){pose.cam.x+=pointer.x*.018*(1-cameraEase);pose.cam.y+=pointer.y*.01*(1-cameraEase);}
  }
  if(!reduced&&cameraEase>0){
   pose.axis.copy(pose.cam).sub(pose.target);
   pose.temp.copy(camera.up).cross(pose.axis).normalize().multiplyScalar(compact?0:.18*cameraEase);
   pose.cam.copy(pose.axis).multiplyScalar(1+(compact?.08:.16)*cameraEase).add(pose.target).add(pose.temp);
   pose.target.add(pose.temp);
  }
  const viewportKey=`${size.width}:${size.height}`;
  if(reduced||viewMoving||motion.progress>0||previousProgress>0||viewport.current!==viewportKey)camera.position.copy(pose.cam);
  else camera.position.lerp(pose.cam,1-Math.exp(-dt*5));
  viewport.current=viewportKey;camera.lookAt(pose.target);
  if(viewMoving||settling||camera.position.distanceToSquared(pose.cam)>1e-9||durations[state.phase]||(state.phase==='open'&&!reduced))invalidate();
  const perspective=camera as THREE.PerspectiveCamera;
  const original=nodes.camera as THREE.PerspectiveCamera;
  if(perspective.fov!==original.fov||perspective.aspect!==aspect){perspective.fov=original.fov;perspective.aspect=aspect;perspective.updateProjectionMatrix();}
 });
 const identify=(object:THREE.Object3D):Section|'LAMP'|'ALBUM'|'COFFEE'|null=>{let o:THREE.Object3D|null=object;while(o){if(o.name==='Coffee_Root')return props.coffeeAvailable?'COFFEE':null;if(o.name==='Notebook_Root')return props.albumAvailable?'ALBUM':null;if(o.name==='DESK_LAMP_Root')return 'LAMP';const i=nodes.sleeves.indexOf(o);if(i!==-1)return sections[i];o=o.parent;}return null;};
 const over=(e:ThreeEvent<PointerEvent>)=>{if(drag.gesture.current){e.stopPropagation();return;}invalidate();const id=hoverTarget(e,identify(e.object),canSelect(props.state));const next=id==='LAMP'?null:id;if(hovered.current!==next){hovered.current=next;props.onHover(next);}document.body.style.cursor=id==='LAMP'&&nodes.head.getObjectById(e.object.id)?'grab':id?'pointer':'';};
 return <primitive object={scene} dispose={null} onPointerDown={(e:ThreeEvent<PointerEvent>)=>drag.start(e,nodes.head)} onPointerMove={over} onClick={(e:ThreeEvent<MouseEvent>)=>{if(drag.suppressClick.current){e.stopPropagation();return;}const id=identify(e.object);if(id){e.stopPropagation();if(id==='LAMP')props.onMood();else if(id==='ALBUM')props.onAlbum();else if(id==='COFFEE')props.onCoffee();else props.onSelect(id);}}}/>;
}
export default function World(props:Props){return <div className={`world${props.hidden?' world-hidden':''}`} aria-hidden="true"><Canvas frameloop="demand" shadows="percentage" dpr={[1,1.25]} camera={{position:[.62,2.54,1.28],fov:35,near:.01,far:30}} gl={{antialias:true,powerPreference:'low-power'}} onCreated={({gl})=>{gl.toneMapping=THREE.AgXToneMapping;gl.toneMappingExposure=1;}} fallback={<p aria-hidden="true">3D is unavailable. Choose “Skip 3D” to continue.</p>}><Lighting mood={props.mood}/><Suspense fallback={null}><Scene {...props}/></Suspense></Canvas></div>;}
