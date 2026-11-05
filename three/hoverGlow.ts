import * as THREE from 'three';

// Paint the bright rim and its soft halo once, so hovering needs no post-processing pass.
type Glow = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

export function hoverGlow(mesh: THREE.Mesh, shape: 'round' | 'rect') {
  const existing = mesh.getObjectByName('Hover_Glow') as Glow | undefined;
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = shape === 'round' ? 256 : 352;
  const ink = canvas.getContext('2d')!;
  const inset = 14;
  ink.strokeStyle = '#ffe0a3';
  ink.shadowColor = '#ffad50';
  ink.shadowBlur = 9;
  ink.lineWidth = 3;
  if (shape === 'round') {
    const center = canvas.width / 2;
    ink.lineWidth = 5;
    ink.beginPath();
    ink.arc(center, center, center - inset, 0, 2 * Math.PI);
    ink.stroke();
  } else {
    ink.strokeRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
  }

  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const width = (box.max.x - box.min.x) * canvas.width / (canvas.width - 2 * inset);
  const depth = (box.max.z - box.min.z) * canvas.height / (canvas.height - 2 * inset);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  glow.name = 'Hover_Glow';
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = box.max.y + .0005;
  glow.raycast = () => {};
  glow.visible = false;
  mesh.add(glow);
  return glow;
}

export function fadeGlow(glow: Glow, active: boolean, dt: number, reduced: boolean) {
  const target = active ? 1 : 0;
  const material = glow.material;
  if (material.opacity === target) return false;
  material.opacity = reduced || Math.abs(target - material.opacity) < .01
    ? target : THREE.MathUtils.damp(material.opacity, target, 16, dt);
  glow.visible = material.opacity > 0;
  return material.opacity !== target;
}
