// Coordinates of the tabletop and the original pool of light in the desk model.
export const desk = { left: -.8, right: .8, back: -.4, front: .4, height: .76 };
export const defaultAim = { x: .425, z: -.02 };
export type LampAim = typeof defaultAim;
export function deskAim(x: number, z: number): LampAim {
  return { x: Math.max(desk.left, Math.min(desk.right, x)), z: Math.max(desk.back, Math.min(desk.front, z)) };
}
