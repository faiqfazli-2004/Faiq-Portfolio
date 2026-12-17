import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PencilPhase, SketchSurface } from '../lib/sketch';

// Dimensions are in the unscaled pen cup's coordinates. The origin is the
// graphite tip, so the whole pencil can be aimed at the cursor or lifted out.
export function mountPencil(holder: THREE.Object3D) {
  let pencil = holder.getObjectByName('Sketch_Pencil') as THREE.Mesh | undefined;
  if (!pencil) {
    const parts: THREE.BufferGeometry[] = [];
    function band(start: number, end: number, r1: number, r2: number, hex: string, sides = 24) {
      const part = new THREE.CylinderGeometry(r2, r1, end-start, sides);
      part.translate(0, (start+end)/2, 0);
      const color = new THREE.Color(hex);
      const colors = new Float32Array(part.attributes.position.count*3);
      for (let i=0; i<colors.length; i+=3) color.toArray(colors, i);
      part.setAttribute('color', new THREE.BufferAttribute(colors,3));
      parts.push(part);
    }
    band(0,.003, .00014,.001, '#252326');
    band(.003,.018, .001,.0047, '#deb077', 6);
    band(.018,.148, .0047,.0047, '#ef9d28', 6);
    band(.148,.150, .0047,.0047, '#302519', 6);
    band(.150,.162, .00475,.00475, '#bd9055');
    for (const y of [.151, .153, .159, .161]) band(y,y+.0007,.00498,.00498,'#ffdb8c');
    band(.162,.171,.00435,.00435,'#c65e47');
    band(.171,.172,.00435,.00375,'#e37f64');
    pencil = new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({
      vertexColors:true, roughness:.43, metalness:.08, flatShading:true,
    }));
    parts.forEach(geometry=>geometry.dispose());
    pencil.name = 'Sketch_Pencil';
    holder.add(pencil);
  }
  const rest = new THREE.Vector3(.727,.7675,.049);
  const angle = new THREE.Quaternion().setFromEuler(new THREE.Euler(.03,0,.117));
  const lift = new THREE.Vector3(0,.109,0).applyQuaternion(angle);
  const start = rest.clone().add(lift);
  const worldStart = new THREE.Vector3();
  const destination = new THREE.Vector3(), direction = new THREE.Quaternion();
  const writing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-.62);
  pencil.position.copy(rest);
  pencil.quaternion.copy(angle);

  let progress = 0, peek = 0;
  const mesh = pencil;
  return {
    mesh,
    update(phase: PencilPhase, surface: SketchSurface, camera: THREE.Camera, dt: number, reduced: boolean, hover: boolean) {
      const target = phase==='lifting'||phase==='drawing' ? 1 : 0;
      const step = reduced ? 1 : dt / .92;
      progress = THREE.MathUtils.clamp(progress + (target ? step : -step), 0, 1);
      const peekTarget = hover && !reduced && phase==='closed' ? .012 : 0;
      peek = reduced || Math.abs(peek-peekTarget)<.0001 ? peekTarget : THREE.MathUtils.damp(peek,peekTarget,14,dt);
      mesh.visible = progress < 1;
      if (mesh.visible) {
        // First clear the lip without disturbing neighbouring pens, then roll
        // the shaft into writing position along a raised arc. Reverse to return.
        const rise = THREE.MathUtils.smoothstep(progress,0,.43);
        const reach = THREE.MathUtils.smoothstep(progress,.43,1);
        mesh.position.copy(rest).addScaledVector(lift, rise + (1-rise)*peek/.109);
        mesh.quaternion.copy(angle);
        if (reach > 0) {
          camera.updateMatrixWorld();
          destination.set(2*surface.x-1,1-2*surface.y,.5).unproject(camera).sub(camera.position)
            .setLength(camera.position.distanceTo(holder.localToWorld(worldStart.copy(start)))*.72)
            .add(camera.position);
          holder.worldToLocal(destination);
          mesh.position.lerp(destination,reach);
          mesh.position.y += .055 * Math.sin(Math.PI*reach);
          mesh.quaternion.slerp(direction.copy(camera.quaternion).multiply(writing),reach);
        }
        mesh.scale.setScalar(1-THREE.MathUtils.smoothstep(progress,.78,1));
      }
      return progress === target && peek === peekTarget;
    },
  };
}
