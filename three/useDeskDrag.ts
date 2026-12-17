import { useEffect, useRef } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { desk, deskAim, type LampAim } from '../lib/lamp';
import { penFlick } from './deskPen';

export function useDeskDrag(onAim: (point: LampAim) => void, onFlick: (turns: number) => void) {
  const flick = useRef(onFlick);
  flick.current = onFlick;
  const { camera, gl, invalidate } = useThree();
  const gesture = useRef<{id:number; x:number; y:number; pen:boolean; time:number} | null>(null);
  const preview = useRef<LampAim | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const canvas = gl.domElement;
    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0,1,0), -desk.height);
    function move(event: PointerEvent) {
      const start = gesture.current;
      if (!start || start.id !== event.pointerId) return;
      if (!suppressClick.current && Math.hypot(event.clientX-start.x, event.clientY-start.y) < (start.pen ? 8 : 5)) return;
      suppressClick.current = true;
      if (start.pen) {
        document.body.style.cursor='grabbing';
        return;
      }
      const rect = canvas.getBoundingClientRect();
      pointer.set(2*(event.clientX-rect.left)/rect.width-1, 1-2*(event.clientY-rect.top)/rect.height);
      ray.setFromCamera(pointer, camera);
      if (ray.ray.intersectPlane(plane,hit)) preview.current = deskAim(hit.x,hit.z);
      document.body.style.cursor='grabbing';
      invalidate();
    }
    function end(event: PointerEvent) {
      const start = gesture.current;
      if (!start || start.id !== event.pointerId) return;
      if (start.pen && event.type === 'pointerup') {
        const turns = penFlick(event.clientX-start.x,event.clientY-start.y,event.timeStamp-start.time);
        if (turns) {
          suppressClick.current = true;
          flick.current(turns);
        }
      }
      if (event.type === 'pointerup' && preview.current) onAim(preview.current);
      if (event.type !== 'pointerup') suppressClick.current = true;
      gesture.current = null;
      preview.current = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      document.body.style.cursor='';
      invalidate();
    }
    // Preserve the browser's tap-to-click event on the pen. Cancel scrolling
    // only when the finger actually moves, otherwise a tap can't open the note.
    function touch(event: TouchEvent) {
      const start = gesture.current;
      if (start && event.cancelable && (!start.pen || event.type==='touchmove')) event.preventDefault();
    }
    canvas.addEventListener('touchstart',touch,{passive:false});
    canvas.addEventListener('touchmove',touch,{passive:false});
    canvas.addEventListener('pointermove',move);
    for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.addEventListener(name,end);
    return () => {
      canvas.removeEventListener('touchstart',touch);
      canvas.removeEventListener('touchmove',touch);
      canvas.removeEventListener('pointermove',move);
      for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.removeEventListener(name,end);
      if (gesture.current && canvas.hasPointerCapture(gesture.current.id)) canvas.releasePointerCapture(gesture.current.id);
      gesture.current=null;
      document.body.style.cursor='';
    };
  },[gl,camera,invalidate,onAim]);

  function start(event: ThreeEvent<PointerEvent>, head: THREE.Object3D, pen: boolean) {
    if (gesture.current || !event.isPrimary || event.button !== 0) return;
    suppressClick.current=false;
    if (!pen && event.object !== head && !head.getObjectById(event.object.id)) return;
    event.stopPropagation();
    gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,pen,time:event.nativeEvent.timeStamp};
    gl.domElement.setPointerCapture(event.pointerId);
  }
  return { start, gesture, preview, suppressClick };
}
