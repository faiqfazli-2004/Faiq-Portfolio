import * as THREE from 'three';
import { seasons, type Season } from '../lib/windowScenes';

// Only the existing glazing receives this material. Nothing is added to
// the light rig, shadow map or reflection environment.
export const glazing = 'Architecture | blue-grey evening glazing';
const fragmentShader = `
  uniform sampler2D landscape;
  uniform vec4 weights;
  uniform float seconds;
  uniform float loaded;
  varying vec3 point;
  float seed(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  // Randomised particle placement, with a continuous downward drift per column.
  vec3 flurry(vec2 p,float scale,float speed,float size,float wind) {
    vec2 g=p*scale;
    g.x+=sin(seconds*.84+g.y*.21)*wind;
    float velocity=.7+.6*seed(vec2(floor(g.x),2.47));
    g.y+=seconds*speed*scale*velocity;
    vec2 i=floor(g);
    float n=seed(i);
    vec2 d=fract(g)-.5+.7*(vec2(n,seed(i+73.))-.5);
    return vec3(d/size/(.5+n),n);
  }
  float snow(vec3 flake) {
    return (1.-smoothstep(.24,1.,length(flake.xy)))*smoothstep(.32,.52,flake.z);
  }
  // The four wide photos share one texture. Inset the sample footprint
  // so mip filtering at the sill cannot pick up the next season.
  vec3 sampleView(vec2 uv,float row) {
    vec2 tex=clamp(uv,.014,.986);
    tex.y=(3.-row+tex.y)*.25;
    return texture2D(landscape,tex).rgb;
  }
  void main() {
    vec2 p=point.xy;
    vec3 dir=normalize(point-cameraPosition);
    vec2 uv=vec2(.5+p.x/2.89,(p.y-.822)/1.148);
    // A little angular parallax on the distant ridgeline. Water stays on the glass.
    uv.x+=.043*(dir.x-p.x*.61);
    uv.y+=.12*sin(3.14159*uv.y);
    vec3 col=vec3(0.);
    if(weights.x>.001){
      vec3 bead=flurry(p,21.,.014,.095,.035);
      float r=length(bead.xy*vec2(1.,.79));
      float drop=(1.-smoothstep(.7,1.,r))*smoothstep(.42,.72,bead.z);
      vec3 streak=flurry(vec2(p.x-.115*p.y,p.y*.112),36.,.41,.062,.0);
      float rain=(1.-smoothstep(.13,1.,length(streak.xy)))*step(.43,streak.z);
      vec3 view=sampleView(uv+vec2(.007,.022)*bead.xy*drop,0.);
      view*=1.-.55*drop;
      float glint=drop*(1.-smoothstep(.04,.54,length(bead.xy+vec2(.2,.35))));
      col+=weights.x*(view*1.16 + vec3(.6,.8,1.)*(.26*glint+.055*rain+.012*drop));
    }
    if(weights.y>.001){
      vec3 dust=flurry(p,6.,-.029,.026,.29);
      float motes=snow(dust)*(.5+.5*sin(2.*seconds+dust.z*60.));
      col+=weights.y*(sampleView(uv,1.)*.81+vec3(.41,.26,.09)*motes);
    }
    if(weights.z>.001){
      vec3 leaf=flurry(p,3.1,.13,.048,.55);
      float a=seconds*2.2+leaf.z*80.;
      vec2 d=mat2(cos(a),sin(a),-sin(a),cos(a))*leaf.xy;
      d.x*=1.4+1.8*abs(cos(a*.83));
      float m=(1.-smoothstep(.55,1.,length(d)))*step(.3,leaf.z);
      col+=weights.z*mix(sampleView(uv,2.)*.85,vec3(.67,.16,.013),.81*m);
    }
    if(weights.w>.001){
      float flakes=.45*snow(flurry(p,12.,.095,.049,.25))+.78*snow(flurry(p,5.7,.17,.035,.33));
      col+=weights.w*(sampleView(uv,3.)*.86+vec3(.88,.94,1.)*flakes);
    }
    float edge=smoothstep(.0,.083,uv.y)*smoothstep(.4,.48,.5-abs(uv.x-.5)*.18);
    col*=.72+.28*edge;
    col+=vec3(.002,.003,.005);
    gl_FragColor=vec4(mix(vec3(.018,.025,.04),col,loaded),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function mountWindow(scene:THREE.Object3D) {
  let glass:THREE.Mesh|undefined;
  scene.traverse(o=>{if(o instanceof THREE.Mesh && o.material.name===glazing)glass=o;});
  if(!glass) throw Error('Missing window glazing');
  const weights=new THREE.Vector4(1,0,0,0);
  const from=weights.clone(), to=weights.clone();
  const uniforms={
    landscape:{value:null as THREE.Texture|null}, weights:{value:weights},
    seconds:{value:0}, loaded:{value:0},
  };
  glass.material=new THREE.ShaderMaterial({
    name:glazing, uniforms, side:THREE.DoubleSide,
    vertexShader:`varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader,
  });
  let target:Season='Rain', progress=1, start=0;
  return {
    glass,
    load(invalidate:()=>void){
      // Keep this optional texture off the critical path for desk entry.
      let alive=true;
      const texture=new THREE.TextureLoader().load('/artwork/lakeside.webp',map=>{
        if(!alive)return;
        map.colorSpace=THREE.SRGBColorSpace;
        uniforms.landscape.value=map;
        uniforms.loaded.value=1;
        invalidate();
      });
      return ()=>{alive=false;uniforms.landscape.value=null;uniforms.loaded.value=0;texture.dispose();};
    },
    update(season:Season,now:number,reduced:boolean,animate:boolean) {
      if(target!==season) {
        target=season;
        from.copy(weights);
        to.set(0,0,0,0).setComponent(seasons.indexOf(season),1);
        start=now;
        progress=0;
      }
      if(animate&&!reduced)uniforms.seconds.value=now/1000;
      if(progress<1){
        progress=reduced||!animate ? 1 : Math.min(1,(now-start)/1200);
        weights.lerpVectors(from,to,THREE.MathUtils.smoothstep(progress,0,1));
      }
      return progress<1;
    },
  };
}
