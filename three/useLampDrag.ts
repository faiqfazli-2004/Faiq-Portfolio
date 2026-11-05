import { useEffect, useRef } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { desk, deskAim, type LampAim } from '../lib/lamp';

export function useLampDrag(onAim: (point: LampAim) => void) {
  const { camera, gl, invalidate } = useThree();
  const gesture = useRef<{id:number; x:number; y:number} | null>(null);
  const preview = useRef<LampAim | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const canvas = gl.domElement;
    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0,1,0), -desk.height);
    function move(event: PointerEvent) {
      const start = gesture.current;
      if (!start || start.id !== event.pointerId) return;
      if (!suppressClick.current && Math.hypot(event.clientX-start.x, event.clientY-start.y) < 5) return;
      suppressClick.current = true;
      const rect = canvas.getBoundingClientRect();
      pointer.set(2*(event.clientX-rect.left)/rect.width-1, 1-2*(event.clientY-rect.top)/rect.height);
      ray.setFromCamera(pointer, camera);
      if (ray.ray.intersectPlane(plane,hit)) preview.current = deskAim(hit.x,hit.z);
      document.body.style.cursor='grabbing';
      invalidate();
    }
    function end(event: PointerEvent) {
      if (gesture.current?.id !== event.pointerId) return;
      if (event.type === 'pointerup' && preview.current) onAim(preview.current);
      if (event.type !== 'pointerup') suppressClick.current = true;
      gesture.current = null;
      preview.current = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      document.body.style.cursor='';
      invalidate();
    }
    // Reserve a drag starting on the shade; touches elsewhere can scroll the page.
    function touch(event: TouchEvent) { if (gesture.current && event.cancelable) event.preventDefault(); }
    canvas.addEventListener('touchstart',touch,{passive:false});
    canvas.addEventListener('pointermove',move);
    for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.addEventListener(name,end);
    return () => {
      canvas.removeEventListener('touchstart',touch);
      canvas.removeEventListener('pointermove',move);
      for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.removeEventListener(name,end);
      if (gesture.current && canvas.hasPointerCapture(gesture.current.id)) canvas.releasePointerCapture(gesture.current.id);
      gesture.current=null;
      document.body.style.cursor='';
    };
  },[gl,camera,invalidate,onAim]);

  function start(event: ThreeEvent<PointerEvent>, head: THREE.Object3D) {
    if (gesture.current || !event.isPrimary || event.button !== 0) return;
    suppressClick.current=false;
    if (event.object !== head && !head.getObjectById(event.object.id)) return;
    event.stopPropagation();
    gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY};
    gl.domElement.setPointerCapture(event.pointerId);
  }
  return { start, gesture, preview, suppressClick };
}
