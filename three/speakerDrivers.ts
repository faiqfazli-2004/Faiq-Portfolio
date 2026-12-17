import * as THREE from 'three';
import type { SpeakerSide } from '../lib/speakers';

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// In the GLB the woofer and tweeter share a single mesh. Only the lower
// cone should move. Its suspension tapers to zero at the bolted rim.
function displacement(mesh: Surface, cloth: boolean) {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const target = position.clone();
  for (let i = 0; i < position.count; ++i) {
    const radius = Math.hypot(position.getX(i), position.getY(i) - .074);
    const flex = cloth
      ? .00205 * (1 - THREE.MathUtils.smoothstep(radius, .006, .044))
      : .00265 * (1 - THREE.MathUtils.smoothstep(radius, .026, .039));
    target.setZ(i, position.getZ(i) + flex);
  }
  geometry.morphAttributes.position = [target];
  if (cloth) {
    geometry.setAttribute('position', target);
    geometry.computeVertexNormals();
    geometry.morphAttributes.normal = [geometry.getAttribute('normal').clone()];
    geometry.setAttribute('position', position);
    geometry.computeVertexNormals();
  }
  mesh.updateMorphTargets();
}

export function mountSpeaker(root: THREE.Object3D, side: SpeakerSide) {
  const meshes = root.getObjectsByProperty('isMesh', true) as Surface[];
  const part = (name: string) => meshes.find(o => o.material.name === name);
  const cone = part('Speakers | doped paper cone');
  const grille = part('Speakers | charcoal linen');
  if (!cone || !grille) throw new Error('Missing speaker drivers');
  let light = root.getObjectByName('Speaker indicator') as THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  if (!light) {
    // Do not modify the shared useGLTF cache or the other channel's geometry.
    cone.geometry = cone.geometry.clone();
    displacement(cone, false);
    const linen = new THREE.PlaneGeometry(.1094, .164, 24, 36);
    linen.translate(0, .089, .061);
    const uv = linen.attributes.uv;
    for (let i=0; i<uv.count; ++i) uv.setY(i, 1 - 1.5 * uv.getY(i));
    grille.geometry = linen;
    displacement(grille, true);
    light = new THREE.Mesh(new THREE.CircleGeometry(.00165, 18),
      new THREE.MeshBasicMaterial({ color: '#ffd291', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    light.name = 'Speaker indicator';
    light.position.set(.043, .019, .06165);
    light.raycast = () => {};
    root.add(light);
  }
  light.castShadow = false;
  return {
    root, side,
    update(bass: number, active: boolean, hover: boolean, reduced: boolean, dt: number) {
      cone.morphTargetInfluences![0] = grille.morphTargetInfluences![0] = reduced ? 0 : bass;
      const brightness = hover ? 1 : active ? .65 : 0;
      const opacity = light.material.opacity;
      const settled = reduced || Math.abs(opacity - brightness) < .005;
      light.material.opacity = settled ? brightness : THREE.MathUtils.damp(opacity, brightness, 20, dt);
      light.visible = light.material.opacity > 0;
      return !settled;
    },
  };
}
