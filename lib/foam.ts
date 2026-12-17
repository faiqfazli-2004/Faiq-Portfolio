import { createPen, type Mark } from './sketch';

export const foamDesigns = ['Love', 'Swan', 'Pegasus', 'Rabbit'] as const;
export type FoamDesign = typeof foamDesigns[number];
export type LatteArt = { selected: FoamDesign | 'Custom'; marks: Mark[] };
export const foamResolution = 512;
export const foamArtwork = (design: FoamDesign) => '/artwork/foam/' + design.toLowerCase() + '.svg';

// The preview and the 3D surface share the same transparent, circular print.
// A captured pointer may leave the rim without painting the corners of the plane.
export function foamPen(canvas:HTMLCanvasElement, marks:Mark[]) {
  const ctx=canvas.getContext('2d')!;
  ctx.beginPath();
  ctx.arc(canvas.width/2,canvas.height/2,Math.min(canvas.width,canvas.height)/2,0,2*Math.PI);
  ctx.clip();
  const pen=createPen(canvas,'smooth');
  pen.redraw(marks);
  return pen;
}
