# Estudios GP5: la gente de la parrilla (mecánico, ingeniero de pista, entrevistadores y cámara) y la escena de la entrevista.
# Uso: blender -b -P persona.py -- <rocketbox> <salida> <modo>
#   modo: mecanico | ingeniero | rubia | canoso | camara | entrevista-piloto | entrevista-ingeniero
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(sys.argv[sys.argv.index('-P') + 1])
sys.path.insert(0, HERE)
import rb_anim, manos

A = sys.argv[sys.argv.index('--') + 1:]
RB, OUT, MODE = A[0].replace('\\', '/'), A[1].replace('\\', '/'), A[2]
FONT = 'C:/Windows/Fonts/ariblk.ttf'
UP = Vector((0, 0, 1))


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


PRIM, SEC = lin((0.0, 0.40, 0.34)), lin((0.80, 0.93, 0.16))
WHITE, NAVY, JEANS = lin((0.93, 0.93, 0.92)), lin((0.10, 0.13, 0.24)), lin((0.22, 0.30, 0.45))
CHARCOAL, BLACK, TV_RED = lin((0.16, 0.17, 0.19)), lin((0.06, 0.06, 0.065)), lin((0.80, 0.07, 0.10))


def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def flat(name, color, rough=0.7, sheen=0.0, metal=0.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = principled(m)
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Sheen Weight'].default_value = sheen
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.0
    return m


def catmull(ctrl, n_per=6):
    pts = []; P_ = [ctrl[0]] + list(ctrl) + [ctrl[-1]]
    for i in range(1, len(P_) - 2):
        p0, p1, p2, p3 = P_[i - 1], P_[i], P_[i + 1], P_[i + 2]
        for k in range(n_per):
            t = k / n_per; t2, t3 = t * t, t * t * t
            pts.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    pts.append(ctrl[-1])
    return pts


def resample(pts, step):
    """El camino con puntos cada `step` metros."""
    out = [pts[0]]; acc = 0.0
    for a, b in zip(pts, pts[1:]):
        seg = (b - a).length; t = 0.0
        while acc + seg - t >= step:
            t += step - acc; acc = 0.0; out.append(a.lerp(b, t / seg))
        acc += seg - t
    if (out[-1] - pts[-1]).length > step * 0.3: out.append(pts[-1])
    return out


def bevel(ob, w, segs=3):
    m = ob.modifiers.new('canto', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'
    for p in ob.data.polygons: p.use_smooth = True
    try: ob.data.shade_smooth_by_angle()
    except Exception: pass


ROLES = {
    'mecanico': dict(who='Male_Adult_12', anim='m_idle_neutral_01', top=PRIM, inner=WHITE, bottom=CHARCOAL, shoes=BLACK,
                     headset=True, logos=[('ARAMCORTO', 0.1, 1.37, 0.018, False), ('ARAMCORTO', 0.0, 1.36, 0.05, True), ('KRIPTO.CON', 0.0, 1.22, 0.02, True)]),
    'ingeniero': dict(who='Male_Adult_08', anim='m_idle_neutral_01', top=WHITE, inner=WHITE, bottom=NAVY, shoes=None,
                      headset=True, lanyard=True, belt_radio=True,
                      logos=[('ARAMCORTO', 0.112, 1.405, 0.015, False), ('BOSÉ', -0.112, 1.405, 0.015, False), ('ARAMCORTO', 0.0, 1.38, 0.045, True)], logo_color=PRIM),
    'rubia': dict(who='Female_Adult_04', anim='f_idle_neutral_01', top=NAVY, inner=WHITE, bottom=JEANS, shoes=None,
                  lanyard=True, earpiece=True),
    'canoso': dict(who='Male_Adult_05', anim='m_idle_neutral_01', top=NAVY, inner=WHITE, bottom=CHARCOAL, shoes=None,
                   lanyard=True, earpiece=True),
    'camara': dict(who='Male_Adult_01', anim='m_idle_neutral_01', top=BLACK, inner=BLACK, bottom=None, shoes=None,
                   lanyard=True, logos=[('CIELO', 0.11, 1.40, 0.02, False)], logo_color=WHITE),
}


def load_rgba(img):
    w, h = img.size; px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    return px.reshape(h, w, 4), w, h


def follow(arm, bone, p_rest, M0=None):
    """Un punto medido en reposo (en el mundo, con el esqueleto en M0), llevado a donde lo deja ahora el hueso."""
    pb = arm.pose.bones['Bip01 ' + bone]; M0 = arm.matrix_world if M0 is None else M0
    return arm.matrix_world @ pb.matrix @ pb.bone.matrix_local.inverted() @ M0.inverted() @ p_rest


def mouth_rest(body, head_z):
    P = [body.matrix_world @ v.co for v in body.data.vertices]
    face = [p for p in P if abs(p.x) < 0.012 and head_z - 0.05 < p.z < head_z + 0.06]
    fy = min(p.y for p in face)
    return Vector((0, fy + 0.014, head_z + 0.025))


class Person:
    def __init__(self, role, loc=(0, 0), yaw=0.0):
        self.role = role; self.cfg = ROLES[role]; who = self.cfg['who']; folder = RB + '/' + who
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath='%s/%s.fbx' % (folder, who))
        new = [o for o in bpy.data.objects if o not in before]
        self.arm = next(o for o in new if o.type == 'ARMATURE'); self.arm.animation_data_clear()
        self.M0 = self.arm.matrix_world.copy(); self.yaw = yaw
        self.body = next(o for o in new if o.type == 'MESH')
        self.W = self.body.matrix_world.copy()
        self.folder = folder
        self.hands = manos.Hands(self.arm); self.busy = set()
        self.textures()
        self.recolor()
        bpy.context.view_layer.update()
        self.tree = BVHTree.FromPolygons([self.W @ v.co for v in self.body.data.vertices], [list(p.vertices) for p in self.body.data.polygons])
        self.measure()
        self.extras = []
        for t in self.cfg.get('logos', []): self.logo(*t, color=self.cfg.get('logo_color', WHITE))
        if self.cfg.get('headset'): self.headset()
        if self.cfg.get('earpiece'): self.earpiece()
        if self.cfg.get('lanyard'): self.lanyard()
        if self.cfg.get('belt_radio'): self.belt_radio()
        self.idle()
        self.arm.location = self.arm.location + Vector((loc[0], loc[1], 0)); self.arm.rotation_euler.z += yaw
        bpy.context.view_layer.update()

    def bone(self, n):
        return self.arm.matrix_world @ self.arm.pose.bones['Bip01 ' + n].head

    def rest_bone(self, n):
        return self.arm.matrix_world @ self.arm.data.bones['Bip01 ' + n].head_local

    def textures(self):
        self.img = {}
        for i, m in enumerate(self.body.data.materials):
            kind = m.name.split('.')[0].split('_')[-1]
            t = next((f for f in os.listdir(self.folder) if f.endswith('_%s_color.tga' % kind)), None)
            img = bpy.data.images.load(self.folder + '/' + t, check_existing=False)
            self.img[i] = (img, kind)
            nt = m.node_tree; nt.nodes.clear()
            out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); tx = nt.nodes.new('ShaderNodeTexImage')
            tx.image = img; nt.links.new(tx.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
            b.inputs['Roughness'].default_value = 0.6
            if kind == 'head': b.inputs['Roughness'].default_value = 0.55
            if kind == 'opacity':
                # El pelo: mate (antes brillaba como papel de aluminio).
                nt.links.new(tx.outputs['Alpha'], b.inputs['Alpha'])
                b.inputs['Roughness'].default_value = 0.85; b.inputs['Specular IOR Level'].default_value = 0.15
                try: m.surface_render_method = 'DITHERED'
                except Exception: pass

    def tint_material(self, name, color, img):
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links
        b = principled(m); tx = n.new('ShaderNodeTexImage'); tx.image = img
        bw = n.new('ShaderNodeRGBToBW'); l.new(tx.outputs['Color'], bw.inputs[0])
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'luz_isla'; at.attribute_type = 'GEOMETRY'
        div = n.new('ShaderNodeMath'); div.operation = 'DIVIDE'; l.new(bw.outputs[0], div.inputs[0]); l.new(at.outputs['Fac'], div.inputs[1])
        cl = n.new('ShaderNodeClamp'); cl.inputs['Min'].default_value = 0.5; cl.inputs['Max'].default_value = 1.45; l.new(div.outputs[0], cl.inputs['Value'])
        mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
        mul.inputs[6].default_value = (*color, 1)
        cc = n.new('ShaderNodeCombineColor'); [l.new(cl.outputs[0], cc.inputs[i]) for i in range(3)]
        l.new(cc.outputs[0], mul.inputs[7]); l.new(mul.outputs[2], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.72; b.inputs['Sheen Weight'].default_value = 0.25
        return m

    def recolor(self):
        me = self.body.data; W = self.W
        names = {g.index: g.name for g in self.body.vertex_groups}
        bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.active; dl = bm.verts.layers.deform.active
        bm.faces.ensure_lookup_table()
        parent = list(range(len(bm.faces)))
        def find(a):
            while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
            return a
        for e in bm.edges:
            if len(e.link_faces) != 2: continue
            f1, f2 = e.link_faces
            if f1.material_index != f2.material_index: continue
            if all((next(l[uv].uv for l in f1.loops if l.vert == v) - next(l[uv].uv for l in f2.loops if l.vert == v)).length < 1e-4 for v in e.verts):
                parent[find(f1.index)] = find(f2.index)
        isl = {}
        for f in bm.faces: isl.setdefault(find(f.index), []).append(f)
        pix = {i: load_rgba(img) for i, (img, k) in self.img.items()}
        body_idx = next(i for i, (img, k) in self.img.items() if k == 'body')
        luz = [1.0] * len(bm.faces); slot_of = [None] * len(bm.faces)
        for fs in isl.values():
            if fs[0].material_index != body_idx: continue
            px, w, h = pix[body_idx]; cols = []; bones = {}; P = []
            for f in fs:
                for lo in f.loops:
                    u, v = lo[uv].uv; cols.append(px[min(h - 1, max(0, int(v % 1 * h))), min(w - 1, max(0, int(u % 1 * w))), :3])
                for v in f.verts:
                    d = v[dl]
                    if d:
                        b = names.get(max(d.items(), key=lambda kv: kv[1])[0], '')[6:].replace('L ', '').replace('R ', '')
                        bones[b] = bones.get(b, 0) + 1
                P.append(W @ f.calc_center_median())
            c = np.mean(cols, axis=0); lum = float(c @ np.array([0.2126, 0.7152, 0.0722]))
            dom = max(bones.items(), key=lambda kv: kv[1])[0] if bones else ''
            zmax = max(p.z for p in P); zmean = sum(p.z for p in P) / len(P)
            xm = sum(abs(p.x) for p in P) / len(P); ym = sum(p.y for p in P) / len(P)
            skinlike = c[0] > c[1] > c[2] and c[0] - c[2] > 0.18 and c[0] > 0.45
            if dom.startswith('Hand') or dom.startswith('Finger'): slot = None
            elif zmax < 0.16: slot = 'shoes'
            elif skinlike and dom in ('Calf', 'Forearm', 'Thigh'): slot = None
            elif zmean < 0.97 and dom in ('Thigh', 'Calf', 'Pelvis', 'Foot'): slot = 'bottom'
            elif zmean > 1.25 and xm < 0.05 and ym < -0.02: slot = 'inner'
            else: slot = 'top'
            for f in fs: luz[f.index] = max(0.03, lum); slot_of[f.index] = slot
        bm.free()
        mats = {}
        for slot in ('top', 'inner', 'bottom', 'shoes'):
            col = self.cfg.get(slot)
            if col is None: continue
            mats[slot] = len(me.materials)
            me.materials.append(self.tint_material('%s-%s' % (self.role, slot), col, self.img[body_idx][0]))
        for p in me.polygons:
            s = slot_of[p.index]
            if s in mats: p.material_index = mats[s]
        a = me.attributes.new('luz_isla', 'FLOAT', 'FACE')
        for i, v in enumerate(luz): a.data[i].value = v

    def measure(self):
        """Puntos de la cabeza en reposo: ojos, orejas (las de verdad, no el borde de la cabeza), boca y cuello."""
        me = self.body.data; P = [self.W @ v.co for v in me.vertices]
        self.head = self.rest_bone('Head'); hz = self.head.z
        if 'Bip01 LEye' in self.arm.data.bones:
            self.eyes = [self.rest_bone('LEye'), self.rest_bone('REye')]
        else:
            self.eyes = [Vector((s * 0.032, self.head.y - 0.09, hz + 0.1)) for s in (1, -1)]
        eye = (self.eyes[0] + self.eyes[1]) / 2; self.eye = eye
        head_idx = next(i for i, (img, k) in self.img.items() if k == 'head')
        hv = set()
        for p in me.polygons:
            if p.material_index == head_idx: hv.update(p.vertices)
        HP = [P[i] for i in hv]
        self.ears = []
        for s in (1, -1):
            cand = [p for p in HP if s * p.x > 0.03 and eye.z - 0.075 < p.z < eye.z + 0.015 and eye.y + 0.05 < p.y < eye.y + 0.16]
            cand.sort(key=lambda p: -s * p.x); top = cand[:14] or [Vector((s * 0.085, eye.y + 0.1, eye.z - 0.03))]
            self.ears.append(sum(top, Vector()) / len(top))
        self.crown = max(P, key=lambda p: p.z if abs(p.x) < 0.03 else -9)
        self.mouth = mouth_rest(self.body, hz)
        self.neck = self.rest_bone('Neck'); self.top_z = self.crown.z

    def attach(self, ob, bone):
        bpy.context.view_layer.update(); mw = ob.matrix_world.copy(); ob.parent = self.arm; ob.parent_type = 'BONE'; ob.parent_bone = 'Bip01 ' + bone
        bpy.context.view_layer.update(); ob.matrix_world = mw; self.extras.append(ob)

    def skin(self, ob):
        """Se deforma como el cuerpo (pesos copiados del más cercano)."""
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        dt = ob.modifiers.new('pesos', 'DATA_TRANSFER'); dt.object = self.body; dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
        dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
        bpy.ops.object.datalayout_transfer(modifier='pesos'); bpy.ops.object.modifier_apply(modifier='pesos')
        am = ob.modifiers.new('esqueleto', 'ARMATURE'); am.object = self.arm
        bpy.ops.object.modifier_move_to_index(modifier='esqueleto', index=0); ob.select_set(False)
        ob.parent = self.arm; ob.matrix_parent_inverse = self.arm.matrix_world.inverted(); self.extras.append(ob)

    def on_body(self, x, z, back=False, off=0.004):
        o = Vector((x, 1.0 if back else -1.0, z)); d = Vector((0, -1 if back else 1, 0))
        hit, n, _, _ = self.tree.ray_cast(o, d, 3)
        return (hit + n * off, n) if hit is not None else (None, None)

    def snap(self, p, off):
        loc, n, _, _ = self.tree.find_nearest(p)
        if (p - loc).dot(n) < 0: n = -n
        return loc + n * off, n

    def outer(self, p, off):
        """El punto de la capa de fuera (la chaqueta, no la camiseta de debajo) junto a p, mirando desde fuera en horizontal."""
        d = Vector((p.x - self.neck.x, p.y - self.neck.y, 0))
        if d.length < 1e-4: d = Vector((0, -1, 0))
        d.normalize()
        hit, n, _, _ = self.tree.ray_cast(p + d * 0.35, -d, 0.6)
        if hit is None: return self.snap(p, off)
        if n.dot(d) < 0: n = -n
        return hit + d * off, (n + d).normalized()

    def logo(self, text, x, z, size, back, color=WHITE):
        hit, n = self.on_body(x, z, back, 0.05)
        if hit is None: print('SIN LOGO', text); return
        cu = bpy.data.curves.new('logo', 'FONT'); cu.body = text; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        cu.font = bpy.data.fonts.load(FONT, check_existing=True)
        tmp = bpy.data.objects.new('tmp', cu); bpy.context.collection.objects.link(tmp)
        me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
        ob = bpy.data.objects.new('logo-' + text, me); bpy.context.collection.objects.link(ob)
        ob.rotation_euler = (math.pi / 2, 0, math.pi if back else 0); ob.location = hit
        bpy.context.view_layer.update()
        sw = ob.modifiers.new('pegar', 'SHRINKWRAP'); sw.target = self.body; sw.wrap_method = 'PROJECT'; sw.use_project_z = True
        sw.use_negative_direction = True; sw.use_positive_direction = False; sw.offset = 0.002
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='pegar')
        ob.data.materials.append(flat('logo', color, 0.6)); self.skin(ob)

    # ── Cascos de radio, pinganillo y acreditación ──
    def headset(self):
        """Cascos de radio grandes sobre las orejas (las tapan del todo), diadema acolchada por encima del pelo y micro de varilla."""
        shell = flat('cascos', lin((0.05, 0.05, 0.055)), 0.42); pad = flat('almohadilla', lin((0.025, 0.025, 0.028)), 0.9)
        ring = flat('cascos-equipo', PRIM, 0.5); metal = flat('cascos-metal', lin((0.45, 0.45, 0.47)), 0.3, metal=0.9)
        parts = []; tops = []; ey = (self.ears[0].y + self.ears[1].y) / 2; ez = (self.ears[0].z + self.ears[1].z) / 2
        for s, e in zip((1, -1), self.ears):
            hit = self.tree.ray_cast(Vector((s * 0.5, e.y, e.z)), Vector((-s, 0, 0)), 1.0)[0]
            x0 = max(s * (hit.x if hit is not None else e.x), s * e.x) * s + s * 0.002   # por fuera de la oreja y del pelo
            def oval(r1, r2, depth, x, mat, seg=32):
                bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=1, depth=depth, location=(x, e.y, e.z), rotation=(0, math.pi / 2, 0))
                o = bpy.context.active_object; o.scale = (r2, r1, 1); bpy.ops.object.transform_apply(rotation=True, scale=True)
                o.data.materials.append(mat); bevel(o, 0.004); return o
            bpy.ops.mesh.primitive_torus_add(major_segments=40, minor_segments=12, major_radius=0.038, minor_radius=0.012,
                                             location=(x0 + s * 0.011, e.y, e.z), rotation=(0, math.pi / 2, 0))
            cush = bpy.context.active_object; cush.scale = (1.22, 0.92, 1); bpy.ops.object.transform_apply(rotation=True, scale=True)
            cush.data.materials.append(pad); [setattr(p, 'use_smooth', True) for p in cush.data.polygons]; parts.append(cush)
            parts.append(oval(0.046, 0.058, 0.034, x0 + s * 0.036, shell))
            parts.append(oval(0.034, 0.044, 0.004, x0 + s * 0.054, ring))
            # Horquilla: dos brazos del aro al casco.
            top = Vector((x0 + s * 0.036, e.y, e.z + 0.062)); tops.append(top)
            for dy in (-0.03, 0.03):
                bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.0035, depth=0.03, location=(x0 + s * 0.036, e.y + dy, e.z + 0.052))
                arm_ = bpy.context.active_object; arm_.data.materials.append(metal); parts.append(arm_)
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0035, depth=0.064, location=(x0 + s * 0.036, e.y, e.z + 0.066), rotation=(math.pi / 2, 0, 0))
            yk = bpy.context.active_object; yk.data.materials.append(metal); parts.append(yk)
        # Diadema: arco por encima del pelo (a 1,4 cm), de una horquilla a la otra.
        c0 = Vector((0, ey, ez)); pts = []; nrm = []
        for i in range(25):
            a = math.radians(22) + (math.pi - math.radians(44)) * i / 24
            d = Vector((math.cos(a), 0, math.sin(a)))
            hit = self.tree.ray_cast(c0 + d * 0.5, -d, 0.6)[0]
            if hit is None: continue
            pts.append(hit + d * 0.016); nrm.append(d)
        pts = [tops[0] + Vector((0, 0, 0.004))] + pts + [tops[1] + Vector((0, 0, 0.004))]
        nrm = [Vector((1, 0, 0.3)).normalized()] + nrm + [Vector((-1, 0, 0.3)).normalized()]
        band = self.ribbon(pts, nrm, 0.030, shell, 0.007); parts.append(band)
        inner = self.ribbon(pts[3:-3], nrm[3:-3], 0.024, pad, 0.008); parts.append(inner)
        # Micro de varilla desde el casco izquierdo hasta la comisura.
        e = self.ears[0] + Vector((0.055, -0.02, -0.025))
        m = self.mouth + Vector((0.028, -0.012, -0.004))
        parts.append(self.tube([e, e + Vector((0.005, -0.06, -0.02)), m + Vector((0.02, 0.02, 0.0)), m], 0.0028, shell))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.010, location=m); mb = bpy.context.active_object; mb.scale = (1, 1.3, 1); mb.data.materials.append(pad); parts.append(mb)
        for p in parts: self.attach(p, 'Head')

    def earpiece(self):
        """El pinganillo del periodista: un auricular claro dentro de la oreja derecha y el tubo en espiral hacia el cuello."""
        e = self.ears[1]; clear = flat('pinganillo', lin((0.85, 0.82, 0.78)), 0.3)
        bud_at = e + Vector((0.004, -0.014, -0.006))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0065, location=bud_at); bud = bpy.context.active_object; bud.data.materials.append(clear)
        pts = [bud_at, bud_at + Vector((-0.004, 0.014, 0.012)), e + Vector((-0.006, 0.022, 0.0)), e + Vector((-0.002, 0.03, -0.05)),
               e + Vector((0.01, 0.04, -0.10)), e + Vector((0.03, 0.05, -0.14))]
        tube = self.tube(pts, 0.0015, clear)
        self.attach(bud, 'Head'); self.attach(tube, 'Head')

    def lanyard(self):
        """La acreditación: cinta pegada al cuerpo (a 6 mm, siguiendo cuello y pecho), el mosquetón y la tarjeta."""
        team = self.role in ('mecanico', 'ingeniero')
        strap = flat('cinta', SEC if team else TV_RED, 0.6)
        nz = self.neck.z; ztop = nz - 0.25
        ctrl = []
        for x, z in ((0.006, ztop + 0.01), (0.022, ztop + 0.04), (0.04, nz - 0.16), (0.054, nz - 0.09), (0.062, nz - 0.04)):
            h, _ = self.on_body(-x, z, False, 0.0)
            if h is not None: ctrl.append(h)
        for k in range(11):
            a = math.radians(-145 - 250 * k / 10); d = Vector((math.cos(a), math.sin(a), 0))
            front = max(0.0, -math.sin(a))                                   # 1 delante, 0 a los lados y detrás
            z = nz + 0.012 + 0.012 * max(0.0, math.sin(a)) - 0.03 * front
            o = Vector((self.neck.x, self.neck.y, z))
            hit = self.tree.ray_cast(o + d * 0.4, -d, 0.5)[0]
            if hit is not None and (Vector((hit.x, hit.y, 0)) - Vector((o.x, o.y, 0))).length < 0.095: ctrl.append(hit)
        for x, z in ((0.062, nz - 0.04), (0.054, nz - 0.09), (0.04, nz - 0.16), (0.022, ztop + 0.04), (0.006, ztop + 0.01)):
            h, _ = self.on_body(x, z, False, 0.0)
            if h is not None: ctrl.append(h)
        pts = resample(catmull(ctrl, 8), 0.008)
        for _ in range(3):
            pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
            pts = [self.outer(p, 0.0065)[0] for p in pts]
        # Sin dientes: se alisa más y solo se empuja hacia fuera lo que se metería en la ropa.
        def push_out(p):
            q, _ = self.outer(p, 0.0065); d = Vector((p.x - self.neck.x, p.y - self.neck.y, 0))
            if d.length < 1e-4: return q
            d.normalize(); return q if (p - q).dot(d) < 0 else p
        for _ in range(8):
            n_ = len(pts)
            pts = [pts[i] if i < 2 or i > n_ - 3 else (pts[i - 2] + pts[i - 1] * 2 + pts[i] * 2 + pts[i + 1] * 2 + pts[i + 2]) / 8 for i in range(n_)]
            pts = [push_out(p) for p in pts]
        nrm = [self.outer(p, 0.0065)[1] for p in pts]
        self.skin(self.ribbon(pts, nrm, 0.014, strap, 0.0012))
        h, n = self.on_body(0.0, ztop - 0.055, False, 0.0)
        if h is None: return
        h, n = self.outer(h, 0.010); n = (n - UP * n.dot(UP) * 0.6).normalized()
        q = Vector((0, -1, 0)).rotation_difference(n)
        bpy.ops.mesh.primitive_cube_add(size=1, location=h); card = bpy.context.active_object; card.scale = (0.056, 0.0025, 0.086)
        card.rotation_mode = 'QUATERNION'; card.rotation_quaternion = q; bpy.ops.object.transform_apply(rotation=True, scale=True)
        card.data.materials.append(flat('pase', WHITE, 0.35)); bevel(card, 0.002, 2)
        bpy.ops.mesh.primitive_cube_add(size=1, location=h + q @ Vector((0, -0.0015, 0.028))); band = bpy.context.active_object; band.scale = (0.056, 0.001, 0.024)
        band.rotation_mode = 'QUATERNION'; band.rotation_quaternion = q; bpy.ops.object.transform_apply(rotation=True, scale=True)
        band.data.materials.append(flat('pase-banda', PRIM if team else TV_RED, 0.5))
        bpy.ops.mesh.primitive_torus_add(major_radius=0.006, minor_radius=0.0016, location=h + q @ Vector((0, 0, 0.05)), rotation=(0, math.pi / 2, 0))
        clip = bpy.context.active_object; clip.data.materials.append(flat('mosqueton', lin((0.55, 0.55, 0.57)), 0.3, metal=0.9))
        for o in (card, band, clip): self.attach(o, 'Spine2')

    def belt_radio(self):
        at, n = self.on_body(0.14, 0.98, False, 0.02)
        if at is None: return
        bpy.ops.mesh.primitive_cube_add(size=1, location=at); r = bpy.context.active_object; r.scale = (0.03, 0.028, 0.085)
        bpy.ops.object.transform_apply(scale=True); r.data.materials.append(flat('radio', lin((0.04, 0.04, 0.045)), 0.5)); bevel(r, 0.004)
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.004, depth=0.07, location=at + Vector((0.008, 0, 0.075))); ant = bpy.context.active_object
        ant.data.materials.append(flat('antena', lin((0.03, 0.03, 0.03)), 0.6))
        self.attach(r, 'Pelvis'); self.attach(ant, 'Pelvis')

    def ribbon(self, pts, nrm, width, mat, thick=0.0015):
        bm = bmesh.new(); L = []; R = []
        for i, (p, n) in enumerate(zip(pts, nrm)):
            tg = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            side = tg.cross(n).normalized() * (width / 2)
            L.append(bm.verts.new(p + side)); R.append(bm.verts.new(p - side))
        for i in range(len(pts) - 1): bm.faces.new((L[i], L[i + 1], R[i + 1], R[i]))
        me = bpy.data.meshes.new('cinta'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('cinta', me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
        s = ob.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
        for p in me.polygons: p.use_smooth = True
        return ob

    def tube(self, pts, radius, mat):
        cu = bpy.data.curves.new('tubo', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 3
        sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
        for k, p in enumerate(pts): sp.points[k].co = (*p, 1)
        sp.use_endpoint_u = True; sp.order_u = 3
        tmp = bpy.data.objects.new('tmp', cu); bpy.context.collection.objects.link(tmp)
        me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
        ob = bpy.data.objects.new('tubo', me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
        for p in me.polygons: p.use_smooth = True
        return ob

    # ── Postura ──
    def idle(self):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=RB + '/anim/%s.fbx' % self.cfg['anim'])
        src = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
        act = rb_anim.retarget(src.animation_data.action, rb_anim.rest_of(src), rb_anim.rest_of(self.arm))
        for o in [o for o in bpy.data.objects if o not in before]: bpy.data.objects.remove(o)
        self.arm.animation_data_create(); self.arm.animation_data.action = act
        if act.slots: self.arm.animation_data.action_slot = act.slots[0]
        bpy.context.scene.frame_set(40)
        basis = {pb.name: pb.matrix_basis.copy() for pb in self.arm.pose.bones}
        self.arm.animation_data.action = None
        for pb in self.arm.pose.bones: pb.matrix_basis = basis[pb.name]
        bpy.context.view_layer.update()

    def aim(self, bone, child, target_dir):
        pb = self.arm.pose.bones['Bip01 ' + bone]; bpy.context.view_layer.update()
        M = self.arm.matrix_world @ pb.matrix; head = M.translation.copy()
        cur = (self.bone(child) - head).normalized()
        R = cur.rotation_difference(target_dir.normalized()).to_matrix().to_4x4()
        pb.matrix = self.arm.matrix_world.inverted() @ (Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ M)
        bpy.context.view_layer.update()

    def reach(self, side, target, pole):
        """IK de dos huesos: la muñeca a `target`, con el codo hacia `pole`."""
        S = self.bone(side + ' UpperArm'); E0 = self.bone(side + ' Forearm'); H0 = self.bone(side + ' Hand')
        L1, L2 = (E0 - S).length, (H0 - E0).length
        d = min((target - S).length, L1 + L2 - 1e-3); dr = (target - S).normalized()
        a = (L1 * L1 + d * d - L2 * L2) / (2 * d); h = math.sqrt(max(0.0, L1 * L1 - a * a))
        p = (pole - dr * pole.dot(dr)).normalized()
        E = S + dr * a + p * h
        self.aim(side + ' UpperArm', side + ' Forearm', E - S)
        self.aim(side + ' Forearm', side + ' Hand', S + dr * d - E)

    def hold(self, s, G, Aax, d_hint, pole, grip='puno'):
        """El puño de la mano s rodea un mango de eje Aax que pasa por G (los dedos de verdad alrededor)."""
        H = self.hands; _, d, a, p = H.frame(s); chir = 1 if a.dot(d.cross(p)) > 0 else -1
        a_t = Aax.normalized(); d_t = (d_hint - a_t * d_hint.dot(a_t)).normalized(); p_t = (a_t.cross(d_t)) * chir
        wrist = G - d_t * 0.07 - p_t * 0.03
        for it in range(4):
            self.reach(s, wrist, pole); H.orient(s, d_t, p_t)
            if it == 0: H.pose(s, grip)
            fc, _ = H.fist_center(s); wrist = wrist + (G - fc)
        self.busy.add(s)
        return H.fist_center(s)

    def place(self, s, wrist, d_t, p_t, pole, grip, amount=1.0):
        """La mano abierta o medio cerrada en un sitio, con los nudillos hacia d_t y la palma hacia p_t."""
        for it in range(3):
            self.reach(s, wrist, pole); self.hands.orient(s, d_t, p_t)
        self.hands.pose(s, grip, amount); self.busy.add(s)

    def finish(self):
        for s in ('L', 'R'):
            if s not in self.busy: self.hands.pose(s, 'relajada')

    def turn_head(self, deg, share=0.55):
        """Gira cuello y cabeza alrededor de la vertical (positivo: hacia su izquierda)."""
        for b, k in (('Neck', share), ('Head', 1 - share)):
            pb = self.arm.pose.bones['Bip01 ' + b]; bpy.context.view_layer.update()
            M = self.arm.matrix_world @ pb.matrix; h = M.translation.copy()
            R = Matrix.Rotation(math.radians(deg * k), 4, 'Z')
            pb.matrix = self.arm.matrix_world.inverted() @ (Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ M)
        bpy.context.view_layer.update()

    def rel(self, v):
        """Un desplazamiento en el marco de la persona (x a su izquierda, -y hacia delante)."""
        return Matrix.Rotation(self.yaw, 3, 'Z') @ Vector(v)

    @property
    def fwd(self):
        return self.rel((0, -1, 0))

    @property
    def left(self):
        return self.rel((1, 0, 0))


def ground_and_light(sc):
    sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('cielo'); sc.world = w; w.use_nodes = True
    sky = w.node_tree.nodes.new('ShaderNodeTexSky'); bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    w.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.35
    sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35)); sun.data.energy = 4.5; sun.data.angle = math.radians(1.5)
    bpy.ops.mesh.primitive_plane_add(size=60); fl = bpy.context.active_object; fl.data.materials.append(flat('asfalto', lin((0.22, 0.22, 0.23)), 0.9))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    return cam


def shot(cam, name, at, look, lens, wpx, hpx):
    sc = bpy.context.scene
    cam.location = at; cam.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = wpx, hpx
    sc.render.filepath = '%s/%s.png' % (OUT, name); bpy.ops.render.render(write_still=True)


def text_on(root, body, size, loc, rot, color=WHITE):
    cu = bpy.data.curves.new('canal', 'FONT'); cu.body = body; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.extrude = 0.0004
    t = bpy.data.objects.new('canal', cu); bpy.context.collection.objects.link(t); t.data.materials.append(flat('canal-letra', color, 0.5))
    t.location = loc; t.rotation_euler = rot; t.parent = root
    return t


def mic(base, ax):
    """Micro de mano: mango negro que se estrecha con anillos de goma, el cubo de la cadena (parodia: CIELO, con cantos
    redondeados), un aro de metal y la rejilla esférica de malla."""
    root = bpy.data.objects.new('micro', None); bpy.context.collection.objects.link(root)
    root.location = base; root.rotation_mode = 'QUATERNION'; root.rotation_quaternion = UP.rotation_difference(ax)
    dark = flat('micro-mango', lin((0.035, 0.035, 0.04)), 0.45); rub = flat('micro-goma', lin((0.02, 0.02, 0.02)), 0.9)
    metal = flat('micro-aro', lin((0.6, 0.6, 0.62)), 0.25, metal=1.0)
    def put(o, mat): o.data.materials.append(mat); o.parent = root; [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.0135, radius2=0.0175, depth=0.17, location=(0, 0, 0.085)); put(bpy.context.active_object, dark)
    for z in (0.03, 0.045, 0.06):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.0143 + z * 0.02, minor_radius=0.0014, location=(0, 0, z)); put(bpy.context.active_object, rub)
    bpy.ops.mesh.primitive_cube_add(size=0.056, location=(0, 0, 0.135)); cube = put(bpy.context.active_object, flat('cubo-tele', TV_RED, 0.4)); bevel(cube, 0.006, 4)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.021, depth=0.012, location=(0, 0, 0.172)); put(bpy.context.active_object, metal)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.027, location=(0, 0, 0.192)); g = bpy.context.active_object
    gm = bpy.data.materials.new('rejilla'); gm.use_nodes = True; nt = gm.node_tree; b = principled(gm)
    b.inputs['Base Color'].default_value = (*lin((0.42, 0.42, 0.44)), 1); b.inputs['Metallic'].default_value = 0.9; b.inputs['Roughness'].default_value = 0.4
    tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'DIAGONAL'
    wv.inputs['Scale'].default_value = 160; nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
    w2 = nt.nodes.new('ShaderNodeTexWave'); w2.wave_type = 'BANDS'; w2.bands_direction = 'Z'; w2.inputs['Scale'].default_value = 160
    nt.links.new(tc.outputs['Object'], w2.inputs['Vector'])
    mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MINIMUM'; nt.links.new(wv.outputs['Fac'], mx.inputs[0]); nt.links.new(w2.outputs['Fac'], mx.inputs[1])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.0008
    nt.links.new(mx.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    put(g, gm)
    for k in range(4):
        ang = k * math.pi / 2
        text_on(root, 'CIELO', 0.0115, (0.0284 * math.sin(ang), -0.0284 * math.cos(ang), 0.135), (math.pi / 2, 0, ang))
    return root


def hold_mic(p, mouth, side='R'):
    """El periodista coge el micro como en las fotos: puño en el mango, codo abajo y la rejilla bajo la barbilla del otro."""
    chest = p.bone('Spine2'); hz = mouth - chest; hz.z = 0; hz.normalize()
    head = mouth - hz * 0.10 + Vector((0, 0, -0.07))
    Aax = (UP * math.cos(math.radians(34)) + hz * math.sin(math.radians(34))).normalized()
    G = head - Aax * 0.125
    inward = p.left if side == 'R' else -p.left
    fc, ax = p.hold(side, G, Aax, inward * 0.75 + hz * 0.25, p.rel((-0.5 if side == 'R' else 0.5, 0.5, -1.0)))
    return mic(fc - ax * 0.065, ax), fc


def tablet(p):
    """Tableta del ingeniero apoyada en la palma izquierda, delante del pecho y de cara a él, con el pulgar por encima del canto."""
    fwd, left = p.fwd, p.left
    chest = p.bone('Spine2')
    wrist = chest + fwd * 0.20 + left * 0.10 + Vector((0, 0, -0.22))
    d_t = (fwd * 0.55 - left * 0.8).normalized()
    p.place('L', wrist, d_t, UP, p.rel((0.7, 0.3, -1)), 'asa', 0.45)
    hand, d, a, pn = p.hands.frame('L')
    n = (UP * math.cos(math.radians(38)) - fwd * math.sin(math.radians(38))).normalized()
    u = (fwd - n * fwd.dot(n)).normalized(); r = u.cross(n)
    at = hand + d * 0.05 + pn * 0.016 + n * 0.006 - left * 0.04 + u * 0.03
    root = bpy.data.objects.new('tableta', None); bpy.context.collection.objects.link(root); root.location = at
    root.rotation_mode = 'QUATERNION'; root.rotation_quaternion = Matrix((r, u, n)).transposed().to_quaternion()
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); b = bpy.context.active_object; b.scale = (0.25, 0.18, 0.009)
    bpy.ops.object.transform_apply(scale=True); b.parent = root; b.data.materials.append(flat('tableta', lin((0.05, 0.05, 0.06)), 0.35)); bevel(b, 0.006, 3)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0.0047)); s = bpy.context.active_object; s.scale = (0.228, 0.158, 1); s.parent = root
    sm = bpy.data.materials.new('pantalla'); sm.use_nodes = True; nt = sm.node_tree; b_ = principled(sm)
    b_.inputs['Base Color'].default_value = (0.01, 0.012, 0.02, 1); b_.inputs['Roughness'].default_value = 0.15
    tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Y'
    wv.wave_profile = 'SAW'; wv.inputs['Scale'].default_value = 9; nt.links.new(tc.outputs['UV'], wv.inputs['Vector'])
    rp = nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 0.86; rp.color_ramp.elements[0].color = (*lin((0.04, 0.09, 0.16)), 1)
    rp.color_ramp.elements[1].position = 0.9; rp.color_ramp.elements[1].color = (*lin((0.55, 0.75, 0.95)), 1)
    nt.links.new(wv.outputs['Fac'], rp.inputs['Fac']); nt.links.new(rp.outputs['Color'], b_.inputs['Emission Color']); b_.inputs['Emission Strength'].default_value = 1.2
    s.data.materials.append(sm)
    # Funda de goma de equipo por detrás.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -0.006)); c = bpy.context.active_object; c.scale = (0.258, 0.188, 0.006)
    bpy.ops.object.transform_apply(scale=True); c.parent = root; c.data.materials.append(flat('funda', PRIM, 0.8)); bevel(c, 0.008, 3)
    return root


def eng_camera(p):
    """Cámara ENG de hombro de verdad: cuerpo con cantos redondos, almohadilla sobre el hombro derecho, objetivo zoom con
    parasol, empuñadura del zoom a la derecha del objetivo, visor a la izquierda delante del ojo derecho, asa con micro
    de cañón y batería detrás. La mano derecha en la empuñadura y la izquierda en el anillo de enfoque."""
    fwd, left = p.fwd, p.left
    sh = p.bone('R Clavicle').lerp(p.bone('R UpperArm'), 0.75)
    eye = follow(p.arm, 'Head', p.eyes[1], p.M0)
    body_c = sh + UP * 0.115 + fwd * 0.02 - left * 0.0
    yaw = math.atan2(fwd.y, fwd.x)
    root = bpy.data.objects.new('camara', None); bpy.context.collection.objects.link(root); root.location = body_c
    root.rotation_euler = (0, 0, yaw + math.pi / 2)     # local: -y hacia delante, x a la izquierda de quien la lleva, z arriba
    L = lambda v: Vector(v)
    dark = flat('camara', lin((0.07, 0.07, 0.08)), 0.42); grey = flat('camara-gris', lin((0.30, 0.30, 0.32)), 0.4, metal=0.4)
    rubber = flat('camara-goma', lin((0.03, 0.03, 0.03)), 0.85); glass = flat('cristal', lin((0.02, 0.03, 0.05)), 0.05, metal=0.3)
    def box(size, loc, mat, bev=0.01):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); o = bpy.context.active_object; o.scale = size
        bpy.ops.object.transform_apply(scale=True); o.location = loc; o.data.materials.append(mat); o.parent = root
        if bev: bevel(o, bev)
        return o
    def cyl(r, d, loc, mat, r2=None, verts=40):
        if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
        else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=d, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.active_object; o.location = loc; o.data.materials.append(mat); o.parent = root
        [setattr(pl, 'use_smooth', True) for pl in o.data.polygons]; return o
    box((0.12, 0.34, 0.19), (0, 0.02, 0), dark, 0.018)                               # cuerpo
    box((0.10, 0.20, 0.035), (0, 0.06, -0.11), rubber, 0.012)                          # almohadilla del hombro
    box((0.13, 0.09, 0.15), (0, 0.235, -0.005), grey, 0.012)                           # batería
    cyl(0.046, 0.05, (0, -0.175, 0.0), dark)                                           # montura
    cyl(0.044, 0.20, (0, -0.30, 0.0), dark)                                            # objetivo
    for y in (-0.23, -0.27, -0.35):
        bpy.ops.mesh.primitive_torus_add(major_segments=40, minor_segments=8, major_radius=0.045, minor_radius=0.0035, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.active_object; o.location = (0, y, 0); o.data.materials.append(rubber); o.parent = root
    hood = cyl(0.052, 0.07, (0, -0.435, 0.0), dark, r2=0.07, verts=4); hood.rotation_euler.y = math.pi / 4
    sol = hood.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = 0.003
    cyl(0.040, 0.004, (0, -0.402, 0.0), glass)
    box((0.04, 0.12, 0.085), (-0.068, -0.29, -0.012), dark, 0.012)                    # empuñadura del zoom (derecha)
    box((0.006, 0.10, 0.03), (-0.091, -0.29, 0.012), rubber, 0.003)                    # correa de la mano
    box((0.012, 0.02, 0.012), (-0.06, -0.345, 0.03), grey, 0.003)                     # balancín del zoom
    box((0.03, 0.27, 0.025), (0, -0.02, 0.135), dark, 0.008)                           # asa
    for y in (-0.12, 0.08): box((0.025, 0.025, 0.04), (0, y, 0.11), dark, 0.006)
    cyl(0.011, 0.22, (0.03, -0.20, 0.135), dark)                                        # micro de cañón
    cyl(0.017, 0.07, (0.03, -0.32, 0.135), flat('peluche', lin((0.25, 0.25, 0.26)), 1.0, sheen=1.0))
    # Visor: brazo desde el frente-izquierda del cuerpo hasta delante del ojo derecho.
    bpy.context.view_layer.update(); Wi = root.matrix_world.inverted(); e_l = Wi @ eye
    vf_c = e_l + Vector((0.0, -0.085, -0.005))
    box((0.05, 0.10, 0.065), vf_c, dark, 0.012)
    cyl(0.024, 0.045, vf_c + Vector((0, 0.052, 0)), rubber)                            # ocular de goma
    x_in = 0.05; span = max(0.01, vf_c.x - 0.025 - x_in)
    box((span, 0.022, 0.018), (x_in + span / 2, vf_c.y, vf_c.z - 0.01), grey, 0.004)   # brazo del visor
    if vf_c.z - 0.01 > 0.1:
        box((0.02, 0.022, vf_c.z - 0.095), (x_in, vf_c.y, (vf_c.z + 0.085) / 2), grey, 0.004)
    for sx in (1, -1):
        text_on(root, 'CIELO', 0.032, (sx * 0.0605, 0.02, 0.03), (math.pi / 2, 0, sx * math.pi / 2))
    box((0.002, 0.05, 0.012), (0.0605, -0.06, -0.05), flat('piloto-rojo', TV_RED, 0.3, emit=TV_RED), 0)
    bpy.context.view_layer.update()
    M = root.matrix_world
    # Mano derecha en la empuñadura: palma contra ella (hacia el objetivo), nudillos hacia delante y algo abajo.
    grip_w = M @ Vector((-0.068, -0.29, -0.012))
    p.place('R', grip_w - left * 0.04 - fwd * 0.04 + UP * 0.02, (fwd * 0.9 - UP * 0.35).normalized(), left,
            p.rel((-0.8, 0.1, -1)), 'asa', 0.85)
    # Mano izquierda bajo el anillo de enfoque, palma arriba.
    ring_w = M @ Vector((0, -0.27, -0.045))
    p.place('L', ring_w - UP * 0.025 + left * 0.07, (-left * 0.85 + fwd * 0.4).normalized(), UP, p.rel((0.5, 0.3, -1)), 'asa', 0.7)
    return root


def open_driver(path):
    """El piloto tal como sale de mono.py (pose horneada) en el origen, mirando a -y."""
    bpy.ops.wm.open_mainfile(filepath=path)
    for o in list(bpy.data.objects):
        if o.type in ('CAMERA', 'LIGHT') or o.name.startswith('Plane') or o.name in ('suelo', 'asfalto'):
            bpy.data.objects.remove(o)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name)
    return arm, body


def turn_bone_z(arm, names_share, deg):
    for b, k in names_share:
        pb = arm.pose.bones['Bip01 ' + b]; bpy.context.view_layer.update()
        M = arm.matrix_world @ pb.matrix; h = M.translation.copy()
        R = Matrix.Rotation(math.radians(deg * k), 4, 'Z')
        pb.matrix = arm.matrix_world.inverted() @ (Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ M)
    bpy.context.view_layer.update()


def place_interviewer(role, mouth, az_deg, face_deg, dist):
    """Quien pregunta: de pie a `dist` de la boca del entrevistado, en la dirección az, mirando hacia face. Se corre hasta
    que el mango le queda a una distancia cómoda del hombro (codo doblado, no el brazo estirado)."""
    u = Vector((math.cos(math.radians(az_deg)), math.sin(math.radians(az_deg)), 0))
    p = Person(role, (mouth.x + u.x * dist, mouth.y + u.y * dist), math.radians(face_deg + 90))
    for _ in range(4):
        chest = p.bone('Spine2'); hz = mouth - chest; hz.z = 0; hz.normalize()
        G = mouth - hz * 0.10 + Vector((0, 0, -0.07)) - (UP * math.cos(math.radians(34)) + hz * math.sin(math.radians(34))).normalized() * 0.125
        side = 'L' if p.left.dot(mouth - chest) > 0 else 'R'
        S = p.bone(side + ' UpperArm'); flat_d = Vector((G.x - S.x, G.y - S.y, 0)).length
        move = (flat_d - 0.26)
        p.arm.location += Vector((-u.x, -u.y, 0)) * move; bpy.context.view_layer.update()
    return p


def main():
    if MODE in ROLES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        p = Person(MODE); focus = Vector((0, -0.1, 1.45))
        if MODE in ('rubia', 'canoso'):
            # Sola, con el micro como si entrevistara a alguien delante a su derecha (su boca a 1,60 m).
            S_ = p.bone('R UpperArm'); dH = Vector((-0.45, -0.89, 0)).normalized()
            m_, fc = hold_mic(p, Vector((S_.x, S_.y, 1.60)) + dH * 0.43); focus = fc
        if MODE == 'ingeniero':
            t = tablet(p); bpy.context.view_layer.update(); focus = t.matrix_world.translation.copy()
        if MODE == 'camara':
            c = eng_camera(p); bpy.context.view_layer.update(); focus = c.matrix_world.translation.copy()
        p.finish()
        cam = ground_and_light(sc)
        shot(cam, MODE + '-frente', (-1.0, -3.4, 1.15), (0, 0, 0.95), 55, 900, 1300)
        shot(cam, MODE + '-espalda', (1.3, 3.3, 1.2), (0, 0, 0.95), 55, 900, 1300)
        shot(cam, MODE + '-detalle', (-0.4, -1.1, 1.6), (0, 0, 1.5), 70, 900, 900)
        shot(cam, MODE + '-mano', focus + Vector((-0.30, -0.55, 0.10)), focus, 60, 900, 900)
    else:
        # La entrevista. El entrevistado en el origen mirando a -y; quien pregunta a su derecha y por delante, casi de
        # perfil hacia él; los dos abiertos a la cámara de tele, que está en la bisectriz.
        if MODE == 'entrevista-piloto':
            arm_d, body_d = open_driver(OUT + '/piloto-bajado.blend')
            sc = bpy.context.scene
            hz_ = arm_d.data.bones['Bip01 Head'].head_local
            m_rest = mouth_rest(body_d, (arm_d.matrix_world @ hz_).z)
            turn_bone_z(arm_d, (('Neck', 0.55), ('Head', 0.45)), -26)
            mouth = follow(arm_d, 'Head', m_rest); who = 'rubia'
        else:
            bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
            e = Person('ingeniero')
            tablet(e); e.turn_head(-24); e.finish()
            mouth = follow(e.arm, 'Head', e.mouth, e.M0); who = 'canoso'
        p = place_interviewer(who, mouth, -128, 22, 0.62)
        p.turn_head(14)
        side = 'L' if p.left.dot(mouth - p.bone('Spine2')) > 0 else 'R'
        hold_mic(p, mouth, side); p.finish()
        mid = (mouth + p.bone('Head')) / 2
        cam_dir = Vector((math.cos(math.radians(-40)), math.sin(math.radians(-40)), 0))
        cpos = Vector((mid.x, mid.y, 0)) + cam_dir * 2.5
        c = Person('camara', (cpos.x, cpos.y), math.atan2(-cam_dir.y, -cam_dir.x) + math.pi / 2)
        eng_camera(c); c.finish()
        cam = ground_and_light(sc)
        lens_at = c.bone('Head') + c.fwd * 0.55 + c.left * -0.12 + Vector((0, 0, -0.05))
        shot(cam, MODE + '-tele', lens_at, (mid.x, mid.y, mid.z - 0.12), 42, 1280, 720)
        shot(cam, MODE + '-ancho', Vector((cpos.x, cpos.y, 0)) + cam_dir.cross(UP) * 1.8 + cam_dir * 1.4 + Vector((0, 0, 2.0)),
             (mid.x + cam_dir.x * 1.1, mid.y + cam_dir.y * 1.1, 0.95), 30, 1280, 720)
        fc = p.hands.fist_center(side)[0]
        shot(cam, MODE + '-mano', fc + cam_dir * 0.55 + Vector((0, 0, 0.12)), fc + Vector((0, 0, 0.05)), 55, 900, 900)
    print('ESTUDIO HECHO', MODE)


if __name__ == '__main__':
    main()
