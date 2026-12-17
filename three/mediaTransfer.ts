import { Euler, Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { Phase } from '../lib/machine';
import type { Deck } from '../lib/player';

const {smoothstep,degToRad,lerp}=MathUtils;

// One reversible clock for the case, medium and machine. The room also
// advances it on vinyl so switching format mid-flight needs no restart.
export function transferProgress(phase:Phase,t:number,returnFrom:number) {
  switch(phase){
    case 'idle': return 0;
    case 'extracting': return .32*t;
    case 'travelling': return .32+.42*t;
    case 'placing': return .74+.26*t;
    case 'returning': return returnFrom*(1-t);
    default: return 1;
  }
}

export function mediaTransfer(scene:Group,format:Deck,cases:Object3D[]) {
  const tape=format==='cassette';
  const deckPart=(name:string)=>{
    const part=scene.getObjectByName(name);
    if(!part)throw new Error('Missing player component '+name);
    return part;
  };
  const hinge=deckPart(tape?'Door_Hinge':'CD_Lid_Hinge');
  const closedPitch=hinge.rotation.x;
  const medium=deckPart(tape?'Tape_PortfolioMix':'Disc_PortfolioMix');
  // Keep a locator in the original carrier. The moving object uses a
  // separate parent so winding the reels or spinning the disc stays local.
  const socket=new Object3D();
  socket.position.copy(medium.position);
  socket.quaternion.copy(medium.quaternion);
  medium.parent!.add(socket);
  const carriage=new Group();
  carriage.name='Media_Transfer';
  scene.add(carriage);
  carriage.add(medium);
  medium.position.setScalar(0);
  medium.quaternion.identity();
  carriage.visible=false;

  const rack=cases[0].parent!;
  const half=tape ? .065 : .0985;
  const heldRotation=new Quaternion().setFromEuler(
    new Euler(degToRad(tape?49:39),degToRad(tape?12:3),0,'YXZ'));
  // Present the case above the front rail. Rotate about the bottom edge
  // only once it has cleared the pocket immediately in front of it.
  const heldCentre=tape ? new Vector3(-.327,.998,.239) : new Vector3(-.263,1.055,.166);
  const heldFoot=new Vector3(0,0,half).applyQuaternion(heldRotation).add(heldCentre);
  rack.worldToLocal(heldFoot);
  const heldLocal=rack.getWorldQuaternion(new Quaternion()).invert().multiply(heldRotation);
  const sleeves=cases.map((part,i)=>{
    const cover=deckPart(part.name.replace('_','_Lid_'));
    const foot=part.position.clone(),rotation=part.quaternion.clone();
    const clear=i===0 ? .068 : 2*half+.009;
    return {part,cover,foot,rotation,clear,hover:0};
  });

  // A 272 mm review disc and a 179 mm tray were sized independently in
  // Blender. Match the hub while stored and blend to platter scale in flight.
  const inCase=tape?new Vector3(0,-.0001,-half):new Vector3(.009,.00148,-half);
  const fitted=tape?1:.652;
  const from=new Vector3(),to=new Vector3(),fromQ=new Quaternion(),toQ=new Quaternion();
  const liftAxis=new Vector3(),inverse=new Quaternion();
  let manual=0,holdOpen=false;

  function pose(p:number,index:number,hover:number,dt:number,reduced:boolean) {
    let settling=false;
    const approach=(value:number,target:number,speed:number)=>{
      if(reduced||Math.abs(value-target)<1e-6)return target;
      settling=true;
      return value+MathUtils.clamp(target-value,-dt*speed,dt*speed);
    };
    // Stow the case as soon as the medium has cleared its rim. Playing
    // the same curve in reverse gets the empty tray ready for ejection.
    const fan=smoothstep(p,0,.102)*(1-smoothstep(p,.753,.86));
    const raise=smoothstep(p,.029,.119)*(1-smoothstep(p,.748,.838));
    const present=smoothstep(p,.119,.223)*(1-smoothstep(p,.644,.748));
    const uncover=smoothstep(p,.195,.314)*(1-smoothstep(p,.525,.644));
    for(let i=0;i<sleeves.length;i++){
      const s=sleeves[i],moving=i===index;
      const highlighted=i===hover&&!reduced&&(p===0||p===1);
      // Start lifting from the hover pose without first dropping the case.
      if(!moving||p===0||p>=.119)s.hover=approach(s.hover,highlighted ? .021 : 0,.16);
      const offset=moving?lerp(s.hover,s.clear,raise):s.hover;
      // Fan the nearer cases around their own feet. Slide along the
      // tilted pocket so a rear cover stays below the overhead framing.
      s.part.position.copy(s.foot);
      s.part.quaternion.copy(s.rotation);
      if(i<=index){
        const degrees=tape?27:47;
        s.part.rotateX(degToRad(degrees+1.3*(index-i))*fan*(1-.4*present));
      }
      s.part.translateZ(-offset);
      if(moving){
        s.part.position.lerp(heldFoot,present);
        s.part.quaternion.slerp(heldLocal,present);
      }
      const angle=moving?uncover*degToRad(tape?136:111):0;
      if(tape)s.cover.rotation.x=angle;
      else s.cover.rotation.z=angle;
    }

    if(p>=.415)holdOpen=false;
    manual=approach(manual,holdOpen?1:0,1.65);
    const open=smoothstep(p,.2,.415)*(1-smoothstep(p,.837,1));
    hinge.rotation.x=closedPitch+degToRad(tape?35:-81)*Math.max(open,smoothstep(manual,0,1));

    // Work in the imported scene's coordinates, independent of camera or
    // room transforms. Start flush against the case and lift off its pins.
    const source=cases[index];
    scene.getWorldQuaternion(inverse).invert();
    from.copy(inCase);
    from.y+=(tape ? .072 : .088)*smoothstep(p,.31,.413);
    scene.worldToLocal(source.localToWorld(from));
    source.getWorldQuaternion(fromQ).premultiply(inverse);
    socket.getWorldPosition(to);
    scene.worldToLocal(to);
    socket.getWorldQuaternion(toQ).premultiply(inverse);
    if(tape){
      // The cradle has an open top. Slide down its local rails only
      // after the tape is square to the slot and the door fully open.
      liftAxis.set(0,0,-1).applyQuaternion(toQ);
      to.addScaledVector(liftAxis,.144*(1-smoothstep(p,.695,.838)));
    }else{
      // Clear the upright lid, then line up the centre hole before the
      // final vertical drop onto the spindle.
      to.z+=.072*(1-smoothstep(p,.69,.785));
      to.y+=.129*(1-smoothstep(p,.69,.837));
    }
    const across=smoothstep(p,.412,.695);
    carriage.position.lerpVectors(from,to,across);
    if(!tape)carriage.position.x=lerp(from.x,to.x,smoothstep(p,.412,.64));
    const arc=4*across*(1-across);
    carriage.position.y+=arc*(tape ? .056 : .098);
    carriage.position.z+=arc*(tape ? .048 : .112);
    carriage.quaternion.slerpQuaternions(fromQ,toQ,across);
    carriage.scale.setScalar(lerp(fitted,1,across));
    carriage.visible=p>0;
    return settling;
  }
  return {pose,toggle:()=>{holdOpen=!holdOpen;}};
}
