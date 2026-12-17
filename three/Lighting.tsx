import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export const moods = [
  { bg:'#302d27', ambient:.46, key:43, lamp:0, fill:.72, reflection:.31, color:'#ffdbad' },
  { bg:'#241b15', ambient:.15, key:16, lamp:1.9, fill:.26, reflection:.16, color:'#ff9e54' },
  { bg:'#100e0c', ambient:.124, key:129, lamp:.70, fill:.205, reflection:.21, color:'#ffb13c' },
  { bg:'#080807', ambient:.112, key:87, lamp:1.33, fill:.21, reflection:.15, color:'#ffbf79' },
];

// A cookie in the window light's projection. Soft edges represent the reveal,
// two mullions and the sill. It travels over the actual objects as they move.
function windowTransmission() {
  const size = 512, pixels = new Uint8Array(size * size * 4);
  const edge = THREE.MathUtils.smoothstep;
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u = x/size, v = y/size;
    const reveal = edge(u,.294,.411) * (1-edge(u,.526,.788)) * edge(v,.392,.48);
    const pane = edge(Math.abs(u-.338),.003,.016) * edge(Math.abs(u-.657),.003,.032);
    const taper = 1 - .96*edge(v,.477,.612);
    const haze = .91 + .045*Math.sin(58*u+7*Math.sin(v*15)) + .044*Math.sin(103*v+u*31);
    const light = .008 + .992 * reveal * taper * (.22+.78*pane) * haze;
    const i = (y*size+x)*4;
    pixels[i] = pixels[i+1] = pixels[i+2] = Math.round(255*light);
    pixels[i+3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function makeLights() {
  const initial = moods[2];
  const ambient = new THREE.HemisphereLight('#ffe8d0', '#f19750', initial.ambient);
  const fill = new THREE.DirectionalLight('#b0ccf7', initial.fill);
  fill.position.set(-1.25,1.36,.28);
  // Soft reflected light from the lit patch of walnut, below the lamp.
  const bounce = new THREE.PointLight('#ff9e47',.041,.74);
  bounce.position.set(.318,.959,.174);
  const key = new THREE.SpotLight(initial.color, initial.key, 0, .265, .2, 0);
  key.position.set(2.32,2.04,-2.71);
  key.target.position.set(.389,.76,-.038);
  key.map = windowTransmission();
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.camera.near = 1.4;
  key.shadow.camera.far = 6;
  key.shadow.normalBias = .001;
  key.shadow.bias = -.00008;
  key.shadow.radius = 2.5;
  return { ambient, fill, bounce, key, color:new THREE.Color() };
}

export default function Lighting({mood}: {mood:number}) {
  const { scene, invalidate } = useThree();
  const { ambient, key, fill, bounce, color } = useMemo(makeLights, []);
  useEffect(() => () => { key.map?.dispose(); key.dispose(); }, [key]);
  useFrame((_,dt) => {
    const p = moods[mood], a = 1-Math.exp(-dt*4);
    if (Math.abs(key.intensity-p.key)>.001 || Math.abs(scene.environmentIntensity-p.reflection)>.0001) invalidate();
    scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity,p.reflection,a);
    if (!scene.background) scene.background = new THREE.Color(p.bg);
    (scene.background as THREE.Color).lerp(color.set(p.bg),a);
    ambient.intensity = THREE.MathUtils.lerp(ambient.intensity,p.ambient,a);
    key.intensity = THREE.MathUtils.lerp(key.intensity,p.key,a);
    key.color.lerp(color.set(p.color),a);
    bounce.intensity = THREE.MathUtils.lerp(bounce.intensity,.00033*p.key,a);
    fill.intensity = THREE.MathUtils.lerp(fill.intensity,p.fill,a);
  });
  return <><primitive object={ambient}/><primitive object={key.target}/><primitive object={key}/><primitive object={fill}/><primitive object={bounce}/></>;
}
