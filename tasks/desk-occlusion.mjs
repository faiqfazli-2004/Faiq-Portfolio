// Run with node --experimental-strip-types tasks/desk-occlusion.mjs after moving desk props.
// Static visibility on the walnut. Weight the hemisphere towards the window
// to account for the indirect daylight blocked by nearby objects.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import { stageDesk } from '../three/listeningDesk.ts';

const bytes = fs.readFileSync(new URL('../public/models/world-v2.glb', import.meta.url));
const loader = new GLTFLoader();
loader.register(() => ({ name:'geometry-only', loadTexture: () => Promise.resolve(new Texture()) }));
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.length), '');
stageDesk(scene);

const width = 1024, height = 512, samples = 384;
const blocked = new Uint16Array(width*height);
const spans = new Int32Array(width*height);
const triangles = [];
const point = new Vector3();
for (const name of ['PROPS_Root', 'Speaker_L_Root', 'Speaker_R_Root', 'TURNTABLE_Root', 'VINYL_COLLECTION_Root', 'DESK_LAMP_Root']) {
  scene.getObjectByName(name).traverse(o => {
    if (!o.isMesh || o.name === 'Notebook_Cover' || o.name === 'Notebook_Elastic') return;
    // The pen rotates independently and carries its own contact shadow.
    if (o.parent.name === 'Desk_Pen_Root__Details') return;
    const { attributes, index } = o.geometry;
    for (let i=0; i<index.count; i+=3) {
      const corners = [];
      for (let j=0; j<3; ++j) {
        point.fromBufferAttribute(attributes.position, index.getX(i+j)).applyMatrix4(o.matrixWorld);
        corners.push(point.x+.8, point.z+.4, Math.max(0,point.y-.76));
      }
      // Exclude the high, movable lamp head. Near the desk we want the weighted base.
      if (Math.min(corners[2],corners[5],corners[8]) < .31) triangles.push(...corners);
    }
  });
}

// Rasterize each projected triangle as signed horizontal spans. Integrating the
// scanline counts unions overlapping silhouettes, including double-sided cards.
function scan(ax,ay,bx,by,cx,cy) {
  if (ay>by) { [ax,bx]=[bx,ax]; [ay,by]=[by,ay]; }
  if (by>cy) { [bx,cx]=[cx,bx]; [by,cy]=[cy,by]; }
  if (ay>by) { [ax,bx]=[bx,ax]; [ay,by]=[by,ay]; }
  for (let y=Math.max(0,Math.ceil(ay)); y<Math.min(height,cy); ++y) {
    const l=ax+(cx-ax)*(y-ay)/(cy-ay);
    const r=y<by ? ax+(bx-ax)*(y-ay)/(by-ay) : bx+(cx-bx)*(y-by)/(cy-by);
    const start=Math.max(0,Math.ceil(Math.min(l,r))), end=Math.min(width,Math.ceil(Math.max(l,r)));
    if (start>=end) continue;
    spans[y*width+start]++;
    if (end<width) spans[y*width+end]--;
  }
}

const t = Float64Array.from(triangles, v=>v*width/1.6);
for (let k=0; k<samples; ++k) {
  const u=(k+.5)/samples, slope=Math.sqrt(u/(1-u));
  const windowWeight = k%5<2 ? 1 : 0;
  const spread = slope * (windowWeight ? .34 : 1);
  const dx=spread*Math.cos(k*2.39996323)-windowWeight*1.48;
  const dz=spread*Math.sin(k*2.39996323)+windowWeight*2.23;
  spans.fill(0);
  for (let i=0; i<t.length; i+=9) {
    scan(t[i]+dx*t[i+2]-.5,t[i+1]+dz*t[i+2]-.5,
      t[i+3]+dx*t[i+5]-.5,t[i+4]+dz*t[i+5]-.5,
      t[i+6]+dx*t[i+8]-.5,t[i+7]+dz*t[i+8]-.5);
  }
  for (let y=0; y<height; ++y) {
    let count=0;
    for (let i=y*width; i<(y+1)*width; ++i) {
      count+=spans[i];
      if (count>0) blocked[i]++;
    }
  }
}
const ao = Buffer.from(blocked.map(n=>Math.round(255*(1-n/samples)**1.65)));
await sharp(ao,{raw:{width,height,channels:1}}).blur(1).toColourspace('b-w').png()
  .toFile(fileURLToPath(new URL('../public/models/desk-occlusion.png',import.meta.url)));
