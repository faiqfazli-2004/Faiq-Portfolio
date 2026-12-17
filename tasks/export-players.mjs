// Run with Node from web/. BLENDER can point to a local Blender 5.3 executable.
// Only the two derivatives under public/models are written, never the room or blends.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeshoptEncoder as encoder } from 'meshoptimizer';

const ext='EXT_meshopt_compression';
const blender=process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const dir=mkdtempSync(join(tmpdir(),'faiq-player-'));
await encoder.ready;
for (const [format,path] of Object.entries({cassette:'cassette-phase-2/FAIQ-Cassette',cd:'cd-phase-3/FAIQ-CD'})) {
  const file=join(dir,format);
  const run=spawnSync(blender,['-b','--factory-startup','--disable-autoexec','-t','8','../blender/'+path+'.blend',
    '--python-exit-code','1','-P','tasks/player-geometry.py','--',format,file],{stdio:'inherit',windowsHide:true});
  if(run.status!==0)throw run.error || new Error('Could not extract '+format);
  const scene=JSON.parse(readFileSync(file+'.json'));
  const bytes=readFileSync(file+'.bin');
  const glb=encode(scene,bytes);
  writeFileSync('public/models/'+format+'.glb',glb);
  console.log(format,glb.length,'bytes');
  unlinkSync(file+'.json');
  unlinkSync(file+'.bin');
}
rmdirSync(dir);

function encode({nodes,materials,primitives},bytes) {
  const names=Object.keys(nodes), finishes=Object.keys(materials);
  const gltf={
    asset:{version:'2.0',generator:'FAIQ / desk players'},extensionsUsed:[ext],extensionsRequired:[ext],
    scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],
    materials:Object.values(materials).map(({name,metal,rough,emit,alpha})=>({
      name,pbrMetallicRoughness:{metallicFactor:metal,roughnessFactor:rough,baseColorFactor:[1,1,1,alpha]},
      alphaMode:alpha<1?'BLEND':'OPAQUE',extras:{emit}
    })),
  };
  for(const name of names){
    const {parent,matrix}=nodes[name];
    if(!parent)gltf.scenes[0].nodes.push(names.indexOf(name));
    const children=names.flatMap((n,i)=>nodes[n].parent===name?[i]:[]);
    gltf.nodes.push({name,matrix,...(children.length?{children}:{})});
  }
  const chunks=[];
  let offset=0,decoded=0;
  function accessor(array,count,type,componentType,extra={},filter) {
    const stride=array.byteLength/count;
    const mode=type==='SCALAR'?'TRIANGLES':'ATTRIBUTES';
    const src=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const compressed=encoder.encodeGltfBuffer(src,count,stride,mode,0);
    const bufferView=gltf.bufferViews.push({
      buffer:1,byteOffset:decoded,byteLength:array.byteLength,target:type==='SCALAR'?34963:34962,
      extensions:{[ext]:{buffer:0,byteOffset:offset,byteLength:compressed.length,byteStride:stride,count,mode,filter}},
    })-1;
    decoded+=(array.byteLength+3)&~3;
    const padding=(4-compressed.length%4)%4;
    chunks.push(compressed,Buffer.alloc(padding));
    offset+=compressed.length+padding;
    return gltf.accessors.push({bufferView,type,componentType,count,...extra})-1;
  }

  for(const p of primitives){
    const start=bytes.byteOffset+p.offset;
    const vertex=new Float32Array(bytes.buffer,start,p.count*p.stride);
    const indices=new Uint32Array(bytes.buffer,start+vertex.byteLength,p.indices);
    const [mapping,n]=encoder.reorderMesh(indices,true,true);
    const xyz=new Float32Array(n*3), normal=new Float32Array(n*3), rgba=new Uint8Array(n*4), uv=new Float32Array(n*2);
    const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v);
    for(let i=0;i<p.count;++i){
      const j=mapping[i],base=p.stride*i;
      if(j>=n)continue;
      for(let k=0;k<3;++k){
        const v=vertex[base+k];
        min[k]=Math.min(min[k],v);
        max[k]=Math.max(max[k],v);
        xyz[j*3+k]=v;
        normal[j*3+k]=vertex[base+3+k];
        rgba[j*4+k]=Math.round(vertex[base+6+k]*255);
      }
      rgba[j*4+3]=255;
      if(p.stride>9)uv.set(vertex.subarray(base+9,base+11),j*2);
    }
    const attributes={
      POSITION:accessor(encoder.encodeFilterExp(xyz,n,12,19,'SharedVector'),n,'VEC3',5126,{min,max},'EXPONENTIAL'),
      NORMAL:accessor(normal,n,'VEC3',5126),
      COLOR_0:accessor(rgba,n,'VEC4',5121,{normalized:true}),
    };
    if(p.stride>9)attributes.TEXCOORD_0=accessor(uv,n,'VEC2',5126);
    const target=gltf.nodes[names.indexOf(p.node)];
    if(target.mesh===undefined)target.mesh=gltf.meshes.push({primitives:[]})-1;
    const small=n<65535;
    gltf.meshes[target.mesh].primitives.push({attributes,material:finishes.indexOf(p.name),
      indices:accessor(small?new Uint16Array(indices):indices,p.indices,'SCALAR',small?5123:5125)});
  }
  gltf.buffers=[{byteLength:offset},{byteLength:decoded,extensions:{[ext]:{fallback:true}}}];
  const json=Buffer.from(JSON.stringify(gltf));
  const pad=Buffer.alloc((4-json.length%4)%4,32);
  const words=(...values)=>Buffer.from(new Uint32Array(values).buffer);
  const len=json.length+pad.length;
  return Buffer.concat([words(0x46546c67,2,28+len+offset,len,0x4e4f534a),json,pad,words(offset,0x004e4942),...chunks]);
}
