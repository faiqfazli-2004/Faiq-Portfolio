import * as THREE from 'three';
import { readout, type Deck } from '../lib/player';
import type { SpeakerMix } from '../lib/speakers';

// One mesh per faceplate. UV.x addresses the original Blender filaments,
// separator dots and meter cells so they can all share one draw call.
export function playerDisplay(mesh:THREE.Mesh,format:Deck) {
  const tape=format==='cassette';
  const address=mesh.geometry.getAttribute('uv');
  const colors=new THREE.BufferAttribute(new Float32Array(address.count*3),3);
  colors.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute('color',colors);
  mesh.material=new THREE.MeshBasicMaterial({vertexColors:true});
  mesh.castShadow=false;
  const lit=new THREE.Color(tape?'#48d4ff':'#ff9a18').multiplyScalar(tape?3:4);
  const dim=new THREE.Color(tape?'#152837':'#321a07');
  const meter=new THREE.Color('#1597ff').multiplyScalar(2.6);
  const levels=[0,0], peaks=[0,0];
  let lastTrack=-1, lastSecond=-1, lastMeter=-1;
  let digits:string[]=[];
  return (track:number,seconds:number,playing:boolean,mix:SpeakerMix,dt:number,reduced:boolean)=>{
    if(tape){
      for(let i=0;i<2;++i){
        const strength=playing&&!reduced?mix.tapeLevel(i):0;
        levels[i]=Math.max(strength,levels[i]-dt*45);
        peaks[i]=Math.max(strength,peaks[i]-dt*10);
        if(!playing||reduced)levels[i]=peaks[i]=0;
      }
    }
    const meterState=tape?Math.round(levels[0])|(Math.round(levels[1])<<5)|
      (Math.round(peaks[0])<<10)|(Math.round(peaks[1])<<15):Number(playing);
    const second=Math.floor(seconds);
    if(lastTrack!==track||lastSecond!==second){
      digits=readout(format,track,second);
      lastTrack=track;
      lastSecond=second;
    }else if(meterState===lastMeter)return;
    lastMeter=meterState;
    for(let i=0;i<address.count;++i){
      const cell=address.getX(i);
      let color=dim;
      if(tape&&cell>=32){
        const channel=cell>=62?1:0;
        const bar=cell-32-channel*30;
        if(bar<Math.round(levels[channel]))color=bar<20?meter:lit;
        if(bar===Math.round(peaks[channel])-1)color=lit;
      }else if(!tape&&cell===42){
        color=playing?lit:dim;
      }else if((tape&&cell===28) || digits[Math.floor(cell/7)]?.includes('abcdefg'[cell%7])){
        color=lit;
      }
      colors.setXYZ(i,color.r,color.g,color.b);
    }
    colors.needsUpdate=true;
  };
}
