import { Box3, MathUtils, Vector3 } from 'three';

export const deskFov = 15;

// A fixed lens and viewing angle throughout the transfer. Track a small
// fraction of the disc's displacement so the desk remains the visual anchor.
export function frameDesk(aspect: number, recordHeight: number, position: Vector3, target: Vector3, recordX: number) {
  const lift = .88 * MathUtils.smoothstep(recordHeight, .947, 1.255);
  const reach = MathUtils.smoothstep(-recordX, .045, .45);
  target.set(-.053 - .016*lift*reach, .858 + .014*lift, .092 - .013*lift);
  const distance = Math.max(2.705, 4.53/aspect);
  position.set(.154,.81,.571).normalize().multiplyScalar(distance).add(target);
}

// Fit every corner, including its depth, rather than shrinking by aspect ratio alone.
export function fitScene(bounds: Box3, direction: Vector3, fov: number, aspect: number) {
  const target = bounds.getCenter(new Vector3());
  const forward = direction.clone().normalize();
  const right = new Vector3().crossVectors(new Vector3(0,1,0),forward).normalize();
  const up = new Vector3().crossVectors(forward,right);
  // Reserve 3% on each screen edge at the depth of the limiting corner.
  const tangent = .94 * Math.tan(MathUtils.degToRad(fov/2));
  let distance = 0;
  for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
    const corner = new Vector3(x,y,z).sub(target);
    const depth = corner.dot(forward);
    distance = Math.max(distance, Math.abs(corner.dot(right))/(tangent*aspect)+depth, Math.abs(corner.dot(up))/tangent+depth);
  }
  return { target, position: target.clone().addScaledVector(forward,distance) };
}
