export type PencilPhase = 'closed' | 'lifting' | 'drawing' | 'returning';

export type SketchSurface = {
  x: number;
  y: number;
  desk: HTMLCanvasElement | null;
  refresh?: () => void;
  capture?: (desk: HTMLCanvasElement) => void;
};

export type Point = { x: number; y: number; pressure: number };
export type Stroke = { color: string | null; width: number; points: Point[] };
export type Mark = Stroke | 'clear';

export function pointOnDesk(x: number, y: number, rect: Pick<DOMRect, 'left'|'top'|'width'|'height'>, pressure = 1): Point {
  const clamp = (n: number) => Math.min(1,Math.max(0,n));
  return { x:clamp((x-rect.left)/rect.width), y:clamp((y-rect.top)/rect.height), pressure:clamp(pressure) };
}

// Coordinates are relative to the desk so a sketch survives resizing and
// returning the pencil. Erasing and clearing are reversible edits too.
export class SketchBook {
  marks: Mark[] = [];
  undone: Mark[] = [];

  add(mark: Mark) {
    this.marks.push(mark);
    this.undone.length = 0;
  }

  undo() {
    const mark = this.marks.pop();
    if (mark) this.undone.push(mark);
  }

  redo() {
    const mark = this.undone.pop();
    if (mark) this.marks.push(mark);
  }

  get blank() {
    return !this.marks.length || this.marks[this.marks.length-1] === 'clear';
  }
}

function pigment(context: CanvasRenderingContext2D, color: string) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 48;
  const ink = tile.getContext('2d')!;
  ink.fillStyle = color;
  ink.fillRect(0,0,48,48);
  const grain = ink.getImageData(0,0,48,48);
  // Repeat the same paper tooth on redraw, undo and PNG export.
  let seed = 237;
  for (let i=3; i<grain.data.length; i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    grain.data[i] = 255 - 175 * (seed/4294967296)**3;
  }
  ink.putImageData(grain,0,0);
  return context.createPattern(tile,'repeat') ?? color;
}

export function createPen(canvas: HTMLCanvasElement, finish: 'paper'|'smooth' = 'paper') {
  const ctx = canvas.getContext('2d')!;
  const colors = new Map<string, CanvasPattern | string>();
  function segment(stroke: Stroke, i: number) {
    const { points, color, width } = stroke;
    const a = points[Math.max(i-2,0)], b = points[Math.max(i-1,0)], c = points[i];
    const w = canvas.width, h = canvas.height;
    if (color && !colors.has(color)) colors.set(color,finish==='paper' ? pigment(ctx,color) : color);
    ctx.globalCompositeOperation = color ? 'source-over' : 'destination-out';
    ctx.strokeStyle = color ? colors.get(color)! : 'black';
    ctx.lineWidth = width * Math.min(w,h) * (.45 + c.pressure*.55);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo((a.x+b.x)*.5*w, (a.y+b.y)*.5*h);
    ctx.quadraticCurveTo(b.x*w,b.y*h,(b.x+c.x)*.5*w+.001,(b.y+c.y)*.5*h);
    ctx.stroke();
  }

  function redraw(marks: Mark[]) {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (let i=marks.lastIndexOf('clear')+1; i<marks.length; i++) {
      const mark = marks[i];
      if (mark !== 'clear') mark.points.forEach((_, index) => segment(mark,index));
    }
  }
  return { segment, redraw };
}
