import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function penFlick(dx: number, dy: number, milliseconds: number) {
  const length = Math.hypot(dx, dy);
  if (length < 8) return 0;
  const direction = Math.abs(dx) > Math.abs(dy) ? dx : -dy;
  const speed = length / Math.max(milliseconds, 60);
  return Math.sign(direction) * (speed > 1.5 ? 3 : speed > .65 ? 2 : 1);
}

function contactShadow() {
  // Soft contact in the narrow gap beneath the barrel. Keep this out of
  // the desk's baked occlusion so it turns with the pen.
  const width = 32, height = 128;
  const pixels = new Uint8Array(width * height * 4);
  for (let j=0; j<height; j++) {
    for (let i=0; i<width; i++) {
      const u = (i+.5)/width-.5, v = (j+.5)/height-.5;
      const ends = Math.max(0, Math.abs(v)-.395);
      pixels[4*(j*width+i)+3] = 235 * Math.exp(-32*u*u-560*ends*ends);
    }
  }
  const map = new THREE.DataTexture(pixels,width,height);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(.032,.156),
    new THREE.MeshBasicMaterial({ map, transparent:true, depthWrite:false }));
  plane.name = 'Pen contact';
  plane.raycast = () => {};
  plane.rotation.order = 'YXZ';
  plane.rotation.x = -Math.PI/2;
  return plane;
}

// The original nib is a flat-ended cylinder. Finish it with a tapered point
// and narrow brass rings, batched into the same mesh as the nib.
function penTrim(axis: THREE.Vector3) {
  const parts: THREE.BufferGeometry[] = [];
  function ring(lo:number, hi:number, bottom:number, top:number, color:string) {
    const g = new THREE.CylinderGeometry(top,bottom,hi-lo,24);
    g.translate(0,(hi+lo)/2,0);
    const shade = new THREE.Color(color);
    const rgb = new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)shade.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    parts.push(g);
  }
  ring(-.0015,.001,.00025,.00095,'#4c4440');
  ring(.001,.0122,.0011,.0038,'#fff3c8');
  ring(.013,.0145,.00394,.00394,'#ffde94');
  ring(.102,.105,.00425,.00425,'#ffda8b');
  ring(.0988,.0997,.00392,.00392,'#f8cd75');
  ring(.132,.134,.00422,.00422,'#f5cc73');
  const geometry = mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize()));
  return geometry;
}

export function mountDeskPen(root: THREE.Object3D) {
  const barrel = root.getObjectByName('Desk_Pen')!;
  const offset = barrel.position.clone();
  const center = offset.clone().applyQuaternion(root.quaternion).add(root.position);
  const rest = root.rotation.y;
  const axis = Math.atan2(-offset.x,-offset.z);
  const temp = new THREE.Vector3();
  const materials: THREE.MeshStandardMaterial[] = [];
  let hit = root.getObjectByName('Pen target') as THREE.Mesh | undefined;
  if (!hit) {
    // No visible enlargement of the metal. A finger or mouse can land
    // slightly to either side of the narrow silhouette.
    hit = new THREE.Mesh(new THREE.BoxGeometry(1,.009,1));
    hit.name = 'Pen target';
    hit.visible = false;
    hit.position.copy(offset);
    hit.rotation.y = axis;
    root.add(hit, contactShadow());
  }
  const target = hit;
  const shadow = root.getObjectByName('Pen contact') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
  const details = root.getObjectByName('Desk_Pen_Root__Details')!;
  for (const part of details.children) {
    if (!(part instanceof THREE.Mesh)) continue;
    // The model shares the original graphite and alloys with other props.
    const material = part.material as THREE.MeshStandardMaterial;
    if (!material.userData.penFinish) {
      const finish = material.clone();
      finish.userData.penFinish = true;
      if (finish.name.includes('graphite')) {
        finish.color.set('#444349');
        finish.metalness = .64;
        finish.roughness = .28;
      }
      if (finish.name.includes('brushed nickel')) {
        part.geometry = penTrim(offset);
        finish.vertexColors = true;
        finish.color.set('#ffffff');
        finish.metalness = .58;
      }
      finish.emissive.set('#f5af63');
      finish.userData.glint = finish.vertexColors || finish.name.includes('Brass') ? .17 : .004;
      finish.emissiveIntensity = finish.userData.glint;
      part.material = finish;
    }
    materials.push(part.material);
  }

  let glow = 0, turn = 0, from = 0, to = 0, time = 0, duration = 0;
  const pen = {
    root, target, shadow,
    flick(turns: number) {
      if (!turns) return;
      // Redirect a second flick from the current angle without snapping.
      from = turn;
      to = (Math.trunc(turn / (Math.PI*2)) + turns) * Math.PI*2;
      if (Math.abs(to-from) < Math.PI) to += Math.sign(turns)*Math.PI*2;
      duration = .64 + .23*Math.abs(turns);
      time = 0;
    },
    update(dt: number, hover: boolean, reduced: boolean, metresPerPixel: number) {
      const width = THREE.MathUtils.clamp(metresPerPixel*34,.022,.078);
      target.scale.set(width,1,.134+width*.45);
      const goal = Number(hover);
      glow = reduced || Math.abs(goal-glow)<.005 ? goal : THREE.MathUtils.damp(glow,goal,15,dt);
      if (duration) {
        time = reduced ? duration : Math.min(duration, time+dt);
        const t = time/duration;
        turn = THREE.MathUtils.lerp(from,to,1-(1-t)**2);
        if (time>=duration) turn = duration = 0;
      }
      // Pivot around the centre of the shaft. The tiny lift represents the
      // clip rolling off the wood and settles as the pen loses speed.
      const lift = reduced ? 0 : .002*glow + (duration ? .0025*Math.sin(Math.PI*time/duration) : 0);
      root.rotation.y = rest + turn + (reduced ? 0 : .055*glow);
      root.position.copy(center).sub(temp.copy(offset).applyQuaternion(root.quaternion));
      root.position.y += lift;
      shadow.position.copy(offset);
      shadow.position.y = .7602 - root.position.y;
      shadow.rotation.y = axis;
      shadow.material.opacity = .86 - lift*100;
      for (const m of materials) m.emissiveIntensity = m.userData.glint + .115*glow;
      return duration>0 || glow!==goal;
    },
  };
  pen.update(0,false,false,.001);
  return pen;
}
