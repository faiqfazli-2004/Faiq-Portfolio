import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Process scene light before the display transform. Text and controls stay
// outside this pass, and the record plane stays sharp during hover and play.
const fragmentShader = `
  uniform sampler2D image;
  uniform sampler2D depthMap;
  uniform vec2 pixel;
  uniform float focus;
  uniform vec3 bulb;
  uniform vec2 clipping;
  varying vec2 coord;

  float depthAt(vec2 p) {
    float z=texture2D(depthMap,p).r;
    return clipping.x*clipping.y / mix(clipping.y,clipping.x,z);
  }
  // Measuring both sides cancels the slope of the tabletop. Ignore large
  // depth discontinuities to avoid a dark outline around distant objects.
  float contact(vec2 offset, float depth) {
    float a=depth-depthAt(coord+offset);
    float b=depth-depthAt(coord-offset);
    float range=1.-smoothstep(.028,.085,max(abs(a),abs(b)));
    return smoothstep(.001,.013,a+b)*range;
  }
  void main() {
    float depth=depthAt(coord);
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float blur=clamp((abs(focus-depth)-.067)*.0062*focus/depth,0.,.004);
    vec2 stepUV=vec2(pixel.x/pixel.y,1.);
    vec3 color=texture2D(image,coord).rgb;
    if (blur>pixel.y*.3) {
      float phase=noise*6.2831853;
      vec2 v=vec2(cos(phase),sin(phase));
      mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
      vec3 soft=color;
      for (int i=0; i<12; ++i) {
        v=turn*v;
        vec2 offset=stepUV*v*blur*sqrt((float(i)+.5)/12.);
        soft+=min(textureLod(image,coord+offset,0.).rgb,vec3(10.));
      }
      color=mix(color,soft/13.,smoothstep(.3,1.,blur/pixel.y));
    }
    vec2 radius=stepUV*.006;
    float occlusion=contact(vec2(radius.x,0.),depth)+contact(vec2(0.,radius.y),depth)
                   +contact(radius,depth)+contact(radius*vec2(-1.,1.),depth);
    color*=1.-.108*occlusion;

    // Diffusion follows the opal glass and fades with the dimmer.
    vec2 d = (coord-bulb.xy)/stepUV;
    d.y = (d.y+.051)*1.21;
    float falloff = dot(d,d);
    float glow = .135*exp(-falloff*320.)+.013*exp(-falloff*70.);
    glow*=1.-.98*smoothstep(.008,.041,d.y);
    color+=vec3(1.,.47,.088)*glow*bulb.z;
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 film=gl_FragColor.rgb;
    // Keep the toe open and preserve the warm chroma in direct light.
    film+=vec3(.018,.015,.011)*(1.-smoothstep(.0,.32,film));
    float sun=smoothstep(.42,.95,film.r)*smoothstep(.09,.24,film.r-film.b);
    film+=sun*vec3(.036,.002,-.068);
    gl_FragColor.rgb=film+(noise-.5)*(.013+.011*film);
  }
`;

export function createDeskLens(gl: THREE.WebGLRenderer) {
  if (!gl.extensions.has('EXT_color_buffer_float')) return null;
  const size = new THREE.Vector2();
  const target = new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType, samples:Math.min(gl.capabilities.maxSamples,2),
    depthTexture:new THREE.DepthTexture(1,1),
  });
  const uniforms = {
    bulb:{value:new THREE.Vector3()}, image:{value:target.texture}, depthMap:{value:target.depthTexture},
    pixel:{value:new THREE.Vector2()}, focus:{value:0}, clipping:{value:new THREE.Vector2()},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 coord;
      void main() { coord=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader,
  });
  const quad = new FullScreenQuad(material);
  const point = new THREE.Vector3();
  return {
    prepare() {
      gl.getDrawingBufferSize(size);
      // Limit multisample storage on very large buffers.
      target.samples=size.x*size.y>3500000 ? 0 : Math.min(gl.capabilities.maxSamples,2);
      target.setSize(size.x,size.y);
      uniforms.pixel.value.set(1/size.x,1/size.y);
      gl.setRenderTarget(target);
    },
    finish(camera: THREE.PerspectiveCamera, plate: THREE.Vector3, lamp: THREE.Object3D, power: number) {
      uniforms.clipping.value.set(camera.near,camera.far);
      uniforms.focus.value=-point.copy(plate).applyMatrix4(camera.matrixWorldInverse).z;
      lamp.getWorldPosition(point).project(camera);
      uniforms.bulb.value.set(.5+.5*point.x,.5+.5*point.y,Math.min(1.3,power));
      gl.setRenderTarget(null);
      quad.render(gl);
    },
    dispose() { target.dispose(); material.dispose(); quad.dispose(); },
  };
}
