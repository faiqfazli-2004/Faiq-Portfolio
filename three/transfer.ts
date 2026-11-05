import { Box3, Quaternion, Vector3, type Object3D } from 'three';

export type OutboundPhase = 'extracting' | 'travelling' | 'placing';

export function transferPlate(root: Object3D, platter: Object3D, record: Object3D) {
  if (!root.parent) throw new Error('The vinyl record root must have a parent.');
  const platterBounds = new Box3().setFromObject(platter);
  const recordBounds = new Box3().setFromObject(record);
  const plate = root.parent.worldToLocal(platter.getWorldPosition(new Vector3()));
  plate.y = platterBounds.max.y + (root.position.y - recordBounds.min.y) + .0001;
  return plate;
}

export function transferExit(home: Vector3, sleeveRotation: Quaternion, obstacleTop: number, radius: number) {
  const up = new Vector3(0,1,0).applyQuaternion(sleeveRotation);
  // Clear the whole disc before rotating or crossing the collection.
  return home.clone().addScaledVector(up, (obstacleTop + radius + .035 - home.y) / up.y);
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
    moveBetween(home, exit, sleeveRotation, sleeveRotation, progress, position, rotation);
  } else if (phase === 'travelling') {
    moveBetween(exit, above, sleeveRotation, flatRotation, progress, position, rotation);
  } else {
    moveBetween(above, plate, flatRotation, flatRotation, progress, position, rotation);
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
    moveBetween(start, home, startRotation, sleeveRotation, t, position, rotation);
  } else {
    temp.copy(start);
    temp.y = clearanceHeight;
    if (t < .25) {
      moveBetween(start, temp, startRotation, flatRotation, t / .25, position, rotation);
    } else if (t < .7) {
      moveBetween(temp, exit, flatRotation, sleeveRotation, (t - .25) / .45, position, rotation);
    } else {
      moveBetween(exit, home, sleeveRotation, sleeveRotation, (t - .7) / .3, position, rotation);
    }
  }
}
