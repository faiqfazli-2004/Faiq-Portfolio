import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, ShaderLib, SRGBColorSpace, Texture, TextureLoader, Vector3, type IUniform } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { defaultFinishes, elapsedTime, finishes, readout, savedFinishes } from '../lib/player.ts';
import { deckFinish, finishPlayer, loadCdCovers } from '../three/playerFinishes.ts';
import { finishDesk } from '../three/finishes.ts';
import { sections } from '../lib/content.ts';

test('elapsed time follows the media position through rollover, pauses, seeks and reset',()=>{
  assert.deepEqual([0,59.99,60,61.01,61.01,183.75,40,0,NaN,-1,Infinity].map(elapsedTime),
    ['00:00','00:59','01:00','01:01','01:01','03:03','00:40','00:00','00:00','00:00','00:00']);
  const zero='abcdef',one='bc',two='abdeg',three='abcdg',four='bcfg',five='acdfg';
  assert.deepEqual(readout('cassette',3,74.9),[zero,one,one,four]);
  assert.deepEqual(readout('cd',3,74.9),[zero,three,zero,one,one,four]);
  assert.deepEqual(readout('cd',5,120),[zero,five,zero,two,zero,zero]);
  for(let track=1;track<=5;track++){
    for(const seconds of [59.99,60,121.2,238.1,0]){
      assert.deepEqual(readout('cassette',track,seconds),readout('cd',track,seconds).slice(2));
    }
  }
});

test('each player remembers its own finish and falls back to A for invalid settings',()=>{
  assert.deepEqual(defaultFinishes,{turntable:'A',cassette:'A',cd:'A'});
  for(const value of [null,'null','false','{','[]'])assert.deepEqual(savedFinishes(value),defaultFinishes);
  const saved={turntable:'B',cassette:'C',cd:'A'};
  assert.deepEqual(savedFinishes(JSON.stringify(saved)),saved);
  assert.deepEqual(savedFinishes('{"cd":"B","cassette":"D","turntable":["A"],"extra":true}'),
    {...defaultFinishes,cd:'B'});
  for(const palette of Object.values(finishes)){
    assert.equal(new Set(Object.values(palette).map(item=>item.colour)).size,3);
  }
});

test('the turntable preserves the original graphite and keeps the other desk materials intact',async()=>{
  const bytes=readFileSync(new URL('../public/models/world-v2.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'geometry-only-test',loadTexture:()=>Promise.resolve(new Texture())}));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const original=(scene.getObjectByName('Turntable_Body') as Mesh).material;
  const setFinish=finishDesk(scene,new Texture());
  const body=(scene.getObjectByName('Turntable_Body') as Mesh).material;
  assert.notEqual(original,body);
  assert.equal(body,(scene.getObjectByName('Turntable_Top_Deck') as Mesh).material);
  assert.equal(body.color.getHexString(),'383739');
  const ink=scene.getObjectByName('TURNTABLE_Root__Details')!.children.find(o=>
    o instanceof Mesh&&o.material.name==='Turntable_Warm_Silver_Markings') as Mesh;
  const others=new Map();
  scene.traverse(o=>{if(o instanceof Mesh&&o.material!==body&&o!==ink)others.set(o.material,o.material.color.clone());});
  const silver=ink.material.color.clone();
  setFinish('B');
  assert.notDeepEqual(ink.material.color,silver);
  const light=body.color.getHexString();
  for(const [m,c] of others)assert.deepEqual(m.color,c,m.name);
  setFinish('C');
  assert.equal(new Set(['383739',light,body.color.getHexString()]).size,3);
  assert.deepEqual(ink.material.color,silver);
  setFinish('A');
  assert.equal(body.color.getHexString(),'383739');
});

for(const format of ['cassette','cd'] as const){
  const tape=format==='cassette';
  async function loadPlayer(){
    const file=readFileSync(new URL('../public/models/'+format+'.glb',import.meta.url));
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
      file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
    return {scene,deck:scene.getObjectByName(tape?'CASSETTE_Root':'CD_PLAYER_Root')!};
  }

  if(!tape)test('each hinged CD booklet has its own upright, proportional photo and releases it on disposal',async()=>{
    const {scene}=await loadPlayer();
    const cases=sections.map(id=>({id,part:scene.getObjectByName('Jewel_'+id[0]+id.slice(1).toLowerCase())!}));
    const loader=new TextureLoader();
    loader.loadAsync=async url=>{
      assert.ok(readFileSync(new URL('../public'+url,import.meta.url)).length>0);
      // Exercise both portrait and landscape cropping without a browser image decoder.
      const photo=new Texture(url.endsWith('contact.jpg')?{width:640,height:960}:{width:1600,height:800});
      photo.name=url;
      return photo;
    };
    const photos=await loadCdCovers(cases,loader);
    const {dispose}=finishPlayer(scene,photos);
    const released=new Set<Texture>();
    for(const {part,id} of cases){
      const lid=part.getObjectByName(part.name.replace('Jewel_','Jewel_Lid_'))!;
      const print=lid.children.find(o=>o instanceof Mesh&&o.material.map) as Mesh;
      const photo=print.material.map;
      assert.equal(photo.name,'/artwork/cd/'+id.toLowerCase()+'.jpg');
      assert.equal(photo.colorSpace,SRGBColorSpace);
      assert.equal(print.material.emissiveMap,photo);
      photo.addEventListener('dispose',()=>released.add(photo));
      const {position,uv}=print.geometry.attributes;
      const u=[],v=[];
      for(let i=0;i<uv.count;i++){
        u.push(uv.getX(i));v.push(uv.getY(i));
        assert.ok(u[i]>=0&&u[i]<=1&&v[i]>=0&&v[i]<=1);
      }
      for(let i=1;i<uv.count;i++){
        assert.equal(Math.sign(u[i]-u[0]),Math.sign(position.getX(i)-position.getX(0)));
        assert.equal(Math.sign(v[i]-v[0]),Math.sign(position.getZ(0)-position.getZ(i)));
      }
      const width=(Math.max(...u)-Math.min(...u))*photo.image.width;
      const height=(Math.max(...v)-Math.min(...v))*photo.image.height;
      assert.ok(Math.abs(width/height-192/122)<.0001);
      if(id==='CONTACT')assert.ok((1-Math.max(...v))*photo.image.height<130);
    }
    dispose();
    assert.equal(released.size,5);
  });

  if(!tape)test('the spinning disc uses the selected booklet photo with an unstretched square crop',async()=>{
    const {scene}=await loadPlayer();
    const cases=sections.map(id=>({id,part:scene.getObjectByName('Jewel_'+id[0]+id.slice(1).toLowerCase())!}));
    const loader=new TextureLoader();
    loader.loadAsync=async url=>new Texture(url.endsWith('contact.jpg')?{width:640,height:960}:{width:1280,height:853});
    const covers=await loadCdCovers(cases,loader);
    const {selectDisc,dispose}=finishPlayer(scene,covers);
    const disc=scene.getObjectByName('Disc_PortfolioMix')!;
    const face=disc.children.find(o=>o instanceof Mesh&&o.material.name==='radial diffraction') as Mesh;
    const uniforms:Record<string,IUniform>={};
    face.material.onBeforeCompile({...ShaderLib.standard,uniforms});
    // Switching sections reuses the compiled material and the booklet textures.
    for(const i of [0,4,2,3,1,0]){
      selectDisc(i);
      const booklet=cases[i].part.getObjectsByProperty('isMesh',true).find(o=>
        o instanceof Mesh&&o.material.name==='lakeside covers') as Mesh;
      const photo=booklet.material.map;
      assert.equal(uniforms.discPhoto.value,photo);
      const {x,y,z,w}=uniforms.discRegion.value;
      assert.ok(x>=0&&y>=0&&x+z<=1&&y+w<=1&&z>0&&w>0);
      assert.ok(Math.abs(z*photo.image.width-w*photo.image.height)<.001);
    }
    dispose();
  });

  test(format+' recolours only the casing and ink, restoring the original vertex colours byte for byte',async()=>{
    const {scene,deck}=await loadPlayer();
    const setFinish=deckFinish(deck);
    const colours=new Map<Mesh,Uint8Array>();
    scene.traverse(o=>{
      if(o instanceof Mesh&&o.geometry.attributes.color)colours.set(o,o.geometry.attributes.color.array.slice());
    });
    for(const id of ['B','C','B','A'] as const){
      setFinish(id);
      const changed=new Set<string>();
      for(const [part,original] of colours){
        const attr=part.geometry.attributes.color;
        if(Buffer.from(attr.array).equals(Buffer.from(original)))continue;
        const name=part.material.name;
        assert.ok(part.parent===deck||part.parent?.name==='CD_Lid_Hinge',part.name);
        changed.add(name);
        const i=attr.array.findIndex((byte:number,index:number)=>byte!==original[index]);
        const rgb=name==='Brushed'?(id==='B'?[9,9,9]:[70,55,41]):[188,172,141];
        assert.deepEqual(Array.from(attr.array.slice(i,i+3)),rgb);
      }
      const ink=format==='cassette'?['Matte']:['Matte','Enamel'];
      assert.deepEqual(changed,new Set(id==='A'?[]:id==='B'?['Brushed',...ink]:['Brushed']));
    }
  });

  test(format+' loads independently with five cases, mechanical pivots and addressable segments',async()=>{
    const {scene,deck}=await loadPlayer();
    assert.equal(scene.children.length,2);
    assert.equal(scene.getObjectByName('TURNTABLE_Root'),undefined);
    assert.ok(Math.abs(deck.position.y-.76)<.0001);
    const required=tape?['Door_Hinge','Cassette_EjectLift','Reel_L_Supply','Reel_R_Takeup','Key_Play',
      'Key_Pause','Key_Stop','Key_Rew','Key_Ffwd','Key_Eject']:['CD_Lid_Hinge','Disc_Transfer',
      'Disc_PortfolioMix','Spindle_Rotation','Button_PlayPause','Button_Eject','Button_Stop','Button_Previous','Button_Next'];
    for(const id of required)assert.ok(deck.getObjectByName(id),id);
    for(const section of sections){
      const name=(tape?'Case_':'Jewel_')+section[0]+section.slice(1).toLowerCase();
      assert.ok(scene.getObjectByName(name)!.getWorldPosition(new Vector3()).x<-.2);
    }
    const addresses=new Set<number>();
    let faces=0;
    deck.traverse(o=>{
      if(!(o instanceof Mesh)||o.material.name!=='Readout')return;
      ++faces;
      const cells=o.geometry.getAttribute('uv');
      for(let i=0;i<cells.count;i++)addresses.add(cells.getX(i));
    });
    assert.equal(faces,1);
    const range=(start:number,n:number)=>Array.from({length:n},(_,i)=>start+i);
    // Four digits and colon plus two 30-cell VU meters, or six digits and play indicator.
    assert.deepEqual(addresses,new Set(tape?[...range(0,29),...range(32,60)]:range(0,43)));
  });
}
