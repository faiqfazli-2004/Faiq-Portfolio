import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OBB } from 'three/addons/math/OBB.js';
import { Matrix4, Object3D, Vector3 } from 'three';
import { mediaTransfer, transferProgress } from '../three/mediaTransfer.ts';
import { sections } from '../lib/content.ts';

test('both transfers join seamlessly and reverse from any interrupted phase',()=>{
  assert.equal(transferProgress('extracting',1,1),transferProgress('travelling',0,1));
  assert.equal(transferProgress('travelling',1,1),transferProgress('placing',0,1));
  assert.equal(transferProgress('placing',1,1),1);
  for(const phase of ['extracting','travelling','placing','ready','open','paused','stopped'] as const){
    for(const t of [0,.15,.5,.76,1]){
      const p=transferProgress(phase,t,1);
      assert.equal(transferProgress('returning',0,p),p);
      assert.equal(transferProgress('returning',.5,p),p*.5);
      assert.equal(transferProgress('returning',1,p),0);
    }
  }
});

function bound(part:Object3D,centre:Vector3,half:Vector3){
  const transform=part.matrixWorld.clone().multiply(new Matrix4().makeTranslation(centre));
  return new OBB(new Vector3(),half.clone()).applyMatrix4(transform);
}

for(const format of ['cassette','cd'] as const){
  test(format+' opens each real case and returns the same medium without crossing neighbouring cases',async()=>{
    const tape=format==='cassette';
    const file=readFileSync(new URL('../public/models/'+format+'.glb',import.meta.url));
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
      file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
    const get=(name:string)=>scene.getObjectByName(name)!;
    const cases=sections.map(id=>get((tape?'Case_':'Jewel_')+id[0]+id.slice(1).toLowerCase()));
    const lids=cases.map(c=>get(c.name.replace('_','_Lid_')));
    const item=get(tape?'Tape_PortfolioMix':'Disc_PortfolioMix');
    const hinge=get(tape?'Door_Hinge':'CD_Lid_Hinge');
    scene.updateMatrixWorld();
    const original=item.matrixWorld.clone(),closed=hinge.rotation.x;
    const rest=cases.map(c=>c.matrixWorld.clone());
    const travel=mediaTransfer(scene,format,cases);
    const half=tape?new Vector3(.1,.0112,.065):new Vector3(.114,.0081,.0985);
    const centre=new Vector3(0,0,-half.z);
    const sample=(p:number,i:number)=>{
      travel.pose(p,i,-1,1/60,false);
      scene.updateMatrixWorld(true);
    };
    for(let i=0;i<cases.length;i++){
      assert.equal(lids[i].parent,cases[i]);
      sample(0,i);
      assert.equal(item.parent!.visible,false);
      const path:Matrix4[]=[];
      for(let k=0;k<=200;k++){
        sample(k/200,i);
        path.push(item.matrixWorld.clone());
        const active=bound(cases[i],centre,half);
        const cover=tape?bound(lids[i],new Vector3(0,0,-.063),new Vector3(.1,.0017,.065)):
          bound(lids[i],new Vector3(.103,0,0),new Vector3(.103,.0021,.0984));
        for(let j=0;j<cases.length;j++){
          if(i===j)continue;
          const other=bound(cases[j],centre,half);
          assert.ok(!active.intersectsOBB(other)&&!cover.intersectsOBB(other),sections[i]+' vs '+sections[j]+' at '+k);
        }
        if(k>73&&k<139){
          const media=tape?bound(item,new Vector3(),new Vector3(.092,.0078,.056)):
            bound(item,new Vector3(0,.001,0),new Vector3(.136,.001,.136));
          assert.ok(!media.intersectsOBB(active)&&!media.intersectsOBB(cover),'case clearance at '+k);
        }
        if(k===60){
          const inside=cases[i].worldToLocal(item.getWorldPosition(new Vector3()));
          assert.ok(inside.distanceTo(centre)<.01);
          assert.ok(Math.abs(tape?lids[i].rotation.x:lids[i].rotation.z)>1.7);
        }
        if(k===120){
          assert.ok(item.parent!.visible);
          assert.ok(Math.abs(hinge.rotation.x-closed)>.6);
        }
      }
      assert.ok(item.matrixWorld.elements.every((v,j)=>Math.abs(v-original.elements[j])<1e-6));
      assert.equal(hinge.rotation.x,closed);
      for(let k=200;k>=0;k--){
        sample(k/200,i);
        assert.deepEqual(item.matrixWorld,path[k]);
      }
      assert.equal(item.parent!.visible,false);
      cases.forEach((c,j)=>assert.deepEqual(c.matrixWorld,rest[j]));
    }
  });
}
