import { MathUtils, Matrix4, Mesh, type Object3D } from 'three';

// Stage a fresh GLB instance. Keep the jackets in the record's coordinate
// system so picking, lifts and transfers all read the same rest transforms.
export function stageDesk(scene: Object3D) {
  const get = (name: string) => scene.getObjectByName(name)!;
  const rack = get('VINYL_COLLECTION_Root');
  // Each pocket rises towards the back. Parallel jackets keep the printed
  // titles exposed to the low seated camera as well as the overhead lens.
  const jackets = ['Sleeve_Work','Sleeve_About','Sleeve_Skills','Sleeve_Journey','Sleeve_Contact'];
  const depth = .013, rise = .023, stagger = .003, lean = MathUtils.degToRad(10);
  const stand = new Matrix4().makeTranslation(-.396, 0, .198)
    .multiply(new Matrix4().makeRotationY(MathUtils.degToRad(21)));
  const details = get('VINYL_COLLECTION_Root__Details');
  const base = details.children.find(o=>o instanceof Mesh && o.material.name==='Equipment / satin graphite');
  if (!base) throw Error('Missing vinyl rack base');

  // Reuse the exported graphite plinth for each step. Its vertices are
  // baked in desk coordinates, with the bottom at the walnut surface.
  const centerBase = new Matrix4().makeTranslation(.535, -.76, -.075);
  jackets.forEach((name, i) => {
    const pocket = stand.clone().multiply(new Matrix4().makeTranslation(i*stagger, 0, -i*depth));
    const sleeve = get(name);
    sleeve.rotation.set(-lean, 0, 0);
    sleeve.position.set(0, .773 + rise*i, 0);
    sleeve.translateY(.1575);
    sleeve.applyMatrix4(pocket);

    const step = base.clone();
    step.name = 'Vinyl_Step_'+name;
    step.applyMatrix4(pocket.multiply(new Matrix4().makeTranslation(0, .76, 0))
      .multiply(new Matrix4().makeScale(.322/.35, 1+rise*i/.012, depth/.43))
      .multiply(centerBase));
    details.add(step);
  });
  base.removeFromParent();

  // Seat the gunmetal rail on the back step, just behind the last jacket.
  const last = jackets.length-1;
  const rail = stand.clone()
    .multiply(new Matrix4().makeTranslation(last*stagger, .772+last*rise, -(last+.5)*depth))
    .multiply(new Matrix4().makeTranslation(.535, -.77, .14));
  for (const part of [...details.children, ...rack.children]) {
    if (part.name.startsWith('Vinyl_Rack_Back_') ||
        (part instanceof Mesh && part.material.name==='Metal / gunmetal')) part.applyMatrix4(rail);
  }

  get('Coffee_Root').position.set(.342, .76, -.042);
  get('Pen_Holder_Root').position.set(-.255, 0, -.040);
  get('Speaker_L_Root').rotation.y = .42;
  get('Speaker_R_Root').rotation.y = .035;
  const left = get('Speaker_L_Root'), right = get('Speaker_R_Root');
  left.position.x-=.049;
  left.position.z+=.126;
  right.position.x-=.032;
  right.position.z+=.012;
  left.scale.multiplyScalar(.815);
  right.scale.multiplyScalar(.815);
  // Move the rear glazing to the back of the desk, leaving a narrow sill.
  get('ENVIRONMENT_Root__Details').position.z = .23;
  get('Planter_Root').position.set(.046,0,.042);
  get('Notebook_Root').position.set(.432,.76,.163);
  // Keep the full barrel inside the frame, clear of the rack and platter.
  // The imported pen's origin is at the nib, not its centre.
  const pen = get('Desk_Pen_Root');
  pen.rotation.y = 1.91;
  pen.position.set(-.323, .7643, .319)
    .sub(get('Desk_Pen').position.clone().applyQuaternion(pen.quaternion));
  const lamp=get('DESK_LAMP_Root');
  const bulb=get('Light_Lamp_Warm');
  lamp.worldToLocal(bulb.position);
  lamp.position.set(.501,.76,-.14);
  lamp.rotation.y=-.135;
  lamp.scale.setScalar(.831);
  lamp.localToWorld(bulb.position);
  scene.updateMatrixWorld(true);
  return scene;
}
