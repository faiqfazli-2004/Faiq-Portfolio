import type { DeskHover } from '../three/hover';

export type SeatPhase = 'desk'|'entering'|'seated'|'leaving';
export type LookInput = { x:number; y:number; hold?:boolean };

export const clickWindow = 3000;
export const homeDelay = 800;

// Small movements near the centre stay subtle. The edges still let the
// visitor look up at the transom and across to either end of the desk.
export function lookCurve(n:number) {
  const x=Math.max(-1,Math.min(1,n));
  return x*(.36+.64*x*x);
}

export function countPresses(times:number[], now:number) {
  const recent=times.filter(stamp=>now-stamp<=clickWindow);
  recent.push(now);
  return recent;
}

export type SeatTarget = DeskHover | 'LAMP' | 'WINDOW';
export type SeatHit = { id:SeatTarget; shade:boolean };
export type SeatSurface = {
  controls?: {
    hit:(x:number,y:number)=>SeatHit|null;
    hover:(id:SeatTarget|null)=>void;
    activate:(id:DeskHover|'LAMP',x:number,y:number)=>void;
    aim:(x:number,y:number,commit:boolean)=>void;
    cancel:()=>void;
    flick:(dx:number,dy:number,ms:number)=>void;
  };
};
