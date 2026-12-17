import * as THREE from 'three';
import type { Finish } from '../lib/player';

const plinthColours={A:'#383739',B:'#e1e2df',C:'#a48b74'};

// Surface-space variation, independent of resolution and pointer motion.
const grain = `
  float fleck(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float grain(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
               mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y);
  }
`;

function surface(material: THREE.MeshStandardMaterial, name:string, finish:string) {
  material.customProgramCacheKey = () => name;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = grain + shader.fragmentShader.replace(
      '#include <opaque_fragment>', finish+'\n#include <opaque_fragment>');
  };
}

function oilWalnut(material:THREE.MeshStandardMaterial) {
  surface(material, 'oiled-walnut', `
    vec2 p=vMapUv;
    // Fine open pores follow the changing direction of the cut.
    p.y+=.016*grain(p*vec2(4.,8.))+.004*grain(p*vec2(15.,32.));
    p.y+=.0014*grain(p*vec2(55.,140.));
    float fibres=grain(p*vec2(70.,790.))-.5;
    float pores=grain(p*vec2(330.,1020.))-.5;
    float figure=grain(p*vec2(9.,88.))-.5;
    float cut=grain(p*vec2(22.,240.))-.5;
    float oil=1.+.27*figure+.32*cut+.56*fibres+.47*pores;
    vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
    vec2 delta=(world.xz-vec2(.335,-.108))*vec2(2.67,2.96);
    float spot=exp(-dot(delta,delta));
    float gain=mix(.36,1.17,spot);
    outgoingLight+=vec3(.007,.005,.003)*grain(p*vec2(4.,18.));
    float contact=texture2D(aoMap,vAoMapUv).r;
    outgoingLight*=gain*clamp(oil,.35,1.7)*mix(.14,1.,smoothstep(.03,.56,contact));
    // Reflected daylight reveals the grain even in the shadow of the deck.
    vec3 bounce=mix(vec3(.012,.009,.007),vec3(.021,.010,.0048),smoothstep(-.18,.32,world.z));
    outgoingLight+=bounce*(.11+.89*oil)*(.23+.77*contact)*(.68+.32*diffuseColor.r);
    outgoingLight*=mix(vec3(1.),vec3(1.55,1.51,.27),smoothstep(.14,1.8,outgoingLight.r));
  `);
  // The visibility bake estimates the distance to nearby surfaces. Keep
  // shadows tight at contact and soften them across exposed walnut.
  const finish = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    finish.call(material,shader,renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', `
      #include <shadowmap_pars_fragment>
      #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
        float walnutShadow(sampler2DShadow map, vec2 size, float intensity,
                           float bias, float radius, vec4 coord) {
          vec3 p = coord.xyz/coord.w;
          // Bias taps onto the receiver plane, especially at grazing angles.
          vec3 plane = cross(dFdx(p),dFdy(p));
          vec2 slope = abs(plane.z)>1e-12 ? -plane.xy/plane.z : vec2(0.);
          float openness = texture2D(aoMap,vAoMapUv).r;
          float spread = radius*mix(.58,3.7,smoothstep(.05,.65,openness));
          if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.)))) return 1.;
          p.z+=bias;
          float phi = interleavedGradientNoise(gl_FragCoord.xy)*PI2;
          float shadow=0.;
          vec2 offset;
          #pragma unroll_loop_start
          for ( int i = 0; i < 24; i ++ ) {
            offset=vogelDiskSample(UNROLLED_LOOP_INDEX,24,phi)*spread/size;
            shadow+=texture(map,vec3(p.xy+offset,p.z+dot(slope,offset)));
          }
          #pragma unroll_loop_end
          return mix(1.,shadow/24.,intensity);
        }
        #define getShadow walnutShadow
      #endif
    `);
  };
}

// Retain the approved SVG ink, including the original mountain silhouette.
// Dark stock, paper tooth and edge wear are applied only to the 3D print.
export function printSleeve(m:THREE.MeshStandardMaterial, section:string) {
  const work=section==='WORK';
  surface(m, work?'front-jacket':'jacket', `
    vec2 p=vMapUv;
    vec2 edgeDistance=min(p,1.-p);
    float edge=min(edgeDistance.x,edgeDistance.y);
    float tooth=grain(p*310.)-.5;
    float cloud=grain(p*4.)*.5+grain(p*17.)*.25+grain(p*51.)*.16+grain(p*120.)*.09;
    float wear=smoothstep(.72,.88,cloud+.16*tooth);
    vec3 fibre=vec3(.37,.245,.132);
    ${work ? `
      float ochre=smoothstep(.03,.13,diffuseColor.r-diffuseColor.g);
      float vein=cloud+.25*grain(p*vec2(9.,40.)+.9*cloud);
      vec3 mineral=mix(vec3(.24,.41,.43),vec3(1.6,1.24,.89),smoothstep(.4,.85,vein));
      outgoingLight*=mix(vec3(1.),mineral,ochre);
    ` : ''}
    outgoingLight*=.54+cloud+.31*tooth;
    outgoingLight+=vec3(.066,.038,.014)*smoothstep(.81,1.,1.-p.y)*diffuseColor.rgb;
    outgoingLight+=vec3(.058,.038,.017)*smoothstep(.48,1.,p.x)*smoothstep(.54,1.,1.-p.y)*(.18+.9*cloud);
    outgoingLight+=fibre*(wear*.026 + (.22+1.18*cloud)*(1.-smoothstep(.0,.005,edge))*.99);
    outgoingLight*=.67+.33*smoothstep(.0,.78,1.-p.y);
  `);
}

// Glints run across the grooves, not along the record's UV seam. Deriving
// their direction in view space keeps them still while the lacquer rotates.
function cutVinyl(material: THREE.MeshPhysicalMaterial) {
  material.color.set('#171819');
  material.normalScale.setScalar(.26);
  material.anisotropy = .32;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 radius = vNormalMapUv * 2.0 - 1.0;
      float r = length(radius);
      vec3 radial = normalize(tbn[0] * radius.x + tbn[1] * radius.y);
      float grooves = .5+.5*sin(331.0*r+sin(r*121.0)*1.7+sin(r*58.0)*1.9);
      float tracks = smoothstep(.0,.05,abs(fract((r-.38)*7.2)-.5));
      float pressed = smoothstep(.34,.41,r) * (1.0-smoothstep(.95,.99,r));
      float ridge = pow(max(0.,dot(radial,normalize(vec3(-.85,.38,-.36)))),235.0);
      float rim = pow(max(0.,dot(radial,normalize(vec3(-.24,-.70,.67)))),142.0);
      vec3 glint = ridge*vec3(1.0,.55,.24) + rim*vec3(.25,.29,.37);
      float modulation = (.54+.46*grooves)*(.16+.84*tracks);
      outgoingLight *= mix(1.0,.23+.32*modulation,pressed);
      outgoingLight = min(outgoingLight,vec3(6.));
      outgoingLight+=vec3(.0031,.0029,.0026)*pressed*modulation;
      outgoingLight += glint * modulation * pressed * (.004+.55*pow(r,2.7));
      #include <opaque_fragment>`);
  };
}

// The saucer shares a primitive with the handle in the export.
function glazeSaucer(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial) {
  const vertices = mesh.geometry.getAttribute('position');
  const colors = new Float32Array(vertices.count*3).fill(1);
  const pos = new THREE.Vector3(), glaze = new THREE.Color('#2e2923');
  for (let i=0; i<vertices.count; ++i) {
    pos.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
    if (pos.y < .779) glaze.toArray(colors,3*i);
  }
  mesh.geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  material.vertexColors = true;
}

export function finishDesk(scene: THREE.Object3D, occlusion: THREE.Texture) {
  occlusion.flipY = false;
  const platter=scene.getObjectByName('Turntable_Platter');
  const copies = new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>();
  let plinth:THREE.MeshStandardMaterial|undefined;
  let lettering:THREE.MeshStandardMaterial|undefined;
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const original = object.material;
    if (!(original instanceof THREE.MeshStandardMaterial)) return;
    if (original.name === 'Stoneware | warm ivory' && object.name !== 'Coffee_Cup') {
      const glaze = original.clone();
      glazeSaucer(object,glaze);
      glaze.roughness=.42; glaze.metalness=.65; object.material = glaze;
      surface(glaze,'espresso-saucer','outgoingLight *= mix(.042,1.,smoothstep(.004,.32,diffuseColor.r));');
      return;
    }
    // The arm has a separate scale which stays light on every finish.
    if (original.name==='Turntable_Warm_Silver_Markings' && object.parent?.name==='TURNTABLE_Root__Details') {
      lettering=original.clone();
      object.material=lettering;
      return;
    }
    // The arm shares this alloy, but only the rotating lip has circular machining.
    if (original.name === 'Turntable_Brushed_Aluminium' && platter?.getObjectById(object.id)) {
      const m = original.clone();
      m.color.set('#797c7c'); m.roughness=.2; m.metalness=.96;
      surface(m,'platter-chamfer',`
        vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
        vec2 radial=normalize(world.xz-vec2(-.045,.045));
        float strip=pow(max(0.,dot(radial,normalize(vec2(-.13,1.)))),17.);
        float bevel=exp(-abs(world.y-.856)*1060.);
        vec3 silver=vec3(.91,.92,1.)*(strip+.07);
        outgoingLight=outgoingLight*.33+silver*bevel*.86;
      `);
      object.material=m;
      return;
    }
    const copy = copies.get(original);
    if (copy) { object.material = copy; return; }
    const m = original.clone();
    copies.set(original,m);
    object.material = m;

    switch (m.name) {
      case 'Walnut | hand-oiled boards':
        m.aoMap = occlusion;
        m.dithering = true;
        m.color.set('#b2ab8b');
        m.normalScale.setScalar(1.35);
        m.roughness = .96;
        if (m.map) m.map.anisotropy = 4;
        oilWalnut(m);
        break;
      case 'Walnut | cross-cut end grain': m.color.set('#b69882'); break;
      case 'Turntable_Satin_Graphite':
        plinth=m;
        m.color.set(plinthColours.A); m.metalness = .74; m.roughness = .68;
        surface(m,'anodised', `
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          float grainDirection=grain(vRoughnessMapUv*vec2(160.,550.));
          float halo=smoothstep(.045,.26,world.x)*smoothstep(.822,.843,world.y);
          outgoingLight*=.46+.22*grainDirection;
          outgoingLight+=vec3(.027,.018,.009)*halo*(.82+.25*grainDirection);
        `);
        break;
      case 'Platter | charcoal felt':
        if (m instanceof THREE.MeshPhysicalMaterial) m.sheen = .025;
        m.color.set('#131416'); m.roughness = .82; m.normalScale.setScalar(.23);
        // Use the platter's local radius for the recessed rubber ribs. The
        // authored felt UVs are split into separate islands on the rim.
        surface(m,'slipmat',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          vec2 p=world.xz-vec2(-.045,.045);
          float r=length(p)/.151;
          float band=abs(fract((r-.28)*10.0)-.5);
          float ridges=smoothstep(.0,.08,band);
          float outside=smoothstep(.27,.29,r);
          float fibres=grain(p*870.);
          vec3 velvet=vec3(.008,.008,.009)*(.7+.4*fibres);
          outgoingLight=velvet+outgoingLight*.13*mix(.44,1.,ridges);
          outgoingLight*=mix(vec3(3.4,2.74,2.1),vec3(1.),outside);
          outgoingLight+=vec3(.24,.15,.056)*(1.-smoothstep(.002,.009,abs(r-.28)));
        `);
        break;
      case 'Turntable_Brushed_Aluminium':
      case 'Aluminium | machined':
        m.color.set('#b1a698'); m.roughness = .20; m.metalness = .94; break;
      case 'Vinyl_Label_Warm_Paper':
        m.color.set('#d4bc96');
        surface(m,'label',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          vec2 p=world.xz-vec2(-.045,.045);
          float radius=length(p);
          float onDeck=1.-smoothstep(.864,.89,world.y);
          outgoingLight*= (.78+.17*grain(p*890.))*mix(.86,.65+.28*smoothstep(-.034,.035,p.x),onDeck);
          outgoingLight*=1.-onDeck*.28*(1.-smoothstep(.0001,.0006,abs(radius-.041)));
          outgoingLight*=1.-onDeck*.65*(1.-smoothstep(.0,.009,radius));
          outgoingLight*=1.-onDeck*.46*exp(-length((p-vec2(-.004,.006))*vec2(153.,100.)));
        `);
        break;
      case 'Vinyl_Record_Surface':
        if (m instanceof THREE.MeshPhysicalMaterial) cutVinyl(m);
        break;
      case 'Stoneware | warm ivory':
        m.color.set('#ab947c'); m.roughness=.32;
        surface(m,'stoneware',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          float bounce=.5+.5*dot(normal,normalize(vec3(.86,.13,.18)));
          outgoingLight*=vec3(1.0,.95,.87)*(.38+.55*bounce)*(.93+.12*grain(world.xy*825.))*smoothstep(.756,.80,world.y);
          outgoingLight+=vec3(.055,.029,.009)*pow(bounce,5.);
        `);
        break;
      case 'Espresso | golden crema':
        m.color.set('#c97d30'); m.roughness=.44;
        surface(m,'coffee',`outgoingLight*=vec3(.67,.68,.25)*(.75+.21*grain(vMapUv*129.));`);
        break;
      case 'Lamp_Satin_Graphite': m.color.set('#28292a'); m.roughness=.29; m.metalness=.84;
        surface(m,'black-enamel',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          float patina=grain(world.xz*810.)+.25*grain(world.xy*178.);
          outgoingLight*=mix(.13+.105*patina,.83+.24*patina,smoothstep(.79,.98,world.y));
          vec3 n=vec3(vec4(normal,0.)*viewMatrix);
          float windowEdge=pow(max(0.,dot(n,normalize(vec3(.94,.09,-.3)))),12.);
          float grazing=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=vec3(1.03,.69,.36)*windowEdge*grazing;
        `);
        break;
      case 'Notebook | olive-black grained leather':
        m.color.set('#211f1b'); m.roughness=.74; m.normalScale.setScalar(.045); m.metalness=.12;
        surface(m,'leather',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          outgoingLight*= (.063+.035*grain(world.xz*720.))*vec3(.63,.82,1.);
        `);
        break;
      case 'Speakers | smoked timber': m.color.set('#585552'); m.roughness=.29; break;
      case 'Architecture | honed limestone':
        m.color.set('#2a2828');
        surface(m,'sill',`
          vec3 world=cameraPosition-vec3(vec4(vViewPosition,0.)*viewMatrix);
          float depth=clamp((world.z+.555)/.23,0.,1.);
          float dither=.65+.19*grain(world.xz*437.)+.11*grain(world.xz*41.);
          outgoingLight*=dither*(.05+.28*smoothstep(.1,.8,depth));
        `);
        break;
      case 'Architecture | umber limewash': m.color.set('#302722'); break;
      case 'Floor | smoked oak parquet': m.color.set('#645243'); break;
    }
    if (m.name.startsWith('Plant |')) m.color.multiplyScalar(.4);
  });
  // Only the body and top deck share this scene's anodised material.
  const silverInk=lettering?.color.clone();
  const darkInk=new THREE.Color('#1d1916');
  return (finish:Finish)=>{
    plinth?.color.set(plinthColours[finish]);
    if(silverInk)lettering?.color.copy(finish==='B'?darkInk:silverInk);
  };
}
