import * as THREE from 'three';
import type { Finish } from '../lib/player';
import type { Section } from '../lib/machine';

type RGB=[number,number,number];

// The GLBs batch several alloys and inks into each mesh. Match the exported
// linear RGB bytes once, leaving the alpha, trim, moving controls and media alone.
export function deckFinish(deck:THREE.Object3D){
  const updates:((id:Finish)=>void)[]=[];
  deck.traverse(part=>{
    if(!(part instanceof THREE.Mesh)||
      (part.parent!==deck&&part.parent?.name!=='CD_Lid_Hinge'))return;
    const color=part.geometry.getAttribute('color');
    if(color?.itemSize!==4||!(color.array instanceof Uint8Array))return;
    const metal=part.material.name==='Brushed';
    let original:RGB;
    switch(part.material.name){
      case 'Brushed': original=deck.name==='CASSETTE_Root'?[192,194,188]:[208,188,152];break;
      case 'Matte': original=[1,2,2];break;
      case 'Enamel': original=[6,3,3];break;
      default:return;
    }
    const bytes=color.array,offsets:number[]=[];
    for(let i=0;i<bytes.length;i+=4){
      if(bytes[i]===original[0]&&bytes[i+1]===original[1]&&bytes[i+2]===original[2])offsets.push(i);
    }
    if(!offsets.length)return;
    const tones:Record<Finish,RGB>=metal
      ?{A:original,B:[9,9,9],C:[70,55,41]}
      :{A:original,B:[188,172,141],C:original};
    updates.push(id=>{
      for(const offset of offsets)bytes.set(tones[id],offset);
      color.needsUpdate=true;
    });
  });
  let current:Finish='A';
  return (id:Finish)=>{
    if(current===id)return;
    for(const update of updates)update(id);
    current=id;
  };
}

// Sample the colour stops of the approval render in linear space.
function spectrum(){
  const stops:[number,string][]=[
    [0,'908A88'],[.085,'91818B'],[.132,'AC6DA9'],[.173,'525FE6'],[.204,'30C7E8'],
    [.231,'64E89F'],[.254,'F6D865'],[.286,'FF795B'],[.329,'B76975'],[.407,'BFB5A5'],
    [.509,'777375'],[.555,'9694A5'],[.577,'8095B7'],[.598,'80BAB4'],[.621,'E3AA7C'],
    [.639,'C49797'],[.685,'B5ADA1'],[.737,'91877A'],[.809,'D7CFC2'],[.856,'CE8C9F'],
    [.893,'918DB5'],[.928,'83A7B9'],[.966,'B0B0A7'],[1,'908A88'],
  ];
  const data=new Uint8Array(256*4);
  let i=0;
  for(let x=0;x<256;x++){
    const u=x/255;
    while(stops[i+1][0]<u)i++;
    const color=new THREE.Color('#'+stops[i][1]).lerp(new THREE.Color('#'+stops[i+1][1]),
      THREE.MathUtils.smoothstep(u,stops[i][0],stops[i+1][0]));
    data.set([255*color.r,255*color.g,255*color.b,255],x*4);
  }
  const texture=new THREE.DataTexture(data,256,1);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// Fraction of the vertical crop taken from the top of each photograph.
// The Contact portrait needs more sky above the subject than a centred crop leaves.
const cropTop:Record<Section,number>={WORK:.78,ABOUT:.8,SKILLS:1,JOURNEY:.35,CONTACT:.13};

// Square crops on the disc have to leave space for the spindle. These are
// the horizontal and vertical bias within the spare pixels and the fraction
// of the shorter image side to print. The booklet keeps its own wide crop.
const discFraming:Record<Section,[number,number,number]>={
  WORK:[.94,.96,.81],
  ABOUT:[.81,.5,.95],
  SKILLS:[0,.88,.94],
  JOURNEY:[.555,.09,.632],
  CONTACT:[.5,.31,1],
};

function discCrop(photo:THREE.Texture<HTMLImageElement>,id:Section){
  const {width,height}=photo.image;
  const [left,top,scale]=discFraming[id];
  const side=Math.min(width,height)*scale;
  const u=side/width,v=side/height;
  return new THREE.Vector4((1-u)*left, (1-v)*(1-top), u, v);
}

export function loadCdCovers(cases:{id:Section;part:THREE.Object3D}[],loader=new THREE.TextureLoader()){
  return Promise.all(cases.map(async({id,part})=>{
    const face=part.getObjectsByProperty('isMesh',true).find(o=>
      o instanceof THREE.Mesh&&o.material.name==='lakeside covers');
    if(!(face instanceof THREE.Mesh)||!(face.material instanceof THREE.MeshStandardMaterial)){
      throw new Error('Missing booklet artwork on '+part.name);
    }
    const photo=await loader.loadAsync('/artwork/cd/'+id.toLowerCase()+'.jpg');
    photo.colorSpace=THREE.SRGBColorSpace;
    photo.anisotropy=4;

    // Replace the shared landscape atlas with a full-bleed print on the
    // existing hinged insert. Its local X runs right and Z runs down.
    const geometry=face.geometry;
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox!;
    const width=max.x-min.x,height=max.z-min.z;
    const ratio=(photo.image.width/photo.image.height)/(width/height);
    const u=Math.min(1,1/ratio),v=Math.min(1,ratio);
    const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
    for(let i=0;i<position.count;i++){
      uv.setXY(i,(1-u)/2+u*(position.getX(i)-min.x)/width,
        1-(1-v)*cropTop[id]-v*(position.getZ(i)-min.z)/height);
    }
    uv.needsUpdate=true;
    const print=face.material.clone();
    print.map=print.emissiveMap=photo;
    print.emissive.setScalar(.38);
    face.material=print;
    return {photo,region:discCrop(photo,id)};
  }));
}

type CdCovers=Awaited<ReturnType<typeof loadCdCovers>>;

export function finishPlayer(scene:THREE.Group,covers:CdCovers|null){
  const discPhoto={value:covers?.[0].photo};
  const discRegion={value:covers?.[0].region};
  function selectDisc(index:number){
    if(!covers)return;
    discPhoto.value=covers[index].photo;
    discRegion.value=covers[index].region;
  }
  const ramp=covers?spectrum():null;
  const seen=new Set<THREE.Material>();
  let display:THREE.Mesh|undefined;
  scene.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    const m:THREE.MeshStandardMaterial=object.material;
    object.castShadow=!m.transparent;
    object.receiveShadow=true;
    if(seen.has(m))return;
    seen.add(m);
    m.envMapIntensity=1.05;
    if(m.transparent){
      m.depthWrite=false;
      m.envMapIntensity=.68;
      m.opacity=m.name==='smoked lid' ? .37 : m.name==='door glass' ? .19 : .075;
    }
    switch(m.name){
      case 'Readout':
        display=object;
        break;
      case 'Display glass':
        m.envMapIntensity=.24;
        m.roughness=.35;
        break;
      case 'radial diffraction':
        // The photograph follows the spinning disc in local X/Z. The foil
        // highlights follow the light, including while raised out of a case.
        m.customProgramCacheKey=()=>'faiq-printed-disc';
        m.onBeforeCompile=shader=>{
          shader.uniforms.spectrum={value:ramp};
          shader.uniforms.discPhoto=discPhoto;
          shader.uniforms.discRegion=discRegion;
          const varyings='varying vec3 radial; varying vec3 labelPoint;\n';
          shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            radial=mat3(modelMatrix)*position;
            labelPoint=vec3(position.x,-position.z,normal.y);`);
          shader.fragmentShader=varyings+`
            uniform sampler2D spectrum;
            uniform sampler2D discPhoto;
            uniform vec4 discRegion;
          `+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            // Expose the polished rings at 45 and 128 mm and the silver back.
            float radius=length(labelPoint.xy);
            float aa=max(fwidth(radius),.0001)*.5;
            float printed=step(.9,labelPoint.z)*smoothstep(.045-aa,.045+aa,radius)
              *(1.-smoothstep(.1277-aa,.1277+aa,radius));
            vec2 uvPrint=discRegion.xy+discRegion.zw*(.5+labelPoint.xy/.2554);
            vec3 ink=texture2D(discPhoto,uvPrint).rgb;
            diffuseColor.rgb=mix(diffuseColor.rgb,ink,printed);`)
            .replace('#include <roughnessmap_fragment>',`
              #include <roughnessmap_fragment>
              roughnessFactor=mix(roughnessFactor,.44,printed);`)
            .replace('#include <metalnessmap_fragment>',`
              #include <metalnessmap_fragment>
              metalnessFactor=mix(metalnessFactor,.08,printed);`)
            .replace('#include <opaque_fragment>',`
              vec3 eye=vec3(vec4(vViewPosition,0.)*viewMatrix);
              float phase=atan(-radial.z,radial.x)+.57*atan(eye.x,eye.z)+radius*1.27;
              vec3 foil=texture2D(spectrum,vec2(fract(phase/3.141593+.292),.5)).rgb;
              float grooves=.98+.02*cos(radius*3500.);
              vec3 silver=pow(foil,vec3(1.12))*(outgoingLight*.54+.37)*grooves;
              outgoingLight=mix(silver,outgoingLight+ink*.38,printed);
              #include <opaque_fragment>`);
        };
        break;
      case 'Brushed':
      case 'Polished':
      case 'Enamel':
      case 'Matte':
      case 'Print':
        // Vertex colours carry the individual inks and metals within each batch.
        m.customProgramCacheKey=()=>m.name;
        m.onBeforeCompile=shader=>{
          const metal=m.name==='Brushed'||m.name==='Polished';
          const lift=metal ? .125 : m.name==='Print' ? .29 : .038;
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight+=diffuseColor.rgb*${lift};
            ${m.name==='Brushed'?`
              vec3 p=vec3(vec4(vViewPosition,0.)*viewMatrix)-cameraPosition;
              float hairline=fract(sin(dot(floor(p*vec3(35.,2900.,2900.)),vec3(2.,14.,51.)))*419.);
              vec3 r=vec3(vec4(reflect(-normalize(vViewPosition),normal),0.)*viewMatrix);
              float windowBand=1.-smoothstep(.06,.53,abs(r.x+.2*r.y+.18));
              float rim=1.-smoothstep(.03,.22,abs(r.x-.37));
              outgoingLight*=.71+.088*hairline+.42*windowBand;
              outgoingLight+=vec3(.24,.168,.093)*rim*diffuseColor.rgb;`:''}
            #include <opaque_fragment>`);
        };
        break;
      default:
        if(m.userData.emit){
          const rgb=object.geometry.getAttribute('color');
          m.emissive.setRGB(rgb.getX(0),rgb.getY(0),rgb.getZ(0)).multiplyScalar(m.userData.emit);
        }
    }
  });
  if(!display)throw new Error('Missing player display');
  const face=display;
  return {display,selectDisc,dispose(){
    for(const material of seen)material.dispose();
    (face.material as THREE.Material).dispose();
    scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
    ramp?.dispose();
    covers?.forEach(({photo})=>photo.dispose());
  }};
}
