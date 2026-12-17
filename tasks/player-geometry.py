"""Evaluate just the approved deck and its rack. Invoked by export-players.mjs."""
import sys, math, json
import bpy
import numpy as np
from mathutils import Matrix

kind, dest = sys.argv[-2:]
cassette = kind == 'cassette'
roots = ['CASSETTE_Root', 'CASSETTE_CASES_Root'] if cassette else ['CD_PLAYER_Root', 'JEWEL_CASES_Root']
parts = set(roots + ['Door_Hinge', 'Cassette_EjectLift', 'Tape_PortfolioMix', 'Switch_Power',
                     'CD_Lid_Hinge', 'Lid_MagneticClamp', 'Spindle_Rotation', 'Disc_Transfer',
                     'Disc_PortfolioMix', 'Optical_Sled'])
digits = ['Track_Tens','Track_Units','Minute_Tens','Minute_Units','Second_Tens','Second_Units']
sections = ['Work','About','Skills','Journey','Contact']
case_prefix = 'Case_' if cassette else 'Jewel_'
for section in sections:
    parts.update([case_prefix+section, case_prefix+'Lid_'+section])
objects = [x for n in roots for x in [bpy.data.objects[n], *bpy.data.objects[n].children_recursive]]

bpy.context.scene.frame_set(1)
# The review model used solid paper blocks behind each printed cassette
# cover. Turn those into liners and carry each J-card on the hinged acrylic.
# Only this in-memory export scene changes. The editable files stay intact.
if cassette:
    for section in sections:
        lid = bpy.data.objects['Case_Lid_'+section]
        insert = bpy.data.objects['J-card_'+section]
        insert.location -= lid.location
        insert.parent = lid
        insert.location.z += .0009
        lid.location.z += .00165
        liner = next(o for o in bpy.data.objects['Case_'+section].children if o.name.endswith('   |   slip'))
        liner.scale.z = .04
        liner.location.z = -.00828

# Print the formerly hidden inside covers in the same stock and type as
# their front inserts. The two hinge axes need opposite reading directions.
for track, section in enumerate(sections, 1):
    card = bpy.data.objects[('J-card_' if cassette else 'Booklet_') + section]
    template = next(o for o in card.children if o.type == 'FONT' and o.data.body == section.upper())
    sign = 1 if cassette else -1
    def imprint(body, y, size, tracking=1.1):
        obj = template.copy()
        obj.data = template.data.copy()
        obj.data.body = body
        obj.data.align_x = 'CENTER'
        obj.data.size = size * .001
        obj.data.space_character = tracking
        obj.rotation_euler = (math.pi,0,0) if cassette else (0,math.pi,0)
        obj.location = (0, -sign*y*.001, -.0004)
        card.users_collection[0].objects.link(obj)
        objects.append(obj)
    edge = 44 if cassette else 70
    imprint('F A I Q    /    PORTFOLIO MIX', edge, 8)
    imprint(f'0{track}', 7, 50 if cassette else 65, 1.03)
    imprint(section.upper(), -21 if cassette else -28, 13, 1.25)
    imprint('STEREO   /   FQ–0'+str(track), -edge, 7)
for o in objects:
    if o.type == 'EMPTY' and o.name.startswith(('Reel_', 'Dial_', 'Key_', 'Button_')):
        parts.add(o.name)
    if o.type == 'FONT':
        o.data.resolution_u = 3
        if o.data.body == 'TAPE COUNTER':
            o.data.body = 'TAPE TIME'
    if o.name.startswith('Counter_'):
        o.location.x += -.0011 if int(o.name[-1]) < 2 else .0011
    for m in o.modifiers:
        if m.type == 'BEVEL':
            if m.width < .00018:
                m.show_viewport = False
            else:
                m.segments = 1 if m.width < .001 else 2
    # Small machined cylinders and annuli need fewer sides at desk scale.
    if o.type != 'MESH' or len(o.data.vertices) < 48:
        continue
    mesh = o.data
    n = len(mesh.vertices)
    solid = len(mesh.polygons) == n//2 + 2 and len(mesh.polygons[0].vertices) == n//2
    hollow = len(mesh.polygons) == n and all(len(f.vertices)==4 for f in mesh.polygons)
    if not solid and not hollow:
        continue
    k = n//(2 if solid else 4)
    radius = mesh.vertices[0].co.xy.length
    if k < 24 or max(abs(v.co.xy.length - radius) for v in list(mesh.vertices)[:k]) > .0000001:
        continue
    count = min(k, 112 if radius > .09 else 56 if radius > .025 else 32 if radius > .01 else 16)
    if count >= k:
        continue
    verts, faces = [], []
    for offset in range(0,n,k):
        v = mesh.vertices[offset].co
        verts.extend([(v.x*math.cos(math.tau*i/count),v.x*math.sin(math.tau*i/count),v.z) for i in range(count)])
    if solid:
        faces = [list(reversed(range(count))), list(range(count,2*count))]
    for i in range(count):
        j=(i+1)%count
        if solid:
            faces.append((i,j,j+count,i+count))
        else:
            a,b,c,d = i+count,j+count,i+2*count,j+2*count
            faces.extend([(i,j,d,c),(c+count,d+count,b,a),(c,d,d+count,c+count),(j,i,a,b)])
    mesh.clear_geometry()
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    if o.modifiers and o.modifiers[0].show_viewport:
        for f in mesh.polygons:
            f.use_smooth = True

bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()
axis = Matrix.Rotation(-math.pi/2,4,'X')
nodes, materials, batches = {}, {}, {}

def anchor(o):
    while o and o.name not in parts:
        o=o.parent
    return o

def segment(o):
    p=o.parent.name
    if p=='Display_Amber' and o.name.startswith('Symbol'):
        return 42
    if p in digits:
        return digits.index(p)*7+'abcdefg'.index(o.name.split('|')[-1].strip()[0])
    if p.startswith('Counter_'):
        letter = 'afbgecd'[int(o.name[9])]
        return int(p[-1])*7+'abcdefg'.index(letter)
    if 'Threshold index' in o:
        return (32 if p=='VU_L' else 62) + int(o['Threshold index'])-1
    return None

def material(o,cell):
    m=o.active_material
    color = list(m.diffuse_color[:3])
    name=m.name.split('·')[-1].strip()
    bs=m.node_tree.nodes.get('Principled BSDF')
    emit = float(bs.inputs['Emission Strength'].default_value) if bs else 0
    metal,rough=m.metallic,m.roughness
    alpha=m.diffuse_color[3]
    if cell is not None:
        name='Readout'
        metal,rough,emit=0,.5,0
        color=[1]*3
    elif alpha<1:
        alpha=.105 if name=='polycarbonate' else .24 if name=='smoked lid' or 'Door_Glass' in o.name else .12
        if 'Door_Glass' in o.name: name='door glass'
        color=[.045,.052,.058] if alpha>.15 else [.22,.24,.25]
    elif name in ('display backing','ebony display'):
        name='Display glass'
    elif name in ('lakeside covers','radial diffraction'):
        color=[1]*3
        emit=0
    elif emit < 1:
        # Batch small details by finish. Preserve individual ink colours as linear vertex colours.
        if metal>.57:
            name='Brushed' if rough>.27 else 'Polished'
            metal,rough,emit=(.68,.34,0) if rough>.27 else (.82,.21,0)
        else:
            name='Print' if emit>.08 else 'Matte' if rough>.42 else 'Enamel'
            metal,rough,emit=(.045,.56,.24) if emit>.08 else (.06,.52,0) if rough>.42 else (.16,.33,0)
    materials[name]=dict(name=name,metal=metal,rough=rough,emit=emit,alpha=alpha)
    return name,color

for o in objects:
    parent=anchor(o.parent)
    if o.name in parts:
        mat=axis @ (parent.matrix_world.inverted() @ o.matrix_world if parent else o.matrix_world) @ axis.inverted()
        nodes[o.name]=dict(parent=parent.name if parent else None,matrix=[round(a,8) for row in mat.transposed() for a in row])
        continue
    if o.type not in ('MESH','CURVE','FONT') or o.hide_render:
        continue
    ev=o.evaluated_get(graph)
    mesh=ev.to_mesh()
    mesh.calc_loop_triangles()
    if not mesh.loop_triangles:
        ev.to_mesh_clear()
        continue
    mat=np.array(axis @ parent.matrix_world.inverted() @ ev.matrix_world)
    xyz=np.empty(len(mesh.vertices)*3,dtype=np.float32)
    mesh.vertices.foreach_get('co',xyz)
    xyz=xyz.reshape((-1,3)) @ mat[:3,:3].T + mat[:3,3]
    vertices=np.empty(len(mesh.loops),dtype=np.int32)
    mesh.loops.foreach_get('vertex_index',vertices)
    normals=np.empty(len(vertices)*3,dtype=np.float32)
    mesh.corner_normals.foreach_get('vector',normals)
    normals=normals.reshape((-1,3)) @ np.linalg.inv(mat[:3,:3])
    normals/=np.maximum(1.e-8,np.linalg.norm(normals,axis=1,keepdims=True))
    tri=np.empty(len(mesh.loop_triangles)*3,dtype=np.int32)
    mesh.loop_triangles.foreach_get('loops',tri)
    cell=segment(o)
    name,color=material(o,cell)
    attrib=[xyz[vertices].round(6),normals.round(4),np.tile(color,(len(vertices),1))]
    if cell is not None:
        attrib.append(np.tile([cell,0],(len(vertices),1)))
    elif name=='lakeside covers':
        uv=np.empty(len(vertices)*2,dtype=np.float32)
        mesh.uv_layers.active.data.foreach_get('uv',uv)
        attrib.append(uv.reshape((-1,2)))
    data=np.hstack(attrib).astype('<f4')
    batch=batches.setdefault((parent.name,name),[])
    batch.append((data,tri))
    if cassette and cell==3:
        # Two always-on separator dots made from a shortened centre filament.
        delta=mat[:3,0] * (.08005 - .0629)
        for direction in [-1,1]:
            dot=data.copy()
            dot[:,:3]+=delta+mat[:3,1]*direction*.00246 - .78*np.outer((xyz[vertices]-mat[:3,3])@mat[:3,0],mat[:3,0])
            dot[:,9]=28
            batch.append((dot,tri))
    ev.to_mesh_clear()

primitives=[]
with open(dest+'.bin','wb') as buf:
    for (node,name),meshes in batches.items():
        inds=[]
        offset=0
        for attr,idx in meshes:
            inds.append(idx+offset)
            offset+=len(attr)
        data,remap=np.unique(np.vstack([a for a,_ in meshes]),axis=0,return_inverse=True)
        indices=remap.flatten()[np.concatenate(inds)].astype('<u4')
        primitives.append(dict(node=node,name=name,offset=buf.tell(),count=len(data),stride=data.shape[1],indices=len(indices)))
        buf.write(data.tobytes())
        buf.write(indices.tobytes())
with open(dest+'.json','w') as f:
    json.dump(dict(nodes=nodes,materials=materials,primitives=primitives),f)
print(kind,len(primitives),'batches',sum(p['indices'] for p in primitives)//3,'triangles',list(nodes))
