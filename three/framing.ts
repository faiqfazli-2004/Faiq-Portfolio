import { Box3, MathUtils, Vector3 } from 'three';

// Fit every corner, including its depth, rather than shrinking by aspect ratio alone.
export function fitScene(bounds: Box3, direction: Vector3, fov: number, aspect: number) {
  const target = bounds.getCenter(new Vector3());
  const forward = direction.clone().normalize();
  const right = new Vector3().crossVectors(new Vector3(0,1,0),forward).normalize();
  const up = new Vector3().crossVectors(forward,right);
  const tangent = Math.tan(MathUtils.degToRad(fov/2));
  let distance = 0;
  for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
    const corner = new Vector3(x,y,z).sub(target);
    const depth = corner.dot(forward);
    distance = Math.max(distance, Math.abs(corner.dot(right))/(tangent*aspect)+depth, Math.abs(corner.dot(up))/tangent+depth);
  }
  return { target, position: target.clone().addScaledVector(forward,distance*1.12) };
}
