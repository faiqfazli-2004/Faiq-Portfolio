import * as THREE from 'three';
import { desk, deskAim } from '../lib/lamp';

// The modal covers the canvas, so cast from its coordinates through the live
// camera. The closest visible surface wins, including non-interactive props.
export function seatPicker(scene:THREE.Object3D,camera:THREE.Camera,penTarget:THREE.Object3D) {
  const ray=new THREE.Raycaster(), position=new THREE.Vector2(), point=new THREE.Vector3();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-desk.height);
  const objects:THREE.Mesh[]=[];
  const hits:THREE.Intersection[]=[];
  function refresh() {
    objects.length=0;
    scene.traverse(o=>{ if(o instanceof THREE.Mesh)objects.push(o); });
  }
  refresh();
  function pointAt(x:number,y:number) {
    ray.setFromCamera(position.set(2*x-1,1-2*y),camera);
  }
  return {
    refresh,
    hit(x:number,y:number) {
      pointAt(x,y);
      hits.length=0;
      ray.intersectObjects(objects,false,hits);
      for(const {object} of hits) {
        if(object===penTarget)return object;
        let node:THREE.Object3D|null=object;
        while(node && node.visible)node=node.parent;
        if(!node)return object;
      }
      return null;
    },
    aim(x:number,y:number) {
      pointAt(x,y);
      return ray.ray.intersectPlane(plane,point) ? deskAim(point.x,point.z) : null;
    },
  };
}
