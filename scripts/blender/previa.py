# [GP5] Paquete de la previa en la parrilla: personas Rocketbox (Microsoft, licencia MIT) reducidas para el juego, el
# piloto con su mono de carreras y las cosas de la parrilla y de los boxes, modeladas aquí.
# Uso: blender -b -P scripts/blender/previa.py -- <carpeta rocketbox> <carpeta de salida>
#   <carpeta rocketbox>: un personaje por carpeta (FBX y texturas TGA) y anim/ con las animaciones FBX.
# Después: node scripts/build-previa.mjs (comprime las mallas y escribe la atribución en cada archivo).
# Las animaciones se pasan a la postura de reposo de cada personaje (como en la prueba de vídeo de la previa) y sin avance:
# a la persona la mueve el juego.
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:]
RB, OUT = ARGS[0].replace('\\', '/'), ARGS[1].replace('\\', '/')
os.makedirs(OUT, exist_ok=True)

M = {'quieto': 'm_idle_neutral_01', 'andar': 'm_walk_neutral', 'hablar': 'm_gestic_talk_relaxed_01', 'animar': 'm_cheer_01', 'foto': 'm_take_picture', 'aplaudir': 'm_claphands_01'}
F = {'quieto': 'f_idle_neutral_01', 'andar': 'f_walk_neutral', 'hablar': 'm_gestic_talk_relaxed_01', 'animar': 'f_cheer_01', 'foto': 'm_take_picture'}
# archivo: (personaje, animaciones, triángulos, textura del cuerpo, textura de la cara, quitar el pelo)
PEOPLE = {
    'invitado-1': ('Male_Adult_01', M, ['quieto', 'andar', 'foto', 'hablar'], 3600, 256, 256, False),
    'invitado-2': ('Business_Female_01', F, ['quieto', 'andar', 'hablar', 'animar'], 3600, 256, 256, False),
    'invitado-3': ('Female_Adult_04', F, ['quieto', 'andar', 'animar'], 3600, 256, 256, False),
    'invitado-4': ('Female_Adult_07', F, ['quieto', 'andar', 'foto'], 3600, 256, 256, False),
    'invitado-5': ('Female_Party_01', F, ['quieto', 'andar', 'animar'], 3600, 256, 256, False),
    'invitado-6': ('Male_Adult_12', M, ['quieto', 'andar', 'hablar', 'animar'], 3600, 256, 256, False),
    'comentarista-calvo': ('Male_Adult_05', M, ['quieto', 'andar', 'hablar'], 4500, 256, 512, True),
    'comentarista-rubia': ('Female_Adult_01', F, ['quieto', 'andar', 'hablar'], 4500, 256, 512, False),
    'piloto': ('Sports_Male_01', M, ['quieto', 'andar', 'hablar'], 4500, 256, 512, False),
}
# Huesos que no se animan (dedos y punteras): pesan mucho y de lejos no se ven.
SKIP_BONE = ('Finger', 'Toe', 'Nub')
# Fotogramas: se exportan uno de cada tres (las animaciones vienen a 30 por segundo; el juego interpola) y cada
# animación se corta a lo que hace falta (s): en bucle, la previa no ve más.
KEY_STEP = 3
MAX_SEC = {'quieto': 6, 'andar': 4, 'hablar': 8, 'animar': 4, 'foto': 6, 'aplaudir': 4}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_fbx(path):
    objs, acts = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in objs], [a for a in bpy.data.actions if a not in acts]


def rest_of(arm):
    return {b.name: ((b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy()) for b in arm.data.bones}


def retarget(raw, anim_rest, av_rest, max_frames=1e9):
    """La animación pasada a la postura de reposo del personaje, sin avance (de la prueba de vídeo de la previa)."""
    act = raw.copy()
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                curves = {}
                for fc in list(bag.fcurves):
                    if not fc.data_path.startswith('pose.bones'):
                        bag.fcurves.remove(fc); continue
                    bone, prop = fc.data_path.split('"')[1], fc.data_path.rsplit('.', 1)[1]
                    if bone not in av_rest or bone not in anim_rest or any(k in bone for k in SKIP_BONE) or prop == 'scale' or (prop == 'location' and bone != 'Bip01 Pelvis'):
                        bag.fcurves.remove(fc); continue
                    curves.setdefault((bone, prop), {})[fc.array_index] = fc
                for (bone, prop), ch in curves.items():
                    frames = [k.co.x for k in ch[min(ch)].keyframe_points]
                    frames = [f for f in frames if f <= frames[0] + max_frames]
                    a_r, v_r = anim_rest[bone], av_rest[bone]
                    if prop == 'rotation_quaternion':
                        delta = v_r.to_quaternion().inverted() @ a_r.to_quaternion()
                        values = [delta @ Quaternion([ch[i].evaluate(f) for i in range(4)]) for f in frames]
                    else:
                        pos = [a_r.translation + a_r.to_3x3() @ Vector([ch[i].evaluate(f) for i in range(3)]) for f in frames]
                        up = max(range(3), key=lambda i: abs(v_r.translation[i]))
                        n = max(1, len(pos) - 1)
                        first, last = pos[0].copy(), pos[-1].copy()
                        for k, p in enumerate(pos):
                            for i in range(3):
                                if i != up: p[i] = v_r.translation[i] + (p[i] - first[i] - (last[i] - first[i]) * k / n)
                        values = [v_r.to_3x3().inverted() @ (p - v_r.translation) for p in pos]
                    for i, fc in ch.items():
                        kp = fc.keyframe_points
                        if len(kp) != len(frames):
                            kp.clear(); kp.add(len(frames))
                        for k, f in enumerate(frames):
                            kp[k].co = (f, values[k][i]); kp[k].interpolation = 'LINEAR'
                        fc.update()
    return act


def texture(folder, kind, size):
    tex = next((f for f in os.listdir(folder) if f.endswith('_%s_color.tga' % kind)), None)
    if not tex: return None
    img = bpy.data.images.load(folder + '/' + tex, check_existing=False)
    if img.size[0] > size: img.scale(size, size)
    return img


def make_bald(img):
    """Cabeza rapada: el pelo pintado en la cabeza pasa a piel (la barba, las cejas y los ojos se quedan)."""
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    lum = rgb @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    ys, xs = np.mgrid[0:h, 0:w]
    top = (h - 1 - ys) / h            # 0 arriba, 1 abajo, como la imagen
    x = xs / w
    skin_rows = (top > 0.16) & (top < 0.21) & (x > 0.45) & (x < 0.55)
    skin = rgb[skin_rows].mean(axis=0)
    # Pelo: lo que se aparta del color de la piel (o es más oscuro) en la mitad de arriba, fuera del óvalo de la cara
    # (cejas, ojos, orejas y barba se quedan).
    dist = np.linalg.norm(rgb - skin[None, None, :], axis=2)
    darker = lum < float(skin @ np.array([0.3, 0.59, 0.11], dtype=np.float32)) * 0.8
    face = ((x - 0.5) / 0.2) ** 2 + ((top - 0.36) / 0.2) ** 2 < 1
    hair = (top < 0.47) & ((dist > 0.16) | darker) & ~face
    mask = hair.astype(np.float32)
    for _ in range(4):  # bordes suaves
        mask = (mask + np.roll(mask, 1, 0) + np.roll(mask, -1, 0) + np.roll(mask, 1, 1) + np.roll(mask, -1, 1)) / 5
    mask = np.clip(mask * 1.6, 0, 1)
    scalp = (skin * np.array([0.96, 0.92, 0.9], dtype=np.float32))[None, None, :]
    rgb[:] = rgb * (1 - mask[..., None]) + scalp * mask[..., None]
    img.pixels[:] = px.ravel()


SUIT_BONES = ('Spine', 'Pelvis', 'Thigh', 'Calf', 'UpperArm', 'Forearm', 'Clavicle', 'Neck')


def body_faces(body):
    slot = next(i for i, m in enumerate(body.data.materials) if m and m.name.split('.')[0].endswith('_body'))
    return slot, {v for p in body.data.polygons if p.material_index == slot for v in p.vertices}


def close_neckline(body, arm):
    """El mono va cerrado hasta el cuello: la uve de pecho desnudo que trae la malla de la cabeza pasa a ser tela del mono
    (con su color; la textura de piel no se ve) y se alisa e hincha con el resto."""
    slot, _ = body_faces(body)
    head = next((i for i, m in enumerate(body.data.materials) if m and 'head' in m.name.lower()), None)
    if head is None: return 0
    neck_z = (arm.matrix_world @ arm.data.bones['Bip01 Neck'].head_local).z
    world, moved = body.matrix_world, 0
    for p in body.data.polygons:
        if p.material_index == head and (world @ p.center).z < neck_z + 0.01:
            p.material_index = slot; moved += 1
    return moved


def suit_fabric(body):
    """El mono es tela, no piel: el cuerpo (sin manos, pies ni cabeza) se alisa y se hincha 1,5 cm, para que no se marquen
    pecho, pezones ni abdominales."""
    names = {g.index: g.name for g in body.vertex_groups}
    _, verts = body_faces(body)
    tela = body.vertex_groups.new(name='tela')
    for v in body.data.vertices:
        if v.index not in verts: continue
        best = max(v.groups, key=lambda g: g.weight, default=None)
        bone = names.get(best.group, '') if best else ''
        if any(k in bone for k in SUIT_BONES) and 'Hand' not in bone: tela.add([v.index], 1.0, 'REPLACE')
    bpy.context.view_layer.objects.active = body
    smooth = body.modifiers.new('tela_lisa', 'SMOOTH'); smooth.factor = 0.9; smooth.iterations = 14; smooth.vertex_group = 'tela'
    push = body.modifiers.new('tela_holgada', 'DISPLACE'); push.strength = 1.5; push.mid_level = 0; push.vertex_group = 'tela'
    for name in ('tela_holgada', 'tela_lisa'):
        bpy.ops.object.modifier_move_to_index(modifier=name, index=0)
    for name in ('tela_lisa', 'tela_holgada'):
        bpy.ops.object.modifier_apply(modifier=name)


def suit_zones(body, arm):
    """Las zonas del mono, por vértice (el juego las pinta con los colores del equipo): rojo el color principal, verde
    el secundario (los puños; el cuello del mono es aparte), azul blanco; sin color, piel (las manos, sin guantes pintados); y alfa 0,
    las botas negras."""
    names = {g.index: g.name for g in body.vertex_groups}
    bones = arm.data.bones
    world = body.matrix_world
    pelvis_z = (arm.matrix_world @ bones['Bip01 Pelvis'].head_local).z
    hand_r = arm.matrix_world @ bones['Bip01 R Hand'].head_local
    hand_l = arm.matrix_world @ bones['Bip01 L Hand'].head_local
    attr = body.data.color_attributes.new('zona', 'BYTE_COLOR', 'POINT')
    for v in body.data.vertices:
        best = max(v.groups, key=lambda g: g.weight, default=None)
        bone = names.get(best.group, '') if best else ''
        p = world @ v.co
        if any(k in bone for k in ('Hand', 'Finger')): c = (0, 0, 0, 1)
        elif p.z < 0.13 or any(k in bone for k in ('Foot', 'Toe')): c = (1, 0, 0, 0)
        elif 'Forearm' in bone and min((p - hand_r).length, (p - hand_l).length) < 0.07: c = (0, 1, 0, 1)
        # (Sin hombreras del color secundario: con la malla reducida su borde salía dentado, como un roto.)
        # (Tampoco cinturón: mismo borde dentado.)
        else: c = (1, 0, 0, 1)
        attr.data[v.index].color = c
    body.data.color_attributes.active_color = attr
    body.data.attributes.active_color = attr


def suit_details(body, arm):
    """Lo que se modela encima del cuerpo: el cuello del mono y los parches de los patrocinadores (de parodia)."""
    dg = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(body, dg)
    bones = arm.data.bones
    neck = arm.matrix_world @ bones['Bip01 Neck'].head_local
    mats = {}
    def mat(name, color):
        if name not in mats:
            m = bpy.data.materials.new(name); m.use_nodes = True
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*color, 1)
            m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
            mats[name] = m
        return mats[name]
    pieces = []
    def bone_parent(obj, bone):
        # Se une al cuerpo con todo el peso en ese hueso: se mueve con él (colgado del hueso, el exportador lo descoloca).
        group = obj.vertex_groups.new(name=bone)
        group.add(range(len(obj.data.vertices)), 1.0, 'REPLACE')
        pieces.append(obj)
    # Cuello alto del mono.
    bpy.ops.mesh.primitive_torus_add(major_radius=0.074, minor_radius=0.017, major_segments=18, minor_segments=6, location=neck + Vector((0, 0.004, 0.04)))
    collar = bpy.context.active_object; collar.name = 'cuello'; collar.scale = (1.0, 0.92, 1.6)
    collar.data.materials.append(mat('mono_cuello', (0.92, 0.92, 0.9)))
    bone_parent(collar, 'Bip01 Neck')
    # Parches en el pecho y la tripa, pegados al cuerpo (mira hacia −Y).
    spine = arm.matrix_world @ bones['Bip01 Spine2'].head_local
    for name, dx, dz, w, h, color in (('parche-1', 0.07, 0.08, 0.075, 0.035, (0.95, 0.95, 0.95)), ('parche-2', -0.075, 0.08, 0.07, 0.03, (0.95, 0.85, 0.1)), ('parche-3', 0.0, -0.1, 0.13, 0.04, (0.95, 0.95, 0.95))):
        origin = Vector((spine.x + dx, spine.y - 1.0, spine.z + dz))
        # El árbol está en las coordenadas del cuerpo: el rayo entra en ellas y el punto vuelve al mundo.
        to_local = body.matrix_world.inverted()
        hit, normal, _, _ = tree.ray_cast(to_local @ origin, (to_local.to_3x3() @ Vector((0, 1, 0))).normalized())
        if hit is None: continue
        hit, normal = body.matrix_world @ hit, (body.matrix_world.to_3x3() @ normal).normalized()
        bpy.ops.mesh.primitive_plane_add(size=1, location=hit + normal * 0.005)
        p = bpy.context.active_object; p.name = name; p.scale = (w, h, 1)
        p.rotation_euler = normal.to_track_quat('Z', 'Y').to_euler()
        p.data.materials.append(mat('mono_parche_%s' % name, color))
        bone_parent(p, 'Bip01 Spine2')
    bpy.ops.object.select_all(action='DESELECT')
    for o in pieces: o.select_set(True)
    body.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()


def person(out_name, spec):
    who, table, clips, tris, body_px, head_px, bald = spec
    reset()
    folder = '%s/%s' % (RB, who)
    objs, _ = import_fbx('%s/%s.fbx' % (folder, who))
    arm = next(o for o in objs if o.type == 'ARMATURE')
    meshes = [o for o in objs if o.type == 'MESH']
    arm.animation_data_clear()
    # Sin pelo: fuera las mechas con transparencia y el pelo pintado.
    if bald:
        for o in meshes:
            slots = [i for i, m in enumerate(o.data.materials) if m and 'opacity' in m.name]
            if not slots: continue
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in slots], context='FACES')
            bm.to_mesh(o.data); bm.free()
    if out_name == 'piloto':
        print('ESCOTE caras al mono', close_neckline(meshes[0], arm))
        suit_fabric(meshes[0])
    total = 0
    for o in meshes:
        o.data.calc_loop_triangles(); total += len(o.data.loop_triangles)
    ratio = min(1.0, tris / max(1, total))
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        if ratio < 1:
            d = o.modifiers.new('reducir', 'DECIMATE'); d.ratio = ratio
            bpy.ops.object.modifier_move_to_index(modifier='reducir', index=0)
            bpy.ops.object.modifier_apply(modifier='reducir')
        for m in o.data.materials:
            if not m: continue
            kind = m.name.split('_')[-1].split('.')[0]
            img = texture(folder, kind, head_px if kind == 'head' else body_px)
            if img is None: continue
            if bald and kind == 'head': make_bald(img)
            nt = m.node_tree; nt.nodes.clear()
            out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img
            nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
            b.inputs['Roughness'].default_value = 0.6 if kind == 'head' else 0.8
            if kind == 'opacity':
                nt.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'DITHERED'
            m.name = '%s_%s' % (out_name, kind)
    if out_name == 'piloto':
        body = next(o for o in meshes if any(m and m.name.endswith('_body') for m in o.data.materials))
        for m in body.data.materials:
            if m and m.name.endswith('_body'): m.name = 'piloto_mono'
        suit_zones(body, arm)
        suit_details(body, arm)
    # Animaciones pasadas a este personaje, una pista por animación con su nombre del juego.
    av_rest = rest_of(arm)
    arm.animation_data_create()
    for clip in clips:
        before, objs0 = set(bpy.data.actions), set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath='%s/anim/%s.fbx' % (RB, table[clip]))
        src_arm = next(o for o in bpy.data.objects if o not in objs0 and o.type == 'ARMATURE')
        raw, anim_rest = src_arm.animation_data.action, rest_of(src_arm)
        act = retarget(raw, anim_rest, av_rest, MAX_SEC[clip] * 30); act.name = clip
        for o in [o for o in bpy.data.objects if o not in objs0]: bpy.data.objects.remove(o)
        track = arm.animation_data.nla_tracks.new(); track.name = clip
        strip = track.strips.new(clip, int(act.frame_range[0]), act)
        if act.slots: strip.action_slot = act.slots[0]
    arm.animation_data.action = None
    path = '%s/%s.glb' % (OUT, out_name)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_animation_mode='NLA_TRACKS',
        export_anim_slide_to_zero=True, export_optimize_animation_size=True, export_force_sampling=True, export_frame_step=KEY_STEP,
        export_optimize_animation_keep_anim_armature=False, export_skins=True, export_morph=False, export_cameras=False, export_lights=False,
        export_vertex_color='ACTIVE' if out_name == 'piloto' else 'MATERIAL')
    print('PERSONA', out_name, who, 'triangulos', total, '->', int(total * ratio), 'KB', os.path.getsize(path) // 1024)


# ── Las cosas de la parrilla y de los boxes ──

def material(name, color, rough=0.7, metal=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.5
    return m


def part(root, obj, mat):
    obj.data.materials.append(mat); obj.parent = root
    return obj


def cylinder(root, mat, r, depth, loc, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return part(root, bpy.context.active_object, mat)


def box(root, mat, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.scale = size
    return part(root, o, mat)


def empty(name, x):
    root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(root); root.location = (x, 0, 0)
    return root


def grid_things():
    reset()
    dark = material('negro', (0.03, 0.03, 0.035), 0.6)
    metal = material('metal', (0.55, 0.56, 0.58), 0.35, 0.8)
    team = lambda n: material('%s_equipo' % n, (0.8, 0.8, 0.8), 0.55)
    rubber = material('neumatico', (0.04, 0.04, 0.04), 0.9)
    # Manta de la rueda: el eje a lo ancho (Y en Blender), centrada a la altura del buje.
    r = empty('manta', 0)
    cylinder(r, material('manta', (0.09, 0.09, 0.1), 0.95), 0.375, 0.39, (0, 0, 0.34), (math.pi / 2, 0, 0), 24)
    cylinder(r, material('manta_banda', (0.75, 0.05, 0.05), 0.9), 0.38, 0.07, (0, 0, 0.34), (math.pi / 2, 0, 0), 24)
    # Generador con ruedas y asa.
    r = empty('generador', 2)
    box(r, team('generador'), (0.62, 0.42, 0.42), (0, 0, 0.33))
    box(r, dark, (0.5, 0.34, 0.06), (0, 0, 0.57))
    for y in (-0.19, 0.19): cylinder(r, rubber, 0.09, 0.05, (-0.22, y, 0.09), (math.pi / 2, 0, 0), 12)
    box(r, metal, (0.04, 0.42, 0.04), (0.34, 0, 0.62)); box(r, metal, (0.04, 0.04, 0.3), (0.34, 0.19, 0.48)); box(r, metal, (0.04, 0.04, 0.3), (0.34, -0.19, 0.48))
    # Paraguas: palo y tela con el color del equipo.
    r = empty('paraguas', 4)
    cylinder(r, metal, 0.018, 2.0, (0, 0, 1.0), verts=8)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=1.05, radius2=0.03, depth=0.36, location=(0, 0, 2.05))
    part(r, bpy.context.active_object, team('paraguas'))
    # Micro del comentarista (en la mano): mango, rejilla y el cubo con el color de la televisión.
    r = empty('micro', 6)
    cylinder(r, dark, 0.018, 0.2, (0, 0, -0.04), verts=10)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.045, location=(0, 0, 0.095)); part(r, bpy.context.active_object, material('rejilla', (0.07, 0.07, 0.08), 0.9))
    box(r, material('micro_tele', (0.8, 0.04, 0.03), 0.5), (0.085, 0.085, 0.065), (0, 0, 0.015))
    # Carro de herramientas con cajones.
    r = empty('carro', 8)
    box(r, team('carro'), (0.9, 0.5, 0.82), (0, 0, 0.55))
    for i in range(4): box(r, metal, (0.84, 0.02, 0.012), (0, -0.255, 0.28 + i * 0.19))
    box(r, dark, (0.92, 0.52, 0.04), (0, 0, 0.98))
    for x in (-0.38, 0.38):
        for y in (-0.2, 0.2): cylinder(r, rubber, 0.06, 0.04, (x, y, 0.07), (math.pi / 2, 0, 0), 10)
    # Soporte con cuatro ruedas (dos juegos) y sus bandas.
    r = empty('soporte-ruedas', 10)
    for x in (-0.5, 0.5): box(r, metal, (0.04, 0.5, 1.5), (x, 0, 0.75))
    for z in (0.05, 0.78): box(r, metal, (1.04, 0.5, 0.04), (0, 0, z))
    band = material('banda_rueda', (0.9, 0.8, 0.1), 0.6)
    for i, (x, z) in enumerate(((-0.2, 0.42), (0.2, 0.42), (-0.2, 1.15), (0.2, 1.15))):
        cylinder(r, rubber, 0.34, 0.32, (x * 1.0, 0, z), (0, math.pi / 2, 0), 18)
        cylinder(r, band, 0.3, 0.33, (x * 1.0, 0, z), (0, math.pi / 2, 0), 18)
    # Pantalla del box en su pie.
    r = empty('pantalla', 12)
    cylinder(r, metal, 0.03, 1.4, (0, 0, 0.7), verts=8)
    box(r, dark, (0.5, 0.5, 0.04), (0, 0, 0.02))
    box(r, dark, (1.0, 0.07, 0.62), (0, 0, 1.6))
    box(r, material('pantalla_luz', (0.05, 0.12, 0.2), 0.3, emit=(0.12, 0.35, 0.6)), (0.94, 0.01, 0.56), (0, -0.04, 1.6))
    # Figura del público de las gradas (para repetirla cientos de veces): cabeza y cuerpo.
    r = empty('figura-grada', 14)
    box(r, material('grada_ropa', (0.8, 0.8, 0.8), 0.9), (0.36, 0.22, 0.55), (0, 0, 0.3))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11, location=(0, 0, 0.7)); part(r, bpy.context.active_object, material('grada_piel', (0.75, 0.55, 0.42), 0.8))
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            for poly in o.data.polygons: poly.use_smooth = False
    path = '%s/parrilla.glb' % OUT
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_cameras=False, export_lights=False, export_animations=False)
    print('PARRILLA KB', os.path.getsize(path) // 1024)


only = ARGS[2].split(',') if len(ARGS) > 2 else None
for name, spec in PEOPLE.items():
    if only is None or name in only: person(name, spec)
if only is None or 'parrilla' in only: grid_things()
