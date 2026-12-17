import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sections } from '../lib/content';
import type { Deck, Transport } from '../lib/player';
import type { State } from '../lib/machine';
import type { SpeakerMix } from '../lib/speakers';
import type { DeskHover } from './hover';
import { deckFinish, finishPlayer, loadCdCovers } from './playerFinishes';
import { mediaTransfer } from './mediaTransfer';
import { playerDisplay } from './playerDisplay';

const keyNames:Partial<Record<string,Transport>>={
  Key_Play:'play',Key_Pause:'pause',Key_Stop:'stop',Key_Rew:'rewind',Key_Ffwd:'forward',Key_Eject:'eject',
  Button_PlayPause:'toggle',Button_Next:'next',Button_Previous:'previous',Button_Stop:'stop',Button_Eject:'eject',
};

export async function loadDeck(format:Deck) {
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/'+format+'.glb');
  const tape=format==='cassette';
  const get=(name:string)=>{
    const part=scene.getObjectByName(name);
    if(!part)throw new Error('Missing '+name);
    return part;
  };
  const cases=sections.map(id=>{
    const part=get((tape?'Case_':'Jewel_')+id[0]+id.slice(1).toLowerCase());
    return {part,id};
  });
  const transfer=mediaTransfer(scene,format,cases.map(c=>c.part));
  const rotors=(tape?['Reel_L_Supply','Reel_R_Takeup']:['Disc_PortfolioMix','Spindle_Rotation','Lid_MagneticClamp'])
    .map(name=>{const part=get(name);return {part,angle:part.rotation.y};});
  const sled=scene.getObjectByName('Optical_Sled');
  const buttons=Object.entries(keyNames).flatMap(([name,key])=>{
    const part=scene.getObjectByName(name);
    return part?[{part,key,origin:part.position.clone(),pitch:part.rotation.x,pressed:0}]:[];
  });
  const covers=tape?null:await loadCdCovers(cases);
  const {display,selectDisc,dispose}=finishPlayer(scene,covers);
  const show=playerDisplay(display,format);
  const focus=new THREE.Vector3(0,tape ? .94 : .847,tape ? .05 : .09);
  return {
    scene,format,dispose,focus,
    setFinish:deckFinish(get(tape?'CASSETTE_Root':'CD_PLAYER_Root')),
    identify(o:THREE.Object3D):DeskHover|null{
      return cases.find(c=>c.part===o)?.id??buttons.find(b=>b.part===o)?.key??null;
    },
    press(key:Transport,state:State) {
      const button=buttons.find(b=>b.key===key);
      if(button)button.pressed=.2;
      if(key==='eject'&&state.phase==='idle'){
        transfer.toggle();
        return true;
      }
      return false;
    },
    frame(state:State,progress:number,dt:number,reduced:boolean,highlight:DeskHover|null,
      audio:HTMLAudioElement|null,mix:SpeakerMix) {
      const phase=state.phase,index=sections.indexOf(state.section);
      const idle=phase==='idle';
      const playing=!!audio&&!audio.paused&&!audio.ended&&(phase==='starting'||phase==='open');
      const seconds=idle?0:audio?.currentTime??0;
      const portion=audio?.duration?seconds/audio.duration:0;
      // The outgoing disc keeps its print until the next case actually opens.
      if(!tape)selectDisc(index);
      show(idle?0:index+1,seconds,playing,mix,dt,reduced);
      const hovered=cases.findIndex(c=>c.id===highlight);
      let settling=transfer.pose(progress,index,hovered,dt,reduced);
      if(sled)sled.position.z=-.054-.048*portion;
      if(!reduced&&phase!=='returning'){
        rotors.forEach(({part,angle},i)=>{
          // Apparent rates follow the media clock, including pauses and seeks.
          const rate=tape?(i===0?2.6+.48*portion:3.56-.48*portion):12.8-2.3*portion;
          part.rotation.y=angle-seconds*rate;
        });
      }
      for(const b of buttons){
        const down=b.pressed>0||(tape&&((b.key==='play'&&playing)||(b.key==='pause'&&phase==='paused')));
        if(b.pressed>0){b.pressed-=dt;settling=true;}
        if(tape)b.part.rotation.x=b.pitch+(down ? .088 : 0);
        else if(down){
          b.part.position.copy(b.origin);
          b.part.translateY(-.001);
        }else b.part.position.copy(b.origin);
      }
      return settling;
    },
  };
}

export type PlayerDeck=Awaited<ReturnType<typeof loadDeck>>;
