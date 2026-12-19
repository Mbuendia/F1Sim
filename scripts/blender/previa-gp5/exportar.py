# GP5: los personajes de los estudios, listos para el juego (un .glb por personaje).
# Uso: blender -b -P exportar.py -- <rocketbox> <carpeta de los estudios> <personaje> <salida>
#   personaje: piloto | piloto-chaleco | mecanico | ingeniero | rubia | canoso | camara | medir
# Cada personaje sale con tres piezas sobre el esqueleto de Rocketbox:
#   - «ropa»: todo menos la cabeza (ropa, manos, logos, cascos, micro…), reducida y horneada en una textura propia;
#   - «cara»: la cabeza y el pelo con sus texturas de Rocketbox;
#   - «mascara»: un triángulo suelto con la máscara de colores del equipo (rojo = principal, verde = secundario), que
#     el juego quita de la escena y usa para pintar la ropa de cada equipo.
# Y sus animaciones: las de Rocketbox pasadas a este personaje, con las manos que cogen las cosas (micro, tableta,
# cámara) y los giros de cabeza de la entrevista fijados encima.
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(sys.argv[sys.argv.index('-P') + 1])
sys.path.insert(0, HERE)
A = sys.argv[sys.argv.index('--') + 1:]
RB, S, WHO, DEST = A[0].replace('\\', '/'), A[1].replace('\\', '/'), A[2], A[3].replace('\\', '/')
os.makedirs(DEST, exist_ok=True)
import persona as P
import rb_anim

UP = Vector((0, 0, 1))
NEUTRAL = 0.7
# Lo que pesa cada personaje: triángulos de la ropa, lado de su textura y de la cara.
SPEC = {
    'piloto-chaleco': dict(tris=7000, atlas=1024, head=512),
    # [AV4] El mismo piloto sale en la previa y en el podio (con las animaciones de la ceremonia).
    'piloto': dict(tris=6500, atlas=1024, head=512),
    'ingeniero': dict(tris=6500, atlas=1024, head=512),
    'rubia': dict(tris=5500, atlas=1024, head=512),
    'canoso': dict(tris=5500, atlas=1024, head=512),
    'mecanico': dict(tris=3000, atlas=512, head=256, face=1500),
    'camara': dict(tris=3600, atlas=512, head=256, face=1600),
}
ANIM_M = {'quieto': 'm_idle_neutral_01', 'andar': 'm_walk_neutral', 'hablar': 'm_gestic_talk_relaxed_01', 'mirar': 'm_idle_look_around_01',
          'saludar': 'm_wave_01', 'aplaudir': 'm_claphands_01', 'celebrar': 'm_cheer_01'}
ANIM_F = {'quieto': 'f_idle_neutral_01', 'andar': 'f_walk_neutral', 'hablar': 'm_gestic_talk_relaxed_01', 'mirar': 'm_idle_look_around_01'}
# [AV4] En el podio se saluda menos de 3,4 s y se aplaude hasta que llega tu trofeo (1,8 s como mucho): no hace falta más.
MAX_SEC = {'quieto': 6, 'andar': 4, 'hablar': 8, 'mirar': 8, 'saludar': 4, 'aplaudir': 3, 'celebrar': 6}
KEY_STEP = 3


def close(c, ref, tol=0.02):
    return all(abs(c[i] - ref[i]) < tol for i in range(3))


# ── Medir dónde queda la boca de cada entrevistado (para colocar a quien pregunta) ──

def measure():
    out = {}
    arm_d, body_d = P.open_driver(S + '/piloto-bajado.blend')
    hz_ = arm_d.data.bones['Bip01 Head'].head_local
    m_rest = P.mouth_rest(body_d, (arm_d.matrix_world @ hz_).z)
    P.turn_bone_z(arm_d, (('Neck', 0.55), ('Head', 0.45)), -26)
    out['piloto'] = list(P.follow(arm_d, 'Head', m_rest))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    e = P.Person('ingeniero'); P.tablet(e); e.turn_head(-24); e.finish()
    out['ingeniero'] = list(P.follow(e.arm, 'Head', e.mouth, e.M0))
    json.dump(out, open(S + '/bocas.json', 'w'))
    print('BOCAS', out)


# ── Piezas que siguen a un hueso → mallas con piel, en la postura de reposo ──

def owner_bone(o):
    while o is not None:
        if o.parent_type == 'BONE' and o.parent and o.parent.type == 'ARMATURE':
            return o.parent_bone
        o = o.parent
    return None


def to_skinned(arm, objs):
    """Lo que va colgado de un hueso (cascos, micro, gorra…) pasa a malla con piel: todo su peso en ese hueso."""
    dg = bpy.context.evaluated_depsgraph_get()
    made = []
    for o in objs:
        if o.type not in ('MESH', 'CURVE', 'FONT'): continue
        if any(m.type == 'ARMATURE' for m in o.modifiers): continue
        b = owner_bone(o)
        if b is None: continue
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev)
        if not len(me.polygons): continue
        pb = arm.pose.bones[b]
        T = (arm.matrix_world @ pb.bone.matrix_local) @ (arm.matrix_world @ pb.matrix).inverted() @ ev.matrix_world
        me.transform(T)
        new = bpy.data.objects.new(o.name + '-piel', me); bpy.context.collection.objects.link(new)
        new['decal'] = 1 if (o.type == 'FONT' or o.name.startswith('logo')) else 0
        vg = new.vertex_groups.new(name=b); vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        md = new.modifiers.new('esqueleto', 'ARMATURE'); md.object = arm
        made.append(new)
    for o in objs:
        if o.type in ('MESH', 'CURVE', 'FONT', 'EMPTY') and owner_bone(o) is not None and not any(m.type == 'ARMATURE' for m in o.modifiers):
            bpy.data.objects.remove(o)
    return made


def apply_non_armature(o):
    """Aplica los modificadores que no son el esqueleto (biseles, grosores) y pasa curvas y textos a malla."""
    dg = bpy.context.evaluated_depsgraph_get()
    if o.type != 'MESH':
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        new = bpy.data.objects.new(o.name, me); bpy.context.collection.objects.link(new); new.matrix_world = o.matrix_world
        bpy.data.objects.remove(o); return new
    arms = [m for m in o.modifiers if m.type == 'ARMATURE']
    keep = [(m.name, m.object) for m in arms]
    for m in arms: o.modifiers.remove(m)
    # Con el operador, uno a uno (new_from_object del objeto evaluado, recién quitado el esqueleto, daba una malla
    # vacía: el chaleco y el mono atado a la cintura no llegaban al horneado).
    if o.modifiers and o.data.users > 1: o.data = o.data.copy()
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except RuntimeError: o.modifiers.remove(m)
    for name, ob in keep:
        md = o.modifiers.new(name, 'ARMATURE'); md.object = ob
    return o


# ── Caras escondidas debajo de otra prenda ──

def world_tris(objs):
    dg = bpy.context.evaluated_depsgraph_get(); V, F = [], []
    for o in objs:
        ev = o.evaluated_get(dg); me = ev.to_mesh(); base = len(V)
        V.extend(ev.matrix_world @ v.co for v in me.vertices); F.extend([base + i for i in p.vertices] for p in me.polygons)
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(V, F) if F else None


def cull_hidden(objs, occluders, reach=0.035):
    """Quita las caras que tienen otra prenda justo encima (el cuerpo bajo el mono, la camiseta bajo el chaleco)."""
    removed = 0
    for o in objs:
        others = [x for x in occluders if x is not o]
        tree = world_tris(others)
        if tree is None: continue
        bm = bmesh.new(); bm.from_mesh(o.data); M = o.matrix_world; N = M.to_3x3().inverted().transposed()
        dead = []
        for f in bm.faces:
            c = M @ f.calc_center_median(); n = (N @ f.normal).normalized()
            if n.length < 0.5: continue
            hit = tree.ray_cast(c + n * 0.0015, n, reach)
            if hit[0] is not None: dead.append(f)
        if dead:
            bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); removed += len(dead)
        bm.free()
    return removed


def tri_count(o):
    me = o.data; me.calc_loop_triangles(); return len(me.loop_triangles)


def decimate(o, ratio):
    if ratio >= 0.999: return
    bpy.context.view_layer.objects.active = o
    d = o.modifiers.new('reducir', 'DECIMATE'); d.ratio = max(0.02, ratio); d.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier='reducir', index=0); bpy.ops.object.modifier_apply(modifier='reducir')


# ── Colores del equipo: base neutra y máscara ──

def color_sockets(m):
    if not m or not m.use_nodes: return []
    out = []
    for n in m.node_tree.nodes:
        for s in n.inputs:
            if s.type == 'RGBA' and not s.is_linked: out.append(s)
        if n.type == 'RGB': out.append(n.outputs[0])
    return out


def team_class(m):
    vals = [tuple(s.default_value)[:3] for s in color_sockets(m)]
    return ('P' if any(close(v, P.PRIM) for v in vals) else '') + ('S' if any(close(v, P.SEC) for v in vals) else '')


def set_colors(mats, mode, saved, classes):
    """mode base: el principal y el secundario pasan a gris neutro; mode mascara: principal rojo, secundario verde y
    el resto negro (y lo que no es del equipo, negro entero)."""
    for m in mats:
        for s in color_sockets(m):
            key = (m.name, s.node.name, s.identifier, s.is_output)
            if key not in saved: saved[key] = tuple(s.default_value)
            v = saved[key]; a = v[3] if len(v) > 3 else 1.0
            if mode == 'base':
                if close(v, P.PRIM) or close(v, P.SEC): s.default_value = (NEUTRAL, NEUTRAL, NEUTRAL, a)
                else: s.default_value = v
            else:
                s.default_value = (1, 0, 0, a) if close(v, P.PRIM) else (0, 1, 0, a) if close(v, P.SEC) else (0, 0, 0, a)
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.use_nodes else None
        if not b: continue
        k = (m.name, 'metal')
        if k not in saved: saved[k] = b.inputs['Metallic'].default_value
        b.inputs['Metallic'].default_value = 0.0
        # Lo que no es del equipo: en la máscara, negro aunque lleve textura.
        kl = (m.name, 'link')
        if mode == 'mascara' and not classes[m.name]:
            if b.inputs['Base Color'].is_linked:
                saved[kl] = b.inputs['Base Color'].links[0].from_socket
                m.node_tree.links.remove(b.inputs['Base Color'].links[0])
            b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        elif mode == 'base' and kl in saved:
            m.node_tree.links.new(saved.pop(kl), b.inputs['Base Color'])


def team_materials_of(objs):
    mats = set()
    for o in objs:
        for m in getattr(o.data, 'materials', []):
            if m: mats.add(m)
    return mats


# ── El horneado ──

def bake(low, hi, img, kind):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4; sc.cycles.device = 'CPU'
    sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 0.012; sc.render.bake.max_ray_distance = 0.045
    sc.render.bake.margin = 6; sc.render.bake.use_clear = True
    sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False; sc.render.bake.use_pass_color = True
    nt = low.data.materials[0].node_tree; tx = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); tx.image = img
    nt.nodes.active = tx
    bpy.ops.object.select_all(action='DESELECT')
    for o in hi: o.select_set(True)
    low.select_set(True); bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_selected_to_active=True, cage_extrusion=0.012, max_ray_distance=0.045, margin=6)
    print('HORNEADO', kind, img.size[0])


def image(name, px, alpha=False):
    img = bpy.data.images.new(name, px, px, alpha=alpha); img.colorspace_settings.name = 'sRGB'; return img


# ── Animaciones ──

ARM_BONES = ('Clavicle', 'UpperArm', 'Forearm', 'Hand')


def bones_of(arm, side=None, fingers=False, head=False):
    out = []
    for b in arm.data.bones:
        n = b.name
        if head and n in ('Bip01 Neck', 'Bip01 Head'): out.append(n); continue
        if side is None: continue
        if any(n == 'Bip01 %s %s' % (side, k) for k in ARM_BONES): out.append(n)
        if fingers and n.startswith('Bip01 %s Finger' % side): out.append(n)
    return out


def fingers_of(arm):
    return [b.name for b in arm.data.bones if 'Finger' in b.name]


def clip(arm, name, src, fixed):
    """La animación `src` de Rocketbox en este personaje, con los huesos de `fixed` (nombre → matriz local) quietos."""
    before, objs0 = set(bpy.data.actions), set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath='%s/anim/%s.fbx' % (RB, src))
    src_arm = next(o for o in bpy.data.objects if o not in objs0 and o.type == 'ARMATURE')
    raw, anim_rest = src_arm.animation_data.action, rb_anim.rest_of(src_arm)
    act = rb_anim.retarget(raw, anim_rest, rb_anim.rest_of(arm), MAX_SEC.get(name.split('-')[0], 6) * 30); act.name = name
    for o in [o for o in bpy.data.objects if o not in objs0]: bpy.data.objects.remove(o)
    f0, f1 = act.frame_range
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in list(bag.fcurves):
                    if fc.data_path.startswith('pose.bones') and fc.data_path.split('"')[1] in fixed: bag.fcurves.remove(fc)
                for bone, M in fixed.items():
                    q = M.to_quaternion()
                    for i in range(4):
                        fc = bag.fcurves.new('pose.bones["%s"].rotation_quaternion' % bone, index=i, group_name=bone)
                        fc.keyframe_points.add(2)
                        for k, f in enumerate((f0, f1)):
                            fc.keyframe_points[k].co = (f, q[i]); fc.keyframe_points[k].interpolation = 'LINEAR'
    track = arm.animation_data.nla_tracks.new(); track.name = name
    strip = track.strips.new(name, int(f0), act)
    if act.slots: strip.action_slot = act.slots[0]
    return act


def pose_of(arm, names):
    return {n: arm.pose.bones[n].matrix_basis.copy() for n in names if n in arm.pose.bones}


# ── El personaje entero ──

def build(who):
    """Monta el personaje como en su estudio y devuelve: esqueleto, cuerpo, piezas, poses fijas por animación y datos."""
    extra = {}
    if who in ('piloto', 'piloto-chaleco'):
        arm, body = P.open_driver(S + '/piloto-%s.blend' % ('bajado' if who == 'piloto-chaleco' else 'puesto'))
        for o in list(bpy.data.objects):
            if o.type == 'EMPTY' and o.parent is arm and 'Footsteps' in o.name: bpy.data.objects.remove(o)
        fingers = pose_of(arm, fingers_of(arm))
        base = pose_of(arm, [b.name for b in arm.data.bones])
        P.turn_bone_z(arm, (('Neck', 0.55), ('Head', 0.45)), -26)
        talk = pose_of(arm, bones_of(arm, head=True))
        for n, M in base.items(): arm.pose.bones[n].matrix_basis = M
        bpy.context.view_layer.update()
        clips = {'quieto': ('quieto', fingers), 'andar': ('andar', fingers), 'hablar': ('hablar', fingers),
                 'entrevista': ('quieto', {**fingers, **talk})}
        if who == 'piloto':
            # [AV4] Y en el podio: saluda al subir, aplaude y celebra con el trofeo o la botella en la mano (las pone el juego).
            clips.update({'saludar': ('saludar', fingers), 'aplaudir': ('aplaudir', fingers), 'celebrar': ('celebrar', fingers)})
        return arm, body, ANIM_M, clips, extra
    if who in ('rubia', 'canoso'):
        bocas = json.load(open(S + '/bocas.json'))
        poses = {}
        for target in ('ingeniero', 'piloto'):
            mouth = Vector(bocas[target])
            p = P.place_interviewer(who, mouth, -128, 22, 0.62)
            p.turn_head(14)
            side = 'L' if p.left.dot(mouth - p.bone('Spine2')) > 0 else 'R'
            mic_root, _ = P.hold_mic(p, mouth, side); p.finish()
            if target == 'piloto': p.attach(mic_root, side + ' Hand')
            bpy.context.view_layer.update()
            loc = p.arm.matrix_world.translation
            extra[target] = dict(x=loc.x, y=loc.y, yaw=p.yaw, side=side)
            poses[target] = (p, side, pose_of(p.arm, bones_of(p.arm, side, True, True)))
            if target == 'ingeniero':
                # Solo queda el último (con su micro); del primero, su postura.
                for o in [p.arm] + list(p.arm.children_recursive) + [x for x in bpy.data.objects if x.name.startswith('micro') or (x.parent and x.parent.name.startswith('micro'))]:
                    if o.name in bpy.data.objects: bpy.data.objects.remove(o)
        p, side, _ = poses['piloto']
        arm = p.arm
        grip = pose_of(arm, [b for b in bones_of(arm, side, True) if 'Finger' in b])
        relaxed = pose_of(arm, [b for b in fingers_of(arm) if (' %s ' % side) not in b])
        # Fuera de la entrevista, el micro en la mano y el brazo como en la animación.
        clips = {'quieto': ('quieto', {**relaxed, **grip}), 'andar': ('andar', {**relaxed, **grip}),
                 'entrevista-piloto': ('quieto', {**relaxed, **poses['piloto'][2]}),
                 'entrevista-ingeniero': ('quieto', {**relaxed, **poses['ingeniero'][2]})}
        # Para el juego, en el origen mirando a -y (la entrevista la coloca el juego con `extra`).
        arm.location.x = 0; arm.location.y = 0; arm.rotation_euler.z -= p.yaw; bpy.context.view_layer.update()
        return arm, p.body, ANIM_F if who == 'rubia' else ANIM_M, clips, extra
    p = P.Person(who)
    if who == 'ingeniero': p.attach(P.tablet(p), 'L Hand')
    if who == 'camara': p.attach(P.eng_camera(p), 'R Clavicle')
    p.finish(); bpy.context.view_layer.update()
    arm = p.arm
    hold = []
    if who == 'ingeniero': hold = bones_of(arm, 'L', True)
    if who == 'camara': hold = bones_of(arm, 'L', True) + bones_of(arm, 'R', True)
    fixed = pose_of(arm, fingers_of(arm) + hold)
    clips = {'quieto': ('quieto', fixed), 'andar': ('andar', fixed)}
    if who == 'mecanico': clips['hablar'] = ('hablar', fixed); clips['mirar'] = ('mirar', fixed)
    if who == 'ingeniero':
        p.turn_head(-24); clips['entrevista'] = ('quieto', {**fixed, **pose_of(arm, bones_of(arm, head=True))})
    return arm, p.body, ANIM_M, clips, extra


def export(who):
    spec = SPEC[who]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, body, table, clips, extra = build(who)
    scene_objs = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE', 'FONT', 'EMPTY') and o is not arm]
    to_skinned(arm, scene_objs)
    # Postura de reposo para hornear y exportar (las animaciones ponen la suya).
    for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    parts = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE', 'FONT') and o is not body and any(m.type == 'ARMATURE' for m in getattr(o, 'modifiers', []))]
    parts = [apply_non_armature(o) for o in parts]
    for o in list(bpy.data.objects):
        if o.type in ('CAMERA', 'LIGHT') or (o.type in ('MESH', 'CURVE', 'FONT', 'EMPTY') and o is not body and o not in parts): bpy.data.objects.remove(o)
    body = apply_non_armature(body)

    # La cabeza y el pelo van aparte con sus texturas; el resto del cuerpo se hornea con la ropa.
    mats = body.data.materials
    head_idx = {i for i, m in enumerate(mats) if m and (m.name.split('.')[0].endswith('_head') or 'opacity' in m.name)}
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for p_ in body.data.polygons: p_.select = p_.material_index in head_idx
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    face = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(body.name) and o is not body)
    face.name = 'cara'

    decals = [o for o in parts if o.name.startswith('logo') or o.name.startswith('texto') or o.get('decal')]
    solids = [o for o in parts if o not in decals]
    hi = [body] + solids + decals
    # Copias que se reducen y se hornean; los originales se quedan para el horneado.
    lows = []
    for o in [body] + solids:
        c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); lows.append(c)
    if who.startswith('piloto'):
        # Solo tapan las prendas grandes (no el cuerpo, ni cintas, ribetes o cremalleras).
        cover = [x for x in lows if x.name.split('.')[0] in ('mono', 'camiseta', 'chaleco', 'colgado', 'doblez', 'manga', 'bota', 'cuelga')]
        print('ESCONDIDAS', cull_hidden(lows, cover))
    # El cuerpo de Rocketbox (sin la cabeza) ya es ligero: entero, con sus manos; se reduce lo demás.
    low_body = lows[0]
    # El presupuesto de triángulos, repartido por la raíz del tamaño de cada pieza (las pequeñas, enteras).
    sizes = {o.name: tri_count(o) for o in lows}
    small = sum(n for k, n in sizes.items() if n <= 300 or k == low_body.name)
    big = {k: n for k, n in sizes.items() if n > 300 and k != low_body.name}
    root = sum(math.sqrt(n) for n in big.values()) or 1
    rest = max(500, spec['tris'] - small)
    for o in lows:
        n = sizes[o.name]
        if n <= 300 or o is low_body: continue
        decimate(o, min(n, rest * math.sqrt(n) / root) / n)
    bpy.ops.object.select_all(action='DESELECT')
    for o in lows: o.select_set(True)
    bpy.context.view_layer.objects.active = lows[0]; bpy.ops.object.join(); low = lows[0]; low.name = 'ropa'
    # A escala 1 (el esqueleto de Rocketbox va a 0,01): el margen del horneado se mide en las unidades del objeto.
    mw = low.matrix_world.copy(); low.parent = None; low.matrix_world = mw
    bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for m in list(low.data.materials): pass
    low.data.materials.clear()
    while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name='atlas')
    bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.006, area_weight=0.6, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mat = bpy.data.materials.new('ropa'); mat.use_nodes = True; nt = mat.node_tree; b = P.principled(mat)
    tx = nt.nodes.new('ShaderNodeTexImage'); nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.78
    low.data.materials.append(mat)
    for p_ in low.data.polygons: p_.use_smooth = True

    team_mats = team_materials_of(hi)
    classes = {m.name: team_class(m) for m in team_mats}
    saved = {}
    set_colors(team_mats, 'base', saved, classes)
    atlas = image('%s-ropa' % who, spec['atlas']); bake(low, hi, atlas, 'base')
    set_colors(team_mats, 'mascara', saved, classes)
    mask_hi = image('%s-mascara-hi' % who, spec['atlas']); bake(low, hi, mask_hi, 'mascara')
    set_colors(team_mats, 'base', saved, classes)
    # La máscara, nítida (0 o 1) y pequeña.
    w = spec['atlas']; px = np.empty(w * w * 4, dtype=np.float32); mask_hi.pixels.foreach_get(px); px = px.reshape(w, w, 4)
    px[..., 0] = np.clip(px[..., 0] * 3, 0, 1); px[..., 1] = np.clip(px[..., 1] * 3, 0, 1); px[..., 2] = 0; px[..., 3] = 1
    k = w // 256 if w > 256 else 1
    small = px.reshape(w // k, k, w // k, k, 4).mean(axis=(1, 3))
    mask = image('%s-mascara' % who, w // k); mask.colorspace_settings.name = 'Non-Color'; mask.pixels.foreach_set(small.ravel())
    tx.image = atlas
    team = sorted({c for c in classes.values()} - {''})
    print('EQUIPO', who, team, 'materiales', len(team_mats))

    # La cara: reducida un poco y con texturas pequeñas.
    limit = spec.get('face', 2400)
    if tri_count(face) > limit: decimate(face, limit / tri_count(face))
    for m in face.data.materials:
        for n in (m.node_tree.nodes if m and m.use_nodes else []):
            # La transparencia del pelo, a la mitad: solo recorta el borde de los mechones.
            size = spec['head'] // 2 if n.type == 'TEX_IMAGE' and n.image and 'opacity' in n.image.name.lower() else spec['head']
            if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > size:
                n.image.scale(size, size)
    # El triángulo de la máscara.
    me = bpy.data.meshes.new('mascara'); me.from_pydata([(0, 0, -5), (0.01, 0, -5), (0, 0.01, -5)], [], [(0, 1, 2)])
    me.uv_layers.new(name='UVMap'); mo = bpy.data.objects.new('mascara', me); bpy.context.collection.objects.link(mo)
    mm = bpy.data.materials.new('mascara'); mm.use_nodes = True; nt2 = mm.node_tree; b2 = P.principled(mm)
    t2 = nt2.nodes.new('ShaderNodeTexImage'); t2.image = mask; nt2.links.new(t2.outputs['Color'], b2.inputs['Base Color']); me.materials.append(mm)

    # Fuera los originales: solo quedan esqueleto, ropa, cara y máscara.
    for o in hi:
        if o.name in bpy.data.objects: bpy.data.objects.remove(o)
    for o in (low, face):
        if o.parent is not arm:
            mw = o.matrix_world.copy(); o.parent = arm; o.matrix_world = mw
        if not any(m.type == 'ARMATURE' for m in o.modifiers):
            md = o.modifiers.new('esqueleto', 'ARMATURE'); md.object = arm
    print('TRIANGULOS', who, 'ropa', tri_count(low), 'cara', tri_count(face))

    # Animaciones.
    arm.animation_data_clear(); arm.animation_data_create()
    for name, (src, fixed) in clips.items():
        clip(arm, name, table[src], fixed)
    arm.animation_data.action = None
    for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    path = '%s/%s.glb' % (DEST, who)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=82,
        export_animation_mode='NLA_TRACKS', export_anim_slide_to_zero=True, export_optimize_animation_size=True,
        export_force_sampling=True, export_frame_step=KEY_STEP, export_optimize_animation_keep_anim_armature=True,
        export_skins=True, export_morph=False, export_cameras=False, export_lights=False, export_vertex_color='NONE',
        export_extras=False)
    json.dump({'who': who, 'clips': list(clips), 'team': team, **extra}, open('%s/%s.json' % (DEST, who), 'w'))
    print('EXPORTADO', who, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    if WHO == 'medir': measure()
    else: export(WHO)
