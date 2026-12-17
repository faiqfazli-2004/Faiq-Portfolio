import { Box3, MathUtils, Quaternion, Vector3, type Object3D } from 'three';

export type OutboundPhase = 'extracting' | 'travelling' | 'placing';

export function transferPlate(root: Object3D, platter: Object3D, record: Object3D) {
  if (!root.parent) throw new Error('The vinyl record root must have a parent.');
  const platterBounds = new Box3().setFromObject(platter);
  const recordBounds = new Box3().setFromObject(record);
  const plate = root.parent.worldToLocal(platter.getWorldPosition(new Vector3()));
  plate.y = platterBounds.max.y + (root.position.y - recordBounds.min.y) + .0001;
  return plate;
}

// A sleeve pivots at its lower edge. Store the closed pose and derive
// the opening, disc and cover from that same hinge throughout a lift.
const halfJacket = .1575;
const openingPitch = MathUtils.degToRad(19);
const hingeAxis = new Vector3(1,0,0);
const tip = new Quaternion();
const foot = new Vector3();
const up = new Vector3();
const openRotation = new Quaternion();

function tipFrom(rest: Quaternion, amount: number, result: Quaternion, record = false) {
  // The cover's +Z and the disc's +Y both point out of the pocket.
  // Each starts at its own angle and tips to the same open pitch.
  const normal = record ? up.set(0,1,0) : up.set(0,0,1);
  const lean = Math.asin(normal.applyQuaternion(rest).y);
  return result.copy(rest).multiply(tip.setFromAxisAngle(hingeAxis,(openingPitch+lean)*amount));
}

export function positionJacket(home: Vector3, rest: Quaternion, amount: number, sleeve: Object3D) {
  if (amount === 0) {
    sleeve.quaternion.copy(rest);
    sleeve.position.copy(home);
    return;
  }
  tipFrom(rest,amount,sleeve.quaternion);
  sleeve.position.copy(home)
    .addScaledVector(up.set(0,1,0).applyQuaternion(rest),-halfJacket)
    .addScaledVector(up.set(0,1,0).applyQuaternion(sleeve.quaternion),halfJacket);
}

export function transferExit(home: Vector3, sleeveRotation: Quaternion, obstacleTop: number, radius: number) {
  const origin = home.clone().addScaledVector(up.set(0,1,0).applyQuaternion(sleeveRotation),-halfJacket);
  tipFrom(sleeveRotation,1,openRotation);
  up.set(0,1,0).applyQuaternion(openRotation);
  const top = Math.max(obstacleTop,origin.y+2*halfJacket);
  return origin.addScaledVector(up,(top+radius+.029-origin.y)/up.y);
}

// The record's local -Z runs along the sleeve's local +Y. Start tipping
// before sliding upwards so even the back record stays below the frame.
function liftFromPocket(home: Vector3, exit: Vector3, rest: Quaternion, amount: number,
  position: Vector3, rotation: Quaternion, interrupted?: Vector3) {
  foot.copy(home).addScaledVector(up.set(0,0,-1).applyQuaternion(rest),-halfJacket);
  const travel = foot.distanceTo(exit)-halfJacket;
  if (interrupted) amount*=Math.sqrt(MathUtils.clamp((foot.distanceTo(interrupted)-halfJacket)/travel,0,1));
  tipFrom(rest,amount,rotation,true);
  up.set(0,0,-1).applyQuaternion(rotation);
  position.copy(foot).addScaledVector(up,halfJacket+travel*amount*amount);
  return amount;
}

function ease(progress: number) {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

function moveBetween(
  from: Vector3,
  to: Vector3,
  fromRotation: Quaternion,
  toRotation: Quaternion,
  progress: number,
  position: Vector3,
  rotation: Quaternion,
) {
  const t = ease(progress);
  position.lerpVectors(from, to, t);
  rotation.slerpQuaternions(fromRotation, toRotation, t);
}

// The rim approaches the listener as the record tips flat. Descend
// gradually as the shrinking vertical extent clears the rack.
export const approachDrop = .210;
function crossRack(exit: Vector3, above: Vector3, sleeve: Quaternion, flat: Quaternion,
  progress: number, position: Vector3, rotation: Quaternion, arcScale=1) {
  const t = ease(progress);
  position.lerpVectors(exit, above, t);
  position.z += .73*arcScale*t*(1-t);
  position.y = exit.y + (above.y-exit.y)*t**4;
  rotation.slerpQuaternions(sleeve, flat, t);
}

export function sampleOutboundTransfer(
  phase: OutboundPhase,
  progress: number,
  home: Vector3,
  exit: Vector3,
  above: Vector3,
  plate: Vector3,
  sleeveRotation: Quaternion,
  flatRotation: Quaternion,
  position: Vector3,
  rotation: Quaternion,
) {
  if (phase === 'extracting') {
    return liftFromPocket(home,exit,sleeveRotation,ease(progress),position,rotation);
  } else if (phase === 'travelling') {
    crossRack(exit,above,tipFrom(sleeveRotation,1,openRotation,true),flatRotation,progress,position,rotation);
    return 1-ease(progress);
  } else {
    moveBetween(above, plate, flatRotation, flatRotation, progress, position, rotation);
    return 0;
  }
}

export function sampleReturnTransfer(
  progress: number,
  start: Vector3,
  startRotation: Quaternion,
  home: Vector3,
  exit: Vector3,
  clearanceHeight: number,
  sleeveRotation: Quaternion,
  flatRotation: Quaternion,
  retractToSleeve: boolean,
  temp: Vector3,
  position: Vector3,
  rotation: Quaternion,
) {
  const t = Math.max(0, Math.min(1, progress));
  if (retractToSleeve) {
    return liftFromPocket(home,exit,sleeveRotation,1-ease(t),position,rotation,start);
  } else if (t >= .7) {
    return liftFromPocket(home,exit,sleeveRotation,ease((1-t)/.3),position,rotation);
  } else if (start.y > clearanceHeight) {
    // Reversing part way along the arc scales its curvature by the square
    // of the completed fraction. Height drops as the fourth power.
    const arcScale = Math.sqrt(Math.max(0, (exit.y-start.y)/(exit.y-clearanceHeight)));
    const fraction = 1-t/.7;
    crossRack(exit,start,tipFrom(sleeveRotation,1,openRotation,true),startRotation,fraction,position,rotation,arcScale);
    return 1-Math.sqrt(arcScale)*ease(fraction);
  } else {
    temp.copy(start);
    temp.y = clearanceHeight;
    if (t < .25) {
      moveBetween(start, temp, startRotation, flatRotation, t/.25, position, rotation);
      return 0;
    } else {
      const fraction = (.7-t)/.45;
      crossRack(exit,temp,tipFrom(sleeveRotation,1,openRotation,true),flatRotation,fraction,position,rotation);
      return 1-ease(fraction);
    }
  }
}
