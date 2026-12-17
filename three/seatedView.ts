import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { SeatPhase, LookInput } from '../lib/seat';

export const seatDuration = 6;
const rad = Math.PI/180;
const { clamp, lerp } = MathUtils;

// Blender review 01, in Three coordinates (X, Z, -Y). The chair is left of
// centre, so the initial sightline points slightly right toward the record.
const eye = new Vector3(-.195,1.18,.695);
const yaw = 9.5*rad, pitch = 17.5*rad, distance = .69;
function forward(out:Vector3, az:number, down:number) {
  return out.set(Math.sin(az)*Math.cos(down),-Math.sin(down),-Math.cos(az)*Math.cos(down));
}
const focus = forward(new Vector3(),yaw,pitch).multiplyScalar(distance).add(eye);
export function seatedFov(aspect:number) {
  // Match the 93° horizontal review lens at 16:10. Bound distortion on
  // portrait phones and allow a little more width on panoramic screens.
  return clamp(2*Math.atan(Math.tan(46.5*rad)/clamp(aspect,1.08,1.78))/rad,60,83);
}

function approach(current:number, target:number, dt:number) {
  const diff = target-current;
  if (Math.abs(diff)<.00025) return target;
  const step = diff*(1-Math.exp(-dt*3.4));
  return current + clamp(step,-dt*15*rad,dt*15*rad);
}

// One reversible path. Interpolate the size of the frame at the desk, so
// widening the lens on the way in doesn't make the turntable shrink away.
export function createSeatView() {
  const offset = new Vector3(), aim = new Vector3(), direction = new Vector3();
  let previous:SeatPhase = 'desk';
  let elapsed = 0, last:number|null = null, pan=0, tilt=0;
  return {
    pause() { last=null; },
    get reveal() { return MathUtils.smoothstep(elapsed,0,seatDuration*.45); },
    frame(camera:PerspectiveCamera, home:Vector3, target:Vector3, homeFov:number, aspect:number,
      phase:SeatPhase, input:LookInput, now:number, reduced:boolean, vinyl=false) {
      const delta=last===null || previous!==phase ? 0 : Math.max(0,(now-last)/1000);
      previous=phase;
      last=phase==='desk' ? null : now;
      const entering=phase==='entering'||phase==='seated';
      const end=entering ? seatDuration : 0;
      elapsed = reduced||phase==='desk' ? end : clamp(elapsed+(entering?delta:-delta),0,seatDuration);
      const active=phase==='seated' && !reduced;
      const horizontal=active && input.hold ? pan : active ? input.x*(aspect<1 ? 37 : 21)*rad : 0;
      const vertical=active && input.hold ? tilt : active ? input.y*14*rad : 0;
      const dt=Math.min(delta,.05);
      pan=reduced||elapsed===0 ? 0 : approach(pan,horizontal,dt);
      tilt=reduced||elapsed===0 ? 0 : approach(tilt,vertical,dt);

      let fov=homeFov, filmOffset=0;
      if (elapsed===0) {
        camera.position.copy(home);
        camera.lookAt(target);
      } else {
        const t = MathUtils.smoothstep(elapsed,0,seatDuration);
        offset.subVectors(home,target);
        const start=offset.length();
        const radius=start*(distance/start)**t;
        const az=lerp(Math.atan2(-offset.x,offset.z),yaw,t);
        const down=lerp(Math.asin(clamp(offset.y/start,-1,1)),pitch,t);
        aim.lerpVectors(target,focus,t);
        if (t===1) camera.position.copy(eye);
        else camera.position.copy(aim).addScaledVector(forward(direction,az,down),-radius);
        camera.lookAt(forward(direction,az+pan*t,down+tilt*t).add(camera.position));
        const size=lerp(start*Math.tan(homeFov*rad/2),distance*Math.tan(seatedFov(aspect)*rad/2),t);
        fov=2*Math.atan(size/radius)/rad;
        // On tall phones keep the vinyl titles inside the left edge. Shift
        // only the horizontal crop, preserving the eye, angles and field of view.
        if (vinyl && aspect<.62) {
          filmOffset=-t*camera.filmGauge*aspect*Math.tan(fov*rad/2)*Math.min(.24,.62-aspect);
        }
      }
      if (camera.fov!==fov||camera.aspect!==aspect||camera.filmOffset!==filmOffset) {
        camera.filmOffset=filmOffset;
        camera.aspect=aspect;
        camera.fov=fov;
        camera.updateProjectionMatrix();
      }
      return elapsed!==end || pan!==horizontal || tilt!==vertical;
    },
  };
}
