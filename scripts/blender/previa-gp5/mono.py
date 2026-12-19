# Estudio GP5: el piloto con un mono de verdad (prenda aparte sobre el cuerpo), no el cuerpo pintado.
# Uso: blender -b -P mono.py -- <rocketbox> <salida> [puesto|bajado]
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(sys.argv[sys.argv.index('-P') + 1])
sys.path.insert(0, HERE)
import rb_anim, manos

A = sys.argv[sys.argv.index('--') + 1:]
RB, OUT = A[0].replace('\\', '/'), A[1].replace('\\', '/')
VAR = A[2] if len(A) > 2 else 'puesto'
os.makedirs(OUT, exist_ok=True)


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


PRIM, SEC, WHITE = lin((0.0, 0.40, 0.34)), lin((0.80, 0.93, 0.16)), lin((0.94, 0.94, 0.92))
FONT = 'C:/Windows/Fonts/ariblk.ttf'

bpy.ops.wm.read_factory_settings(use_empty=True)
who = 'Sports_Male_01'; folder = RB + '/' + who
bpy.ops.import_scene.fbx(filepath='%s/%s.fbx' % (folder, who))
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); arm.animation_data_clear()
body = next(o for o in bpy.data.objects if o.type == 'MESH')
W = body.matrix_world.copy(); Wi = W.inverted(); R3 = W.to_3x3()
bone = lambda n: arm.matrix_world @ arm.data.bones['Bip01 ' + n].head_local
HAND = [bone('L Hand'), bone('R Hand')]
NECK_Z, PELVIS_Z = bone('Neck').z, bone('Pelvis').z
BELT_Z = PELVIS_Z + 0.075
JOINTS = [bone('L Forearm'), bone('R Forearm'), bone('L Calf'), bone('R Calf'), bone('L Thigh'), bone('R Thigh')]


# ── Materiales ──
def tex_material(m, kind):
    t = next((f for f in os.listdir(folder) if f.endswith('_%s_color.tga' % kind)), None)
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); i = nt.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(folder + '/' + t, check_existing=True)
    nt.links.new(i.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs['Roughness'].default_value = 0.55
    return b


for m in body.data.materials:
    tex_material(m, m.name.split('_')[-1])


def flat(name, color, rough=0.7, sheen=0.0, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Sheen Weight'].default_value = sheen
    return m


class G:
    """Ayuda para montar nodos de sombreado."""
    def __init__(self, m):
        self.nt = m.node_tree; self.n = self.nt.nodes; self.l = self.nt.links
    def node(self, kind, **kw):
        x = self.n.new(kind)
        for k, v in kw.items(): setattr(x, k, v)
        return x
    def attr(self, name, out='Vector'):
        return self.node('ShaderNodeAttribute', attribute_name=name).outputs[out]
    def sep(self, v):
        s = self.node('ShaderNodeSeparateXYZ'); self.l.new(v, s.inputs[0]); return s.outputs
    def math(self, op, a, b=None, clamp=False):
        x = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: self.l.new(v, x.inputs[i])
        return x.outputs[0]
    def ramp(self, v, a, b, lo=0.0, hi=1.0):
        """smoothstep de v entre a y b, de lo a hi."""
        x = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', clamp=True)
        self.l.new(v, x.inputs['Value']); x.inputs['From Min'].default_value = a; x.inputs['From Max'].default_value = b
        x.inputs['To Min'].default_value = lo; x.inputs['To Max'].default_value = hi
        return x.outputs['Result']
    def mix(self, fac, a, b):
        x = self.node('ShaderNodeMix', data_type='RGBA', clamp_factor=True)
        self.l.new(fac, x.inputs['Factor']) if not isinstance(fac, (int, float)) else None
        for slot, v in ((6, a), (7, b)):
            if isinstance(v, tuple): x.inputs[slot].default_value = (*v, 1)
            else: self.l.new(v, x.inputs[slot])
        return x.outputs[2]


def suit_material(belt_on=True):
    """El tejido del mono: color principal, bandas del secundario (cinturón, puños, costados), la cremallera y las
    arrugas de la tela (relieve) en codos, rodillas, ingles y cintura. Todo en coordenadas de reposo: se puede hornear."""
    m = bpy.data.materials.new('mono'); m.use_nodes = True
    g = G(m); b = g.n['Principled BSDF']
    p = g.sep(g.attr('reposo')); nrm = g.sep(g.attr('nrep'))
    x, y, z = p[0], p[1], p[2]
    belt = g.ramp(g.math('ABSOLUTE', g.math('SUBTRACT', z, BELT_Z)), 0.030, 0.034, 1 if belt_on else 0, 0)
    outer = g.ramp(g.math('MULTIPLY', nrm[0], x), 0.0, 0.004)
    side = g.math('MULTIPLY', g.math('MULTIPLY', g.ramp(g.math('ABSOLUTE', nrm[0]), 0.9, 0.93), outer), g.ramp(z, 1.27, 1.30, 1, 0))
    cuff = g.ramp(g.attr('dmano', 'Fac'), 0.075, 0.08, 1, 0)
    sec = g.math('MAXIMUM', g.math('MAXIMUM', belt, side), cuff)
    zipm = g.math('MULTIPLY', g.ramp(g.math('ABSOLUTE', x), 0.0032, 0.0042, 1, 0), g.math('MULTIPLY', g.ramp(nrm[1], -0.2, -0.4), g.ramp(z, BELT_Z + 0.04, BELT_Z + 0.05)))
    col = g.mix(sec, PRIM, SEC)
    col = g.mix(zipm, col, lin((0.12, 0.12, 0.12)))
    g.l.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.78; b.inputs['Sheen Weight'].default_value = 0.35; b.inputs['Sheen Roughness'].default_value = 0.4
    # Arrugas: ondas deformadas cerca de las articulaciones y la cintura, y ondulación suave en todo el mono.
    wave = g.node('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z', wave_profile='SIN')
    g.l.new(g.attr('reposo'), wave.inputs['Vector']); wave.inputs['Scale'].default_value = 13; wave.inputs['Distortion'].default_value = 4; wave.inputs['Detail'].default_value = 3; wave.inputs['Detail Scale'].default_value = 1.5
    noise = g.node('ShaderNodeTexNoise'); g.l.new(g.attr('reposo'), noise.inputs['Vector']); noise.inputs['Scale'].default_value = 5; noise.inputs['Detail'].default_value = 2
    weave = g.node('ShaderNodeTexNoise'); g.l.new(g.attr('reposo'), weave.inputs['Vector']); weave.inputs['Scale'].default_value = 700
    folds = g.ramp(g.attr('dart', 'Fac'), 0.04, 0.13, 1, 0.0)
    h = g.math('ADD', g.math('MULTIPLY', wave.outputs['Fac'], folds), g.math('MULTIPLY', noise.outputs['Fac'], 0.18))
    h = g.math('ADD', h, g.math('MULTIPLY', weave.outputs['Fac'], 0.02))
    bump = g.node('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.22; bump.inputs['Distance'].default_value = 0.005
    g.l.new(h, bump.inputs['Height']); g.l.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


# ── Clasificar las caras del cuerpo ──
names = {g.index: g.name for g in body.vertex_groups}
def dom(v):
    best = max(v.groups, key=lambda g: g.weight, default=None)
    return names.get(best.group, '') if best else ''
VB = [dom(v) for v in body.data.vertices]
MK = {i: m.name.split('_')[-1] for i, m in enumerate(body.data.materials)}


def kind_of(p):
    bones = [VB[i] for i in p.vertices]
    c = W @ p.center
    if any('Hand' in b or 'Finger' in b for b in bones): return 'mano'
    if MK[p.material_index] == 'head':
        if c.z > NECK_Z + 0.07: return 'cabeza'
        if c.z < NECK_Z - 0.012: return 'camiseta' if VAR == 'bajado' else 'traje'
        return 'ambos'
    if any('Foot' in b or 'Toe' in b for b in bones): return 'pie'
    if min((c - h).length for h in HAND) < 0.035: return 'muneca'
    if VAR == 'bajado':
        if c.z > PELVIS_Z + 0.14: return 'camiseta'
        if c.z > PELVIS_Z + 0.05: return 'cintura'
    return 'traje'
KIND = [kind_of(p) for p in body.data.polygons]


def split(kinds, name):
    c = body.copy(); c.data = body.data.copy(); c.name = name
    bpy.context.collection.objects.link(c)
    bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if KIND[f.index] not in kinds], context='FACES')
    bm.to_mesh(c.data); bm.free()
    c.data.materials.clear()
    return c


if VAR == 'puesto':
    suit = split({'traje', 'ambos'}, 'mono'); shirt = vest = None
else:
    suit = split({'traje', 'cintura'}, 'mono'); shirt = split({'camiseta', 'cintura', 'ambos'}, 'camiseta')
    vest = split({'camiseta', 'cintura'}, 'chaleco')
boots = split({'pie'}, 'botas')
keep = {'cabeza', 'mano', 'muneca', 'ambos'}
bm = bmesh.new(); bm.from_mesh(body.data); bm.faces.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[f for f in bm.faces if KIND[f.index] not in keep], context='FACES')
bm.to_mesh(body.data); bm.free()


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


# Volumen mínimo de cada tramo del mono (medidas de un hombre de 1,80 m con el mono holgado encima):
# (inicio, fin del tramo, y semiejes lateral/fondo al principio, a mitad y al final). Las piernas caen casi rectas.
LIMBS = {
    'Thigh':    ('Thigh', 'Calf', ((0.096, 0.100), (0.088, 0.093), (0.078, 0.083))),
    'Calf':     ('Calf', 'Foot', ((0.078, 0.083), (0.075, 0.081), (0.069, 0.076))),
    'UpperArm': ('UpperArm', 'Forearm', ((0.060, 0.060), (0.057, 0.057), (0.053, 0.053))),
    'Forearm':  ('Forearm', 'Hand', ((0.053, 0.053), (0.049, 0.049), (0.043, 0.043))),
}


def leg_fit(q, b):
    """La pernera: cortes horizontales con centro en la línea cadera-rodilla-tobillo y sección elíptica del perfil;
    arriba se funde con la cadera del cuerpo."""
    side = 'L' if 'L ' in b else 'R'
    hip, knee, ank = bone(side + ' Thigh'), bone(side + ' Calf'), bone(side + ' Foot')
    z = q.z
    if z >= knee.z:
        u = min(1.0, (z - knee.z) / (hip.z - knee.z)); c = knee.lerp(hip, u); prof = LIMBS['Thigh'][2]; s = 1 - u
    else:
        u = max(0.0, (z - ank.z) / (knee.z - ank.z)); c = ank.lerp(knee, u); prof = LIMBS['Calf'][2]; s = 1 - u
    if s < 0.5: k = s / 0.5; ra, rb = prof[0][0] + (prof[1][0] - prof[0][0]) * k, prof[0][1] + (prof[1][1] - prof[0][1]) * k
    else: k = (s - 0.5) / 0.5; ra, rb = prof[1][0] + (prof[2][0] - prof[1][0]) * k, prof[1][1] + (prof[2][1] - prof[1][1]) * k
    r = Vector((q.x - c.x, q.y - c.y, 0.0))
    if r.length < 1e-6: return q
    ang = math.atan2(r.y, r.x)
    R = 1.0 / math.sqrt((math.cos(ang) / ra) ** 2 + (math.sin(ang) / rb) ** 2)
    if z < knee.z: R += 0.0035 * smoothstep(ank.z + 0.13, ank.z + 0.02, z) * math.sin(3 * ang + 40 * z)
    w = smoothstep(hip.z + 0.05, hip.z - 0.07, z)
    if w < 0.999 and R < r.length: return q        # en la cadera solo se ensancha: las nalgas no se meten hacia dentro
    L_ = r.length + w * (R - r.length)
    out = Vector((c.x, c.y, z)) + r * (L_ / r.length)
    out.x = max(out.x, 0.007) if side == 'L' else min(out.x, -0.007)
    return out


def limb_fit(q, b):
    """Empuja hacia fuera lo que quede por dentro del volumen mínimo del tramo (sin tocar lo que ya sobresale)."""
    if 'Thigh' in b or 'Calf' in b: return leg_fit(q, b)
    for key, (b0, b1, prof) in LIMBS.items():
        if (' ' + key) not in b: continue
        side = 'L' if ' L ' in ' ' + b + ' ' or b.startswith('Bip01 L') else 'R'
        a, c = bone(side + ' ' + b0), bone(side + ' ' + b1)
        ax = c - a; L = ax.length; ax = ax / L
        t = max(0.0, min(1.0, (q - a).dot(ax) / L)); ctr = a + ax * (t * L)
        r = q - ctr; r = r - ax * r.dot(ax)
        if r.length < 1e-6: return q
        if t < 0.5: s = t / 0.5; ra, rb = (prof[0][0] + (prof[1][0] - prof[0][0]) * s, prof[0][1] + (prof[1][1] - prof[0][1]) * s)
        else: s = (t - 0.5) / 0.5; ra, rb = (prof[1][0] + (prof[2][0] - prof[1][0]) * s, prof[1][1] + (prof[2][1] - prof[1][1]) * s)
        # Elipse: semieje lateral en x del mundo, fondo en y (las piernas); en los brazos es un círculo.
        lat = Vector((1, 0, 0)) - ax * ax.x; lat.normalize(); dep = ax.cross(lat).normalized()
        cu, cv = r.dot(lat) / r.length, r.dot(dep) / r.length
        R = 1.0 / math.sqrt((cu / ra) ** 2 + (cv / rb) ** 2)
        w = smoothstep(0.0, 0.22, t) if key == 'Thigh' else 1.0
        if key == 'Calf':          # el bajo del pantalón se arruga un poco sobre la bota
            ang = math.atan2(cv, cu); R += 0.0035 * smoothstep(0.55, 0.95, t) * math.sin(3 * ang + 11 * t)
        tgt = R
        new_len = r.length + w * (tgt - r.length)
        q = ctr + r * (new_len / r.length)
        if key == 'Thigh':         # la entrepierna no cruza al otro lado
            q.x = max(q.x, 0.007) if side == 'L' else min(q.x, -0.007)
        return q
    return q


def shape(obj, offset, smooth=(0.8, 16), straight=False, subdiv=0):
    """La prenda: se separa del cuerpo según la zona y se alisa (fuera músculos), con los bordes quietos.
    Con straight, los brazos y las piernas recuperan el volumen que el alisado se come (malla de pocos polígonos)."""
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    inner = [v.index for v in bm.verts if not v.is_boundary]; bm.free()
    vg = obj.vertex_groups.new(name='suave'); vg.add(inner, 1.0, 'REPLACE')
    bpy.context.view_layer.objects.active = obj
    def smooth_now(fac, it):
        mod = obj.modifiers.new('suave', 'SMOOTH'); mod.factor = fac; mod.iterations = it; mod.vertex_group = 'suave'
        bpy.ops.object.modifier_move_to_index(modifier='suave', index=0)
        bpy.ops.object.modifier_apply(modifier='suave')
    smooth_now(*smooth)
    if subdiv:
        sd = obj.modifiers.new('sub', 'SUBSURF'); sd.levels = subdiv; sd.render_levels = subdiv; sd.boundary_smooth = 'PRESERVE_CORNERS'
        bpy.ops.object.modifier_move_to_index(modifier='sub', index=0); bpy.ops.object.modifier_apply(modifier='sub')
        me = obj.data
    nm = {g.index: g.name for g in obj.vertex_groups}
    for v in me.vertices:
        best = max((g for g in v.groups if nm.get(g.group) != 'suave'), key=lambda g: g.weight, default=None)
        p = W @ v.co; n = (R3 @ v.normal).normalized()
        b = nm.get(best.group, '') if best else ''
        v.co = Wi @ (p + n * offset(p, b))
    smooth_now(0.5, 3)
    taubin(obj, 24)
    if straight:
        for v in me.vertices:
            best = max((g for g in v.groups if nm.get(g.group) != 'suave'), key=lambda g: g.weight, default=None)
            b = nm.get(best.group, '') if best else ''
            v.co = Wi @ limb_fit(W @ v.co, b)
        relax_legs(obj, nm)


def taubin(obj, iters=20, lam=0.55, mu=-0.58):
    """Alisado que no encoge (Taubin): deshace las caras dobladas que deja separar la tela de una malla de pocos polígonos."""
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me); fixed = np.array([v.is_boundary for v in bm.verts]); bm.free()
    P = np.array([v.co[:] for v in me.vertices]); n = len(P)
    ed = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(ed.ravel(), minlength=n).astype(np.float64)
    move = (~fixed)[:, None]
    for k in range(iters * 2):
        S_ = np.zeros_like(P); np.add.at(S_, ed[:, 0], P[ed[:, 1]]); np.add.at(S_, ed[:, 1], P[ed[:, 0]])
        L = S_ / np.maximum(deg, 1)[:, None] - P
        P = P + (lam if k % 2 == 0 else mu) * L * move
    for v, p in zip(me.vertices, P): v.co = p


def relax_legs(obj, nm, iters=30):
    """La pernera proyectada hereda los pliegues de la malla original (caras del revés). Se relaja sobre su propia
    superficie: cada vértice va hacia la media de sus vecinos y se vuelve a llevar a la sección elíptica."""
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me); bnd = {v.index for v in bm.verts if v.is_boundary}; bm.free()
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b_ = e.vertices; nb[a].append(b_); nb[b_].append(a)
    P = [W @ v.co for v in me.vertices]; leg = {}
    for v in me.vertices:
        best = max((g for g in v.groups if nm.get(g.group) != 'suave'), key=lambda g: g.weight, default=None)
        b = nm.get(best.group, '') if best else ''
        if ('Thigh' in b or 'Calf' in b) and v.index not in bnd:
            hip = bone(('L' if 'L ' in b else 'R') + ' Thigh')
            if P[v.index].z < hip.z - 0.08: leg[v.index] = b
    for _ in range(iters):
        Q = {}
        for i, b in leg.items():
            avg = sum((P[j] for j in nb[i]), Vector()) / max(1, len(nb[i]))
            Q[i] = limb_fit(P[i] * 0.35 + avg * 0.65, b)
        for i, q in Q.items(): P[i] = q
    for i in leg: me.vertices[i].co = Wi @ P[i]
    print('pernera relajada', len(leg))


def suit_offset(p, b):
    dh = min((p - h).length for h in HAND)
    if 'Forearm' in b: return 0.012 + 0.012 * min(1, max(0, (dh - 0.04) / 0.12))
    if 'UpperArm' in b: return 0.028
    if 'Calf' in b: return 0.020 + 0.016 * min(1, max(0, (p.z - 0.12) / 0.3))
    if 'Thigh' in b: return 0.036
    if 'Pelvis' in b: return 0.040
    if 'Spine' in b: return 0.034 if p.z < 1.30 else 0.028
    if 'Neck' in b or 'Head' in b: return 0.011
    return 0.028


shape(suit, suit_offset, (0.85, 18), straight=True, subdiv=1)
# Los pesos vienen de una malla de pocos polígonos: se suavizan para que la tela no se abolle al posar.
def smooth_weights(ob, iters=14, fac=0.6):
    me = ob.data
    gidx = sorted(g.index for g in ob.vertex_groups if g.name.startswith('Bip01'))
    col = {g: i for i, g in enumerate(gidx)}; n = len(me.vertices)
    Wt = np.zeros((n, len(gidx)), dtype=np.float64)
    for v in me.vertices:
        for g in v.groups:
            if g.group in col: Wt[v.index, col[g.group]] = g.weight
    ed = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(ed.ravel(), minlength=n).astype(np.float64)
    for _ in range(iters):
        S_ = np.zeros_like(Wt); np.add.at(S_, ed[:, 0], Wt[ed[:, 1]]); np.add.at(S_, ed[:, 1], Wt[ed[:, 0]])
        Wt = (1 - fac) * Wt + fac * S_ / np.maximum(deg, 1)[:, None]
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9)
    for gi, g in enumerate(gidx):
        vg = ob.vertex_groups[g]; vg.remove(list(range(n)))
        for i in np.nonzero(Wt[:, gi] > 0.002)[0]: vg.add([int(i)], float(Wt[i, gi]), 'REPLACE')


smooth_weights(suit)


def make_boots(src):
    """Botines de piloto: el cuerpo base va descalzo, así que cada bota es la envolvente del pie (sin dedos), con la
    suela plana y algo de holgura; los pesos se copian del pie original."""
    P = [W @ v.co for v in src.data.vertices]
    out = []
    for s in (1, -1):
        pts = [p for p in P if p.x * s > 0 and p.z < 0.16]
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]
        bmesh.ops.convex_hull(bm, input=vs)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True, smooth=0.6)
        bm.normal_update()
        cx = sum(v.co.x for v in bm.verts) / len(bm.verts); cy = sum(v.co.y for v in bm.verts) / len(bm.verts)
        for v in bm.verts:
            q = v.co + v.normal * 0.003
            q.x = cx + (q.x - cx) * 0.86
            q.z = max(q.z, 0.0)
            if q.z < 0.012: q.z = 0.0                      # suela plana
            v.co = q
        me = bpy.data.meshes.new('bota'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('bota', me); bpy.context.collection.objects.link(ob)
        for p in me.polygons: p.use_smooth = True
        sm = ob.modifiers.new('suave', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 4
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='suave')
        out.append(ob)
    return out


BOOTS = make_boots(boots)
if shirt: shape(shirt, lambda p, b: 0.007, (0.6, 6))
def smin(vals, k=0.012):
    """Mínimo suave (bordes redondeados donde se juntan dos cortes)."""
    m = min(vals)
    return m - k * math.log(sum(math.exp(-(v - m) / k) for v in vals))


def build_vest(shirt_obj):
    """Chaleco de refrigeración como el de las fotos: ajustado al torso, cuello redondo delante y alto detrás, sisas
    amplias, tirantes anchos sobre los hombros y el bajo en la cintura. Se teje como una rejilla de rayos desde dentro
    del pecho hasta la camiseta, y los bordes se recortan con una función suave (sin dientes de sierra)."""
    me = shirt_obj.data
    P = [W @ v.co for v in me.vertices]
    tree = BVHTree.FromPolygons(P, [list(p.vertices) for p in me.polygons])
    band = [p for p in P if abs(p.z - 1.22) < 0.03 and abs(p.x) < 0.12]
    cy = sum(p.y for p in band) / len(band)
    c = Vector((0.0, cy, 1.21))
    SL, SR = bone('L UpperArm'), bone('R UpperArm')
    UL = (bone('L Forearm') - SL).normalized(); UR = (bone('R Forearm') - SR).normalized()
    z_bot = PELVIS_Z + 0.135
    def f(p):
        fr = smoothstep(cy + 0.03, cy - 0.03, p.y)                  # 1 delante, 0 detrás
        ax_, az_, zc = 0.074, 0.040 + 0.075 * fr, NECK_Z + 0.03
        f_neck = (math.sqrt((p.x / ax_) ** 2 + ((p.z - zc) / az_) ** 2) - 1.0) * min(ax_, az_)
        vals = [f_neck, p.z - z_bot, (NECK_Z - 0.006) - p.z]
        for S, U in ((SL, UL), (SR, UR)):
            q = p - S; t = q.dot(U); dist = (q - U * t).length
            vals.append(max(dist - 0.098, -(t + 0.035)))
        return smin(vals)
    NT, NF = 180, 150
    th = [2 * math.pi * j / NT for j in range(NT)]
    ph = [math.radians(-62 + 140 * i / (NF - 1)) for i in range(NF)]
    G_ = [[None] * NT for _ in range(NF)]
    for i, a in enumerate(ph):
        for j, b in enumerate(th):
            d = Vector((math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), math.sin(a)))
            hit, n, _, _ = tree.ray_cast(c, d, 1.0)
            if hit is None: continue
            if n.dot(d) < 0: n = -n
            q = hit + (n + d).normalized() * 0.011
            G_[i][j] = (q, f(q), b)
    bm = bmesh.new(); uvl = []
    cache = {}
    def vert(key, q, u):
        if key not in cache:
            cache[key] = bm.verts.new(q); uvl.append((cache[key], u, q.z))
        return cache[key]
    for i in range(NF - 1):
        for j in range(NT):
            jj = (j + 1) % NT
            corners = [(i, j), (i, jj), (i + 1, jj), (i + 1, j)]
            data = [G_[a][b] for a, b in corners]
            if any(dd is None for dd in data): continue
            if all(dd[1] < 0 for dd in data): continue
            poly = []
            for k in range(4):
                (ia, ja), (ib, jb) = corners[k], corners[(k + 1) % 4]
                qa, fa, ua = data[k]; qb, fb, ub = data[(k + 1) % 4]
                if fa >= 0: poly.append(vert(('v', ia, ja), qa, ua))
                if (fa >= 0) != (fb >= 0):
                    t = fa / (fa - fb); key = ('e',) + tuple(sorted(((ia, ja), (ib, jb))))
                    poly.append(vert(key, qa.lerp(qb, t), ua + (ub - ua) * t if abs(ub - ua) < 1 else ua))
            if len(poly) >= 3 and len(set(poly)) == len(poly):
                try: bm.faces.new(poly)
                except ValueError: pass
    # Solo la pieza mayor y normales hacia fuera.
    bm.faces.ensure_lookup_table(); seen = set(); islands = []
    for f0 in bm.faces:
        if f0.index in seen: continue
        stack = [f0]; isl = []; seen.add(f0.index)
        while stack:
            f1 = stack.pop(); isl.append(f1)
            for e in f1.edges:
                for f2 in e.link_faces:
                    if f2.index not in seen: seen.add(f2.index); stack.append(f2)
        islands.append(isl)
    islands.sort(key=len)
    bmesh.ops.delete(bm, geom=[f_ for isl in islands[:-1] for f_ in isl], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    if sum((f_.normal.dot(f_.calc_center_median() - c)) for f_ in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    # Bordes (para el ribete) antes de dar grosor.
    loops = []
    edges = [e for e in bm.edges if e.is_boundary]
    used = set()
    for e0 in edges:
        if e0.index in used: continue
        chain = [e0.verts[0], e0.verts[1]]; used.add(e0.index)
        while True:
            nxt = [e for e in chain[-1].link_edges if e.is_boundary and e.index not in used]
            if not nxt: break
            used.add(nxt[0].index); chain.append(nxt[0].other_vert(chain[-1]))
        loops.append([v.co.copy() for v in chain])
    me2 = bpy.data.meshes.new('chaleco'); bm.to_mesh(me2)
    bm.free()
    ob = bpy.data.objects.new('chaleco', me2); bpy.context.collection.objects.link(ob)
    for p in me2.polygons: p.use_smooth = True
    at = me2.attributes.new('tela', 'FLOAT_VECTOR', 'POINT')
    for v in me2.vertices:
        a = math.atan2(v.co.y - cy, v.co.x) + math.pi / 2       # 0 en el centro de delante
        a = (a + math.pi) % (2 * math.pi) - math.pi
        at.data[v.index].vector = (a * 0.17, v.co.z, 0.0)
    bm = bmesh.new(); bm.from_mesh(me2)
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me2); bm.free()
    sv = ob.modifiers.new('acolchado', 'SOLIDIFY'); sv.thickness = 0.009; sv.offset = -1; sv.use_rim = True; sv.material_offset_rim = 1
    return ob, loops, cy


if vest:
    bpy.data.objects.remove(vest)
    vest, VEST_LOOPS, VEST_CY = build_vest(shirt)


def waist_cut(obj, z_cut):
    """El mono bajado: corte limpio en la cintura (lo de arriba va enrollado y atado)."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me)
    up = (Wi.to_3x3() @ Vector((0, 0, 1))).normalized()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Wi @ Vector((0, 0, z_cut)), plane_no=up, clear_outer=True)
    pts = [W @ v.co for v in bm.verts if v.is_boundary and abs((W @ v.co).z - z_cut) < 0.004]
    bm.to_mesh(me); bm.free()
    return pts


class Rim:
    def __init__(self, obj, zc):
        me = obj.data
        P = [W @ v.co for v in me.vertices]
        self.tree = BVHTree.FromPolygons(P, [list(p.vertices) for p in me.polygons])
        band = [p for p in P if abs(p.z - zc) < 0.03]
        self.cx = sum(p.x for p in band) / len(band); self.cy = sum(p.y for p in band) / len(band)
    def r(self, a, z):
        d = Vector((math.cos(a), math.sin(a), 0)); o = Vector((self.cx, self.cy, z))
        hit = self.tree.ray_cast(o, d, 1.0)[0]
        return (hit - o).length if hit is not None else 0.16
    def at(self, a, z, d):
        return Vector((self.cx, self.cy, z)) + Vector((math.cos(a), math.sin(a), 0)) * (self.r(a, z) + d)


def fold_down(src, zc, length=0.17):
    """La mitad de arriba del mono, vuelta hacia abajo: una tela que cuelga sobre la cadera (más larga detrás, donde
    queda la espalda), con pliegues verticales y la cremallera abierta por delante. Malla propia, limpia."""
    NA, NS = 120, 12; V = []; F = []
    # Radio de la cadera a cada altura: nunca menos que la cintura (los rayos bajos pueden dar con la cara interna
    # del muslo) y suavizado alrededor para que el bajo no se arrugue.
    def rad_row(z, gap):
        rs = []
        for i in range(NA + 1):
            a = -math.pi / 2 + gap + (2 * math.pi - 2 * gap) * i / NA
            r0 = RIM.r(a, zc); rs.append(max(r0, min(RIM.r(a, z), r0 + 0.035)))
        for _ in range(4): rs = [rs[0]] + [(rs[i - 1] + 2 * rs[i] + rs[i + 1]) / 4 for i in range(1, NA)] + [rs[-1]]
        return rs
    for j in range(NS + 1):
        s = j / NS; gap = 0.16 + 0.30 * s
        for i in range(NA + 1):
            u = i / NA; a = -math.pi / 2 + gap + (2 * math.pi - 2 * gap) * u
            back = 0.5 + 0.5 * math.sin(a)
            L = length * (0.62 + 0.38 * back + 0.06 * math.sin(3 * a + 0.5))
            fold = abs(math.sin(7 * a + 0.9 + 0.6 * math.sin(2 * a))) ** 0.7
            z = zc + 0.004 - L * s
            d = 0.006 + 0.020 * s * s + s * (0.014 * fold + 0.003 * math.sin(13 * a))
            if i == 0: RR = rad_row(z, gap)
            V.append(Wi @ (Vector((RIM.cx, RIM.cy, z)) + Vector((math.cos(a), math.sin(a), 0)) * (RR[i] + d)))
    for j in range(NS):
        for i in range(NA):
            k = j * (NA + 1) + i; F.append((k, k + 1, k + NA + 2, k + NA + 1))
    me = bpy.data.meshes.new('colgado'); me.from_pydata(V, [], F)
    ob = bpy.data.objects.new('colgado', me); ob.matrix_world = W; bpy.context.collection.objects.link(ob)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    c = Wi @ Vector((RIM.cx, RIM.cy, zc - 0.05))
    if sum((f_.normal.dot(f_.calc_center_median() - c)) for f_ in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    for g in src.vertex_groups: ob.vertex_groups.new(name=g.name)
    return ob


def _fold_down_old(src, zc, length=0.17):
    ob = src.copy(); ob.data = src.data.copy(); ob.name = 'colgado'; bpy.context.collection.objects.link(ob)
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    up = (Wi.to_3x3() @ Vector((0, 0, 1))).normalized()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Wi @ Vector((0, 0, zc)), plane_no=-up, clear_outer=True)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Wi @ Vector((0, 0, zc + length)), plane_no=up, clear_outer=True)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs((W @ f.calc_center_median()).x) > 0.2], context='FACES')
    for v in bm.verts:
        p = W @ v.co; s = max(0.0, (p.z - zc) / length)
        a = math.atan2(p.y - RIM.cy, p.x - RIM.cx)
        back = 0.5 + 0.5 * math.sin(a)                         # 1 detrás, 0 delante (el cuerpo mira a -y)
        hem = 0.70 + 0.30 * back + 0.08 * math.sin(3 * a + 0.5)
        zt = zc - (p.z - zc) * 0.95 * hem + 0.004
        fold = abs(math.sin(6 * a + 0.9 + 0.6 * math.sin(2 * a))) ** 0.6
        wob = s * (0.016 * fold + 0.004 * math.sin(13 * a))
        v.co = Wi @ RIM.at(a, zt, 0.006 + 0.022 * s * s + wob)
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.materials.clear()
    return ob


RIM = Rim(suit, PELVIS_Z + 0.115) if VAR == 'bajado' else None
FLAP = fold_down(shirt, PELVIS_Z + 0.115, 0.205) if VAR == 'bajado' else None
WAIST = waist_cut(suit, PELVIS_Z + 0.115) if VAR == 'bajado' else None
FRONT = -math.pi / 2


def gap_of(s):
    """Media abertura (rad) de la cremallera del mono bajado: se abre hacia abajo en lo que cuelga."""
    return 0.16 + 0.30 * s


def open_front():
    """El mono bajado lleva la cremallera abierta: una V en la cintura del pantalón (asoma la camiseta blanca) y las
    dos mitades de arriba cuelgan separadas por delante."""
    zc = PELVIS_Z + 0.115
    for ob, kind in ((suit, 'v'),):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); dead = []
        for f_ in bm.faces:
            c = W @ f_.calc_center_median()
            if kind == 'v':
                if c.y < RIM.cy and zc - 0.08 < c.z < zc + 0.01 and abs(c.x - RIM.cx) < (c.z - (zc - 0.08)) * 0.42: dead.append(f_)
            else:
                a = math.atan2(c.y - RIM.cy, c.x - RIM.cx); da = (a - FRONT + math.pi) % (2 * math.pi) - math.pi
                s = max(0.0, min(1.0, (zc - c.z) / 0.17))
                if abs(da) < gap_of(s): dead.append(f_)
        bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(ob.data); bm.free()


if VAR == 'bajado': open_front()


# El cuello alto del mono: el borde del escote se sube 4 cm pegado al cuello, y arriba asoma el ignífugo blanco.
def collar(obj):
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    top = [e for e in bm.edges if e.is_boundary and all((W @ v.co).z > NECK_Z - 0.12 for v in e.verts)]
    if not top: bm.free(); return
    ctr = sum(((W @ v.co) for e in top for v in e.verts), Vector()) / (2 * len(top))
    up = Wi.to_3x3() @ Vector((0, 0, 1))
    def lift(verts, dz, shrink):
        for v in verts:
            p = W @ v.co
            r = Vector((p.x - ctr.x, p.y - ctr.y, 0))
            q = Vector((ctr.x, ctr.y, 0)) + r * shrink
            v.co = Wi @ Vector((q.x, q.y, p.z + dz))
    res = bmesh.ops.extrude_edge_only(bm, edges=top)
    v1 = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
    f1 = [g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)]
    lift(v1, 0.042, 0.93)
    e1 = [g for g in res['geom'] if isinstance(g, bmesh.types.BMEdge) and g.is_boundary]
    res2 = bmesh.ops.extrude_edge_only(bm, edges=e1)
    v2 = [g for g in res2['geom'] if isinstance(g, bmesh.types.BMVert)]
    f2 = [g for g in res2['geom'] if isinstance(g, bmesh.types.BMFace)]
    lift(v2, -0.012, 0.86)
    for f in f1: f.material_index = 1
    for f in f2: f.material_index = 2
    bm.to_mesh(me); bm.free()


def neck_cut(obj, z_cut):
    """Corte horizontal del cuello del mono (borde limpio) y el ribete blanco del ignífugo asomando por dentro."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me)
    up = (Wi.to_3x3() @ Vector((0, 0, 1))).normalized()
    neck = [g for g in bm.verts[:] + bm.edges[:] + bm.faces[:]]
    bmesh.ops.bisect_plane(bm, geom=neck, plane_co=Wi @ Vector((0, 0, z_cut)), plane_no=up, clear_outer=True)
    top = [e for e in bm.edges if e.is_boundary and (W @ e.verts[0].co).z > z_cut - 0.01 and (W @ e.verts[1].co).z > z_cut - 0.01]
    ctr = sum(((W @ v.co) for e in top for v in e.verts), Vector()) / max(1, 2 * len(top))
    res = bmesh.ops.extrude_edge_only(bm, edges=top)
    for g in res['geom']:
        if isinstance(g, bmesh.types.BMVert):
            p = W @ g.co; r = Vector((p.x - ctr.x, p.y - ctr.y, 0))
            q = Vector((ctr.x, ctr.y, 0)) + r * (1 - 0.007 / max(0.02, r.length))
            g.co = Wi @ Vector((q.x, q.y, p.z + 0.006))
        if isinstance(g, bmesh.types.BMFace): g.material_index = 1
    bm.to_mesh(me); bm.free()


def collar_ring():
    pts = [W @ v.co for v in body.data.vertices if abs((W @ v.co).z - (NECK_Z - 0.005)) < 0.02]
    cx = sum(p.x for p in pts) / len(pts); cy = sum(p.y for p in pts) / len(pts)
    rx = sum(abs(p.x - cx) for p in pts) / len(pts) * 1.45; ry = sum(abs(p.y - cy) for p in pts) / len(pts) * 1.45
    bm = bmesh.new(); N = 32
    def ring(z, grow, k):
        return [bm.verts.new((cx + (rx + grow) * math.cos(2 * math.pi * i / N) * k, cy + (ry + grow) * math.sin(2 * math.pi * i / N) * k, z)) for i in range(N)]
    z0, z1 = NECK_Z - 0.05, NECK_Z + 0.022
    rings = [ring(z0, 0.032, 1), ring(NECK_Z - 0.01, 0.018, 1), ring(z1, 0.014, 1), ring(z1 - 0.004, 0.004, 1)]
    for a, b, mat in ((0, 1, 0), (1, 2, 0), (2, 3, 1)):
        for i in range(N):
            f = bm.faces.new((rings[a][i], rings[a][(i + 1) % N], rings[b][(i + 1) % N], rings[b][i])); f.material_index = mat; f.smooth = True
    me = bpy.data.meshes.new('cuello'); bm.normal_update(); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('cuello', me); bpy.context.collection.objects.link(ob)
    ob.data.materials.append(flat('cuello', PRIM, 0.75, 0.35)); ob.data.materials.append(flat('ignifugo', WHITE, 0.8, 0.4))
    mw = ob.matrix_world.copy(); ob.parent = arm; ob.parent_type = 'BONE'; ob.parent_bone = 'Bip01 Neck'
    bpy.context.view_layer.update(); ob.matrix_world = mw


if VAR == 'puesto':
    suit.data.materials.append(suit_material()); suit.data.materials.append(flat('ignifugo', WHITE, 0.8, 0.4))
    neck_cut(suit, NECK_Z + 0.042)
else:
    suit.data.materials.append(suit_material(belt_on=False))
    neck_cut(shirt, NECK_Z + 0.03)
def boot_material():
    """Cuero negro con la suela de goma gris marcada y una franja del color secundario en el talón."""
    m = bpy.data.materials.new('botas'); m.use_nodes = True; g = G(m); b = g.n['Principled BSDF']
    p = g.sep(g.attr('reposo'))
    sole = g.ramp(p[2], 0.016, 0.019, 1, 0)
    heel = g.math('MULTIPLY', g.ramp(p[1], 0.03, 0.05), g.math('MULTIPLY', g.ramp(p[2], 0.035, 0.04), g.ramp(p[2], 0.065, 0.06)))
    col = g.mix(sole, lin((0.035, 0.035, 0.04)), lin((0.16, 0.16, 0.17)))
    col = g.mix(heel, col, SEC)
    g.l.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.42; b.inputs['Sheen Weight'].default_value = 0.1
    return m


def vest_material():
    """Chaleco de refrigeración: tejido técnico azul casi negro, satinado, con la rejilla de botones de refrigeración."""
    m = bpy.data.materials.new('chaleco'); m.use_nodes = True; g = G(m); b = g.n['Principled BSDF']
    uv = g.sep(g.attr('tela'))
    cell = 0.027
    gx = g.math('SUBTRACT', g.math('FRACT', g.math('DIVIDE', uv[0], cell)), 0.5)
    gy = g.math('SUBTRACT', g.math('FRACT', g.math('DIVIDE', uv[1], cell)), 0.5)
    dist = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', gx, gx), g.math('MULTIPLY', gy, gy)))
    dot = g.ramp(dist, 0.16, 0.11)
    # Costuras verticales de los paneles (a 8 cm del centro) y el canal de los tubos.
    seam = g.ramp(g.math('ABSOLUTE', g.math('SUBTRACT', g.math('ABSOLUTE', uv[0]), 0.085)), 0.0025, 0.0)
    col = g.mix(dot, lin((0.055, 0.06, 0.075)), lin((0.11, 0.115, 0.13)))
    g.l.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55; b.inputs['Sheen Weight'].default_value = 0.3
    h = g.math('SUBTRACT', g.math('MULTIPLY', dot, 0.8), seam)
    bp = g.node('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.45; bp.inputs['Distance'].default_value = 0.002
    g.l.new(h, bp.inputs['Height']); g.l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


for bt in BOOTS:
    bt.data.materials.append(boot_material())
    rp = bt.data.attributes.new('reposo', 'FLOAT_VECTOR', 'POINT')
    for i, v in enumerate(bt.data.vertices): rp.data[i].vector = v.co
if shirt:
    shirt.data.materials.append(flat('ignifugo', WHITE, 0.85, 0.5)); shirt.data.materials.append(flat('ignifugo-borde', lin((0.86, 0.86, 0.84)), 0.85, 0.5))
if vest:
    vest.data.materials.append(vest_material()); vest.data.materials.append(flat('chaleco-canto', lin((0.03, 0.03, 0.035)), 0.5, 0.2))


# Atributos de reposo para el sombreado (posición, normal, distancia a la mano y a las articulaciones).
def rest_attrs(obj):
    me = obj.data
    pos = [W @ v.co for v in me.vertices]; nrm = [(R3 @ v.normal).normalized() for v in me.vertices]
    for name, vals, kind in (('reposo', pos, 'FLOAT_VECTOR'), ('nrep', nrm, 'FLOAT_VECTOR')):
        a = me.attributes.new(name, kind, 'POINT')
        for i, val in enumerate(vals): a.data[i].vector = val
    dm = me.attributes.new('dmano', 'FLOAT', 'POINT'); da = me.attributes.new('dart', 'FLOAT', 'POINT')
    for i, p in enumerate(pos):
        dm.data[i].value = min((p - h).length for h in HAND)
        da.data[i].value = min(min((p - j).length for j in JOINTS), abs(p.z - (PELVIS_Z + 0.12)) * 1.6)


rest_attrs(suit)


def skin_like(ob, src):
    """La pieza se deforma con la prenda: copia sus pesos de hueso y lleva el mismo esqueleto."""
    mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
    for m in list(ob.modifiers):
        if m.type == 'ARMATURE': ob.modifiers.remove(m)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    dt = ob.modifiers.new('pesos', 'DATA_TRANSFER'); dt.object = src; dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    bpy.ops.object.datalayout_transfer(modifier='pesos')
    bpy.ops.object.modifier_apply(modifier='pesos')
    for g in list(ob.vertex_groups):
        if g.name == 'suave': ob.vertex_groups.remove(g)
    am = ob.modifiers.new('esqueleto', 'ARMATURE'); am.object = arm
    bpy.ops.object.modifier_move_to_index(modifier='esqueleto', index=0)
    ob.select_set(False)


# ── Logos de parodia: texto blanco pegado a la tela ──
def raycast_tree(obj):
    me = obj.data
    return BVHTree.FromPolygons([W @ v.co for v in me.vertices], [list(p.vertices) for p in me.polygons])


TREE = raycast_tree(suit)


def logo(text, x, z, size, back=False, color=WHITE, bone_name='Spine2', target=None, tree=None):
    o = Vector((x, 1.0 if back else -1.0, z)); d = Vector((0, -1 if back else 1, 0))
    hit, n, _, _ = (tree or TREE).ray_cast(o, d, 3)
    if hit is None: print('SIN LOGO', text); return None
    cu = bpy.data.curves.new('logo', 'FONT'); cu.body = text; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    tmp = bpy.data.objects.new('tmp', cu); bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp)
    ob = bpy.data.objects.new('logo-' + text, me); bpy.context.collection.objects.link(ob)
    ob.rotation_euler = (math.pi / 2, 0, math.pi if back else 0)
    ob.location = hit + n * 0.05
    bpy.context.view_layer.update()
    sw = ob.modifiers.new('pegar', 'SHRINKWRAP'); sw.target = target or suit; sw.wrap_method = 'PROJECT'; sw.use_project_z = True; sw.use_negative_direction = True; sw.use_positive_direction = False; sw.offset = 0.0025
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='pegar')
    ob.data.materials.append(flat('logo', color, 0.6, 0.2))
    if target is None:
        skin_like(ob, suit)
    else:
        mw = ob.matrix_world.copy()
        ob.parent = arm; ob.parent_type = 'BONE'; ob.parent_bone = 'Bip01 ' + bone_name
        bpy.context.view_layer.update(); ob.matrix_world = mw
    return ob


if VAR == 'puesto':
    logo('ARAMCORTO', 0.0, 1.235, 0.050)
    logo('KRIPTO.CON', 0.075, 1.375, 0.018)
    logo('BOSÉ', -0.085, 1.375, 0.026)
    logo('PIRULÍ', 0.0, BELT_Z, 0.026, color=PRIM, bone_name='Pelvis')
    logo('ARAMCORTO', 0.0, 1.32, 0.050, back=True)
    logo('MASTERCARTA', 0.0, 1.17, 0.022, back=True)
    logo('ROLAX', 0.098, 0.68, 0.016, bone_name='L Thigh')
    logo('ROLAX', -0.098, 0.68, 0.016, bone_name='R Thigh')
else:
    logo('ROLAX', 0.098, 0.68, 0.016, bone_name='L Thigh')
    logo('ROLAX', -0.098, 0.68, 0.016, bone_name='R Thigh')


def epaulette(side):
    """Hombrera del reglamento: una tira sobre el hombro, de rayos verticales sobre la tela (sin proyecciones sueltas)."""
    NX, NY = 9, 3; grid = []
    for i in range(NX):
        row = []
        for j in range(NY):
            x = side * (0.085 + 0.105 * i / (NX - 1)); y = -0.022 + 0.044 * j / (NY - 1)
            hit, n, _, _ = TREE.ray_cast(Vector((x, y, 2.0)), Vector((0, 0, -1)), 3)
            row.append(hit + n * 0.003 if hit is not None and hit.z > 1.33 else None)
        grid.append(row)
    bm = bmesh.new(); V = [[bm.verts.new(p) if p is not None else None for p in row] for row in grid]
    for i in range(NX - 1):
        for j in range(NY - 1):
            q = (V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1])
            if all(q): bm.faces.new(q)
    me = bpy.data.meshes.new('hombrera'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('hombrera', me); bpy.context.collection.objects.link(ob)
    s = ob.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = 0.004
    ob.data.materials.append(flat('hombrera', SEC, 0.7, 0.3))
    skin_like(ob, suit)

if VAR == 'puesto':
    epaulette(1); epaulette(-1)

# ── Gorra del equipo ──
def cap():
    """Gorra de equipo a la medida de la cabeza (AV4, 19/12/2026; antes, media esfera y una tabla plana). La copa sigue la
    cabeza medida un poco por fuera, con el frontal algo más alto como las gorras de equipo; la banda va a media frente y
    baja un poco por detrás; la visera sale del mismo borde de la copa (sin huecos), con la curva hacia los lados."""
    pts = [W @ v.co for v in body.data.vertices]
    top = max(p.z for p in pts)
    band = top - 0.095                       # a media frente: las cejas quedan unos 3 cm más abajo
    head = [p for p in pts if p.z > band - 0.004 and abs(p.x) < 0.2 and abs(p.y) < 0.25]
    xs = [p.x for p in head]; ys = [p.y for p in head]
    xc, yc = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    OFF = 0.008                              # el pelo y la tela
    A, BF, BB = (max(xs) - min(xs)) / 2 + OFF, yc - min(ys) + OFF, max(ys) - yc + OFF   # ancho, frente (-y), nuca
    H, TILT, P = top - band + 0.008, 0.014, 2.15                                         # alto, caída de atrás, forma
    NR, NS = 14, 48

    def crown(psi, th):
        """Punto de la copa: `psi` de la banda (0) a lo alto (pi/2), `th` alrededor (0 delante)."""
        e = 2 / P; rf = math.cos(psi) ** e; hf = math.sin(psi) ** e
        zb = band - TILT * (1 - math.cos(th)) / 2
        b = BF if math.cos(th) > 0 else BB
        lift = 0.008 * max(0.0, math.cos(th)) ** 2 * math.sin(2 * psi)   # el frontal, armado y algo adelantado
        return Vector((xc + A * rf * math.sin(th), yc - (b * rf + lift) * math.cos(th), zb + (band + H - zb) * hf))

    bm = bmesh.new()
    rings = [[bm.verts.new(crown(math.pi / 2 * i / NR, 2 * math.pi * j / NS)) for j in range(NS)] for i in range(NR)]
    apex = bm.verts.new(Vector((xc, yc + 0.006, band + H)))
    for i in range(NR - 1):
        for j in range(NS):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % NS], rings[i + 1][(j + 1) % NS], rings[i + 1][j]))
    for j in range(NS): bm.faces.new((rings[-1][j], rings[-1][(j + 1) % NS], apex))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('gorra'); bm.to_mesh(me); bm.free()
    dome = bpy.data.objects.new('gorra', me); bpy.context.collection.objects.link(dome)
    if me.polygons[0].normal.dot(me.polygons[0].center - Vector((xc, yc, band))) < 0: me.flip_normals()
    for p in me.polygons: p.use_smooth = True
    dome.data.materials.append(flat('gorra', PRIM, 0.7, 0.4))
    sol = dome.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = 0.004; sol.offset = -1

    # La visera: su borde de dentro es el de la copa por delante; sale hacia delante y un poco a los lados, en forma de D,
    # algo caída y curvada (los lados, más bajos).
    TM, NV, NK, DEPTH = math.radians(74), 24, 6, 0.072
    bm = bmesh.new(); grid = []
    for j in range(NV + 1):
        th = -TM + 2 * TM * j / NV
        inner = crown(0.0, th) + Vector((0, 0, -0.002))
        nx, ny = math.sin(th) / A, -math.cos(th) / BF
        out = Vector((0.45 * nx / math.hypot(nx, ny), 0.45 * ny / math.hypot(nx, ny) - 0.55, 0)).normalized()
        d = DEPTH * max(0.0, math.cos(th / TM * math.pi / 2)) ** 0.55
        row = []
        for k in range(NK + 1):
            t = k / NK
            p = inner + out * d * t
            p.z -= d * t * math.tan(math.radians(9)) + math.sin(th) ** 2 * 0.03 * t
            row.append(bm.verts.new(p))
        grid.append(row)
    for j in range(NV):
        for k in range(NK):
            bm.faces.new((grid[j][k], grid[j + 1][k], grid[j + 1][k + 1], grid[j][k + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('visera'); bm.to_mesh(me); bm.free()
    vis = bpy.data.objects.new('visera', me); bpy.context.collection.objects.link(vis)
    if me.polygons[len(me.polygons) // 2].normal.z < 0: me.flip_normals()
    for p in me.polygons: p.use_smooth = True
    vis.data.materials.append(flat('visera', PRIM, 0.6, 0.3))
    s2 = vis.modifiers.new('grosor', 'SOLIDIFY'); s2.thickness = 0.004; s2.offset = -1
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.007, location=(xc, yc + 0.006, band + H - 0.001))
    but = bpy.context.active_object; but.name = 'boton'; but.data.materials.append(flat('boton', SEC, 0.6))
    bpy.ops.object.shade_smooth()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get(); ev = dome.evaluated_get(dg); me = ev.to_mesh()
    t = BVHTree.FromPolygons([dome.matrix_world @ v.co for v in me.vertices], [list(p.vertices) for p in me.polygons]); ev.to_mesh_clear()
    logo('ARAMCORTO', xc, band + 0.04, 0.017, color=WHITE, bone_name='Head', target=dome, tree=t)
    parts = [dome, vis, but]
    for o in parts:
        mw = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = 'Bip01 Head'
        bpy.context.view_layer.update(); o.matrix_world = mw
    print('GORRA', 'ancho', round(2 * A, 3), 'frente', round(BF, 3), 'nuca', round(BB, 3), 'alto', round(H, 3))
    return parts


cap()

# ── Mono bajado: la parte de arriba enrollada en la cintura, las mangas atadas delante y el chaleco ──
def tube(name, pts, radius, mat, closed=False, radii=None):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 5
    sp = cu.splines.new('NURBS' if not closed else 'POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts):
        sp.points[k].co = (*p, 1)
        if radii: sp.points[k].radius = radii[k]
    if closed: sp.use_cyclic_u = True
    else: sp.use_endpoint_u = True; sp.order_u = 3
    tmp = bpy.data.objects.new('tmp', cu); bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp)
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def catmull(ctrl, n_per=6):
    """Curva suave que pasa por los puntos de control."""
    pts = []
    P_ = [ctrl[0]] + list(ctrl) + [ctrl[-1]]
    for i in range(1, len(P_) - 2):
        p0, p1, p2, p3 = P_[i - 1], P_[i], P_[i + 1], P_[i + 2]
        for k in range(n_per):
            t = k / n_per; t2, t3 = t * t, t * t * t
            pts.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    pts.append(ctrl[-1])
    return pts


def flat_tube(name, pts, thin_dirs, half_w, half_t, mat, segs=16, cap=True):
    """Tela aplastada a lo largo de un camino: sección elíptica (ancha half_w, fina half_t en la dirección thin_dirs).
    half_w puede ser una lista (una por punto) para dar arrugas."""
    bm = bmesh.new(); rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = thin_dirs[i] - t * thin_dirs[i].dot(t); n.normalize(); b = t.cross(n).normalized()
        hw = half_w[i] if isinstance(half_w, (list, tuple)) else half_w
        ht = half_t[i] if isinstance(half_t, (list, tuple)) else half_t
        rings.append([bm.verts.new(p + n * (ht * math.cos(2 * math.pi * k / segs)) + b * (hw * math.sin(2 * math.pi * k / segs))) for k in range(segs)])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segs):
            bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
    if cap:
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return ob


def place_logo(text, at, normal, up, size, color, target, weights_from):
    """Texto pegado a una prenda en cualquier sitio (mangas incluidas): de cara a `normal`, con la parte de arriba hacia `up`."""
    cu = bpy.data.curves.new('logo', 'FONT'); cu.body = text; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    tmp = bpy.data.objects.new('tmp', cu); bpy.context.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
    ob = bpy.data.objects.new('logo-' + text, me); bpy.context.collection.objects.link(ob)
    n = normal.normalized(); u = (up - n * up.dot(n)).normalized(); r = u.cross(n)
    ob.matrix_world = Matrix.Translation(at + n * 0.05) @ Matrix((r, u, n)).transposed().to_4x4()
    bpy.context.view_layer.update()
    sw = ob.modifiers.new('pegar', 'SHRINKWRAP'); sw.target = target; sw.wrap_method = 'PROJECT'; sw.use_project_z = True
    sw.use_negative_direction = True; sw.use_positive_direction = False; sw.offset = 0.0022
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='pegar')
    me = ob.data; mw = ob.matrix_world.copy()
    for v in me.vertices: v.co = mw @ v.co
    ob.matrix_world = Matrix.Identity(4)
    ob.data.materials.append(flat('logo', color, 0.6, 0.2))
    skin_like(ob, weights_from)
    return ob


if VAR == 'bajado':
    fabric = flat('mono-liso', PRIM, 0.8, 0.35); cuffm = flat('puno', SEC, 0.7, 0.3)
    zc = PELVIS_Z + 0.115; cx, cy = RIM.cx, RIM.cy
    out = lambda a: Vector((math.cos(a), math.sin(a), 0))
    # El doblez de la cintura: la tela vuelta del mono, un canto blando (no un flotador).
    N = 64; angs = [FRONT + gap_of(0) + (2 * math.pi - 2 * gap_of(0)) * i / N for i in range(N + 1)]
    lip_pts = [RIM.at(a, zc + 0.002, 0.004) for a in angs]
    lip = flat_tube('doblez', lip_pts, [out(a) for a in angs], [0.0085 + 0.002 * math.sin(5 * a + 0.7) for a in angs],
                    [0.006 + 0.0015 * math.sin(7 * a) for a in angs], fabric, segs=12, cap=False)
    FLAP.data.materials.append(fabric)
    sf = FLAP.modifiers.new('grosor', 'SOLIDIFY'); sf.thickness = 0.004
    pieces = [lip, FLAP]
    # Las mangas dan la vuelta a la cintura (tela aplastada, no tubos) y se atan en la cadera izquierda.
    hip = -math.pi / 2 + math.radians(52)
    # Cada manga sale del bajo de lo que cuelga, en su costado (allí quedan los hombros al doblarlo), y sube hasta el nudo.
    for k, (a0, a1) in enumerate(((FRONT + math.radians(100), hip), (FRONT - math.radians(100), hip))):
        if k == 1 and a1 < a0: a1 += 0          # la derecha cruza por delante
        span = [a0 + (a1 - a0) * u for u in (0.0, 0.25, 0.5, 0.75, 0.92, 1.0)]
        zs = [zc - 0.15, zc - 0.115, zc - 0.085, zc - 0.062, zc - 0.05, zc - 0.045]
        ctrl = [RIM.at(a, z_, 0.03 + 0.004 * k + 0.012 * (1 - u)) for a, z_, u in zip(span, zs, (0.0, 0.25, 0.5, 0.75, 0.92, 1.0))]
        pts = catmull(ctrl, 6)
        a_of = [math.atan2(p.y - cy, p.x - cx) for p in pts]
        hw = [0.030 + 0.004 * math.sin(i * 0.9 + k) for i in range(len(pts))]
        pieces.append(flat_tube('manga', pts, [out(a) for a in a_of], hw, 0.010, fabric))
    knot_at = RIM.at(hip, zc - 0.04, 0.045); o_k = out(hip)
    for k, (dz, dt) in enumerate(((0.006, -0.012), (-0.01, 0.014))):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.026, location=knot_at + Vector((0, 0, dz)) + Vector((-o_k.y, o_k.x, 0)) * dt)
        kn = bpy.context.active_object; kn.data.materials.append(fabric)
        kn.rotation_euler = (0, 0, hip + math.radians(20 * (1 - 2 * k))); kn.scale = (0.75, 1.25, 0.85); pieces.append(kn)
        for pl in kn.data.polygons: pl.use_smooth = True
    # Los extremos de las mangas cuelgan del nudo con el puño del secundario.
    side_t = Vector((-o_k.y, o_k.x, 0))
    for k, lean in enumerate((-0.30, 0.38)):
        top = knot_at + Vector((0, 0, -0.016)) + o_k * 0.002
        ctrl = [top, top + o_k * 0.010 + side_t * lean * 0.05 + Vector((0, 0, -0.09)), top + o_k * 0.008 + side_t * lean * 0.10 + Vector((0, 0, -0.19 + 0.035 * k))]
        pts = catmull(ctrl, 6)
        n_ = len(pts); hw = [0.026 - 0.004 * i / n_ for i in range(n_)]
        pieces.append(flat_tube('cuelga', pts, [o_k] * n_, hw, 0.0095, fabric))
        end = pts[-1]; dirv = (pts[-1] - pts[-2]).normalized()
        pieces.append(flat_tube('puno', [end - dirv * 0.004, end + dirv * 0.035], [o_k, o_k], 0.024, 0.0105, cuffm))
    # La cremallera abierta: cinta oscura a los dos lados de la V y el tirador abajo.
    TT = raycast_tree(suit); tape = flat('cinta-cremallera', lin((0.05, 0.05, 0.055)), 0.5)
    for sx in (1, -1):
        pts = []
        for k in range(12):
            z = (zc - 0.078) + 0.088 * k / 11; x = RIM.cx + sx * (z - (zc - 0.08)) * 0.42
            hit, n, _, _ = TT.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)), 3)
            if hit is not None: pts.append(hit + n * 0.0015)
        if len(pts) > 3: pieces.append(flat_tube('cinta', pts, [Vector((0, -1, 0))] * len(pts), 0.0045, 0.0015, tape, segs=8))
    hit, n, _, _ = TT.ray_cast(Vector((RIM.cx, -1.0, zc - 0.082)), Vector((0, 1, 0)), 3)
    if hit is not None:
        bpy.ops.mesh.primitive_cube_add(size=1, location=hit + n * 0.004 + Vector((0, 0, -0.012)))
        tp = bpy.context.active_object; tp.scale = (0.012, 0.004, 0.026); bpy.ops.object.transform_apply(scale=True)
        tp.data.materials.append(flat('tirador', SEC, 0.4)); pieces.append(tp)
    for o in pieces:
        # Lo que cuelga de la cintura va con la pelvis: si siguiera a los muslos se arrugaría al posar.
        skin_like(o, suit)
        for g in list(o.vertex_groups): o.vertex_groups.remove(g)
        o.vertex_groups.new(name='Bip01 Pelvis').add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')

    # El chaleco: pesos de la camiseta, ribete en todos los bordes, cremallera y logos de varios colores.
    skin_like(vest, shirt)
    trim = flat('ribete', lin((0.02, 0.02, 0.025)), 0.45, 0.2)
    for lp in VEST_LOOPS:
        if len(lp) < 8: continue
        pts = [p - Vector((p.x, p.y - VEST_CY, 0)).normalized() * 0.0045 for p in lp]
        thin = [Vector((p.x, p.y - VEST_CY, 0)).normalized() for p in pts]
        skin_like(flat_tube('ribete', pts, thin, 0.0055, 0.0042, trim, segs=10, cap=False), shirt)
    STREE = raycast_tree(shirt)
    zip_pts = []
    for k in range(60):
        z = (PELVIS_Z + 0.14) + (NECK_Z - 0.09 - (PELVIS_Z + 0.14)) * k / 59
        hit, n, _, _ = STREE.ray_cast(Vector((0, -1.0, z)), Vector((0, 1, 0)), 3)
        if hit is not None: zip_pts.append(hit + n * 0.0115)
    zipm = flat('cremallera', lin((0.10, 0.10, 0.11)), 0.3, metal=0.7)
    if len(zip_pts) > 4:
        skin_like(flat_tube('cremallera', zip_pts, [Vector((0, -1, 0))] * len(zip_pts), 0.0045, 0.0018, zipm, segs=8), shirt)
        bpy.ops.mesh.primitive_cube_add(size=1, location=zip_pts[-1] + Vector((0, -0.004, -0.014)))
        pull = bpy.context.active_object; pull.scale = (0.009, 0.003, 0.022); pull.data.materials.append(zipm)
        bpy.ops.object.transform_apply(scale=True); skin_like(pull, shirt)
    VT = BVHTree.FromPolygons([v.co.copy() for v in vest.data.vertices], [list(p.vertices) for p in vest.data.polygons])
    def vlogo(text, x, z, size, back=False, color=WHITE):
        o = Vector((x, 1.0 if back else -1.0, z)); d = Vector((0, -1 if back else 1, 0))
        hit, n, _, _ = VT.ray_cast(o, d, 3)
        if hit is None: print('SIN LOGO', text); return
        place_logo(text, hit, Vector((0, 1 if back else -1, 0)), Vector((0, 0, 1)), size, color, vest, vest)
    vlogo('ARAMCORTO', 0.0, 1.175, 0.044)
    vlogo('KRIPTO.CON', 0.072, 1.355, 0.0125); vlogo('BOSÉ', 0.072, 1.33, 0.017); vlogo('ROLAX', 0.072, 1.305, 0.0135)
    vlogo('PIRULÍ', -0.074, 1.345, 0.019, color=SEC); vlogo('ARAMCORTO', -0.074, 1.315, 0.0115)
    vlogo('ARAMCORTO', 0.0, 1.30, 0.046, back=True); vlogo('MASTERCARTA', 0.0, 1.21, 0.021, back=True, color=SEC)
    # Logos en las mangas de la camiseta ignífuga (oscuros sobre blanco), leíbles con el brazo caído.
    dark = lin((0.0, 0.20, 0.17))
    for side, texts in (('L', ('KRIPTO.CON', 'BOSÉ')), ('R', ('MASTERCARTA', 'PIRULÍ'))):
        S_, E_ = bone(side + ' UpperArm'), bone(side + ' Forearm'); U = (E_ - S_).normalized()
        sx = 1 if side == 'L' else -1
        lat = Vector((sx, 0, 0)) - U * U.x * sx; lat.normalize()
        for k, (txt, t) in enumerate(zip(texts, (0.30, 0.52))):
            ctr = S_ + (E_ - S_) * t
            hit, n, _, _ = STREE.ray_cast(ctr + lat * 0.3, -lat, 1.0)
            if hit is None: print('SIN LOGO', txt); continue
            place_logo(txt, hit, lat, -U, 0.0085 if len(txt) > 6 else 0.013, dark, shirt, shirt)

for bt in BOOTS: skin_like(bt, boots)
bpy.data.objects.remove(boots)

# ── Postura de pie (animación «quieto» del juego), fijada en el fotograma 40, y las manos relajadas ──
HANDS = manos.Hands(arm)
before = set(bpy.data.objects)
bpy.ops.import_scene.fbx(filepath=RB + '/anim/m_idle_neutral_01.fbx')
src = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
act = rb_anim.retarget(src.animation_data.action, rb_anim.rest_of(src), rb_anim.rest_of(arm))
for o in [o for o in bpy.data.objects if o not in before]: bpy.data.objects.remove(o)
arm.animation_data_create(); arm.animation_data.action = act
if act.slots: arm.animation_data.action_slot = act.slots[0]
sc = bpy.context.scene; sc.frame_set(40)
basis = {pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones}
arm.animation_data.action = None
for pb in arm.pose.bones: pb.matrix_basis = basis[pb.name]
bpy.context.view_layer.update()
HANDS.pose('L', 'relajada'); HANDS.pose('R', 'relajada')
if VAR == 'bajado':
    # La camiseta por debajo de la cintura no se ve (la tapa el mono) y, si se queda, asoma por las nalgas al posar.
    zc_ = PELVIS_Z + 0.115; bm = bmesh.new(); bm.from_mesh(shirt.data)
    bmesh.ops.delete(bm, geom=[f_ for f_ in bm.faces if (W @ f_.calc_center_median()).z < zc_ - 0.09], context='FACES')
    bm.to_mesh(shirt.data); bm.free()
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/piloto-%s.blend' % VAR)

# ── Plató: asfalto, cielo y sol ──
sc.render.engine = 'BLENDER_EEVEE'
w = bpy.data.worlds.new('cielo'); sc.world = w; w.use_nodes = True
sky = w.node_tree.nodes.new('ShaderNodeTexSky'); bg = w.node_tree.nodes['Background']
w.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.35
sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(-35)); sun.data.energy = 4.5; sun.data.angle = math.radians(1.5)
bpy.ops.mesh.primitive_plane_add(size=30); floor = bpy.context.active_object
floor.data.materials.append(flat('asfalto', lin((0.22, 0.22, 0.23)), 0.9))
sc.view_settings.view_transform = 'AgX'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam


def shot(name, at, look, lens, wpx, hpx):
    cam.location = at; d = Vector(look) - Vector(at)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = wpx, hpx
    sc.render.filepath = '%s/%s-%s.png' % (OUT, VAR, name)
    bpy.ops.render.render(write_still=True)


shot('frente', (-1.2, -3.4, 1.15), (0, 0, 0.93), 55, 900, 1300)
shot('espalda', (1.3, 3.3, 1.2), (0, 0, 0.93), 55, 900, 1300)
shot('detalle', (-0.35, -1.05, 1.52), (0, 0, 1.40), 70, 900, 900)
print('ESTUDIO HECHO', VAR)
