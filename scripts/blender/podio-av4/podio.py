# [AV4, maqueta del 19/12/2026] El podio 3D: el balcón con sus tres escalones (el 1 en el centro y más alto, el 2 a su
# derecha y el 3 a su izquierda), el cartel del fondo (el juego lo pinta con el nombre del Gran Premio), la barandilla de
# cristal, los tres trofeos y la botella de champán. Todo modelado aquí, sin archivos de fuera ni marcas reales.
# Sale como .glb con cada pieza por su nombre: «escenario» (lo fijo), «cartel», «trofeo-1», «trofeo-2», «trofeo-3»,
# «botella» y los sitios de los pilotos («sitio-1», «sitio-2», «sitio-3», en lo alto de cada escalón).
# Uso: blender -b -P podio.py -- <salida.glb>
import bpy, bmesh, math, sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1].replace('\\', '/')
bpy.ops.wm.read_factory_settings(use_empty=True)
SEG = 40


def material(name, color, metallic=0.0, roughness=0.5, emission=None, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    if emission:
        b.inputs['Emission Color'].default_value = (*emission, 1); b.inputs['Emission Strength'].default_value = 1.0
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    return m


M = {
    'escenario': material('escenario', (0.045, 0.05, 0.06), roughness=0.55),
    'escalon': material('escalon', (0.11, 0.12, 0.14), roughness=0.4),
    'tapa': material('tapa', (0.82, 0.83, 0.85), roughness=0.35),
    'franja': material('franja', (0.88, 0.02, 0.0), roughness=0.4, emission=(0.6, 0.0, 0.0)),
    'numero': material('numero', (0.95, 0.95, 0.95), roughness=0.3, emission=(0.35, 0.35, 0.35)),
    'cartel': material('cartel', (1, 1, 1), roughness=0.6),
    'marco': material('marco', (0.03, 0.03, 0.035), roughness=0.5),
    'cristal': material('cristal', (0.55, 0.65, 0.75), roughness=0.05, alpha=0.22),
    'metal': material('metal', (0.75, 0.76, 0.78), metallic=1.0, roughness=0.28),
    'oro': material('oro', (1.0, 0.74, 0.32), metallic=1.0, roughness=0.22),
    'plata': material('plata', (0.86, 0.87, 0.9), metallic=1.0, roughness=0.2),
    'bronce': material('bronce', (0.78, 0.46, 0.25), metallic=1.0, roughness=0.3),
    'peana': material('peana', (0.05, 0.05, 0.055), roughness=0.35),
    'vidrio': material('vidrio', (0.02, 0.12, 0.05), roughness=0.08),
    'lamina': material('lamina', (0.95, 0.72, 0.3), metallic=1.0, roughness=0.35),
    'etiqueta': material('etiqueta', (0.93, 0.89, 0.8), roughness=0.6),
}


def box(name, x0, x1, y0, y1, z0, z1, mat):
    me = bpy.data.meshes.new(name)
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(v, [], f); me.materials.append(M[mat])
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = False
    me.update(); recalc(o)
    return o


def recalc(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()


def lathe(name, profile, mat, seg=SEG, smooth=True):
    """Pieza de revolución: `profile` es una lista de (radio, altura) de abajo arriba; tapas donde el radio es 0."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-6: rings.append([bm.verts.new((0, 0, z))]); continue
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1: continue
        if len(a) == 1:
            for k in range(seg): bm.faces.new((a[0], b[k], b[(k + 1) % seg]))
        elif len(b) == 1:
            for k in range(seg): bm.faces.new((a[k], b[0], a[(k + 1) % seg]))
        else:
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    me.materials.append(M[mat])
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o


def text(name, body, size, mat, loc, depth=0.012):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(90), 0, 0))
    o = bpy.context.object; o.name = name
    o.data.body = body; o.data.size = size; o.data.extrude = depth
    o.data.align_x = 'CENTER'; o.data.align_y = 'CENTER'
    o.data.materials.append(M[mat])
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name
    return o


def empty(name, loc):
    e = bpy.data.objects.new(name, None); e.location = loc; bpy.context.collection.objects.link(e)
    return e


# ── El balcón y los escalones (el frente mira a -y) ──
stage = []
stage.append(box('suelo', -5, 5, -1.6, 2.1, -0.16, 0, 'escenario'))
stage.append(box('frente', -5, 5, -1.72, -1.6, -1.5, 0.04, 'escenario'))
stage.append(box('franja-frente', -5, 5, -1.735, -1.72, -0.34, -0.2, 'franja'))
STEPS = {1: (0.0, 0.56), 2: (-1.62, 0.36), 3: (1.62, 0.22)}
for n, (x, h) in STEPS.items():
    stage.append(box('escalon-%d' % n, x - 0.72, x + 0.72, -0.45, 0.55, 0, h - 0.03, 'escalon'))
    stage.append(box('tapa-%d' % n, x - 0.74, x + 0.74, -0.47, 0.57, h - 0.03, h, 'tapa'))
    stage.append(box('filo-%d' % n, x - 0.72, x + 0.72, -0.465, -0.45, h - 0.075, h - 0.045, 'franja'))
    stage.append(text('numero-%d' % n, str(n), 0.24 if n == 1 else 0.2, 'numero', (x, -0.462, (h - 0.03) / 2)))
    empty('sitio-%d' % n, (x, 0.05, h))
# Barandilla de cristal con su pasamanos.
stage.append(box('cristal', -4.8, 4.8, -1.52, -1.5, 0, 0.92, 'cristal'))
rail = lathe('pasamanos', [(0, 0), (0.024, 0), (0.024, 9.6), (0, 9.6)], 'metal', seg=12)
rail.rotation_euler = (0, math.radians(90), 0); rail.location = (-4.8, -1.51, 0.95)
for x in (-4.8, -2.4, 0, 2.4, 4.8):
    post = lathe('poste', [(0, 0), (0.018, 0), (0.018, 0.95), (0, 0.95)], 'metal', seg=10); post.location = (x, -1.51, 0)
    stage.append(post)
stage.append(rail)
# El cartel del fondo: marco oscuro, tira roja arriba y la cara (con coordenadas de textura de 0 a 1) para pintarla.
stage.append(box('marco', -4.75, 4.75, 1.92, 2.05, 0, 4.35, 'marco'))
stage.append(box('tira', -4.75, 4.75, 1.9, 1.92, 4.18, 4.3, 'franja'))
bpy.context.view_layer.update()
for o in stage:
    bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = stage[0]
for o in stage: o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
escenario = join(stage, 'escenario')

me = bpy.data.meshes.new('cartel')
# La cara mira al frente (-y): los vértices en este orden.
me.from_pydata([(-4.6, 1.9, 0.15), (4.6, 1.9, 0.15), (4.6, 1.9, 4.1), (-4.6, 1.9, 4.1)], [], [(0, 1, 2, 3)])
uv = me.uv_layers.new(name='UVMap')
for loop, co in zip(me.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[loop.index].uv = co
me.materials.append(M['cartel'])
cartel = bpy.data.objects.new('cartel', me); bpy.context.collection.objects.link(cartel)

# ── Los trofeos (el origen, donde se cogen: el pie; la copa hacia +z) ──
def trophy(name, mat, h, cup):
    """Copa de revolución sobre una peana negra, con dos asas; `h` es la altura total y `cup` el radio de la boca."""
    s = h / 0.55
    body = lathe(name + '-copa', [
        (0.0, 0.0), (0.075 * s, 0.0), (0.075 * s, 0.05 * s), (0.06 * s, 0.06 * s), (0.02 * s, 0.085 * s),
        # Donde se coge (de 0.1 a 0.17 de alto, por escala): fino, para que quepa en el puño.
        (0.0125, 0.1 * s), (0.012, 0.17 * s),
        (0.028 * s, 0.2 * s), (0.016 * s, 0.23 * s), (0.03 * s, 0.27 * s), (cup * 0.55, 0.33 * s), (cup * 0.85, 0.42 * s),
        (cup, 0.5 * s), (cup * 1.04, 0.55 * s), (cup * 0.97, 0.55 * s), (cup * 0.93, 0.5 * s), (0.0, 0.36 * s)], mat)
    base = lathe(name + '-peana', [(0, -0.07 * s), (0.085 * s, -0.07 * s), (0.08 * s, 0.0), (0, 0.0)], 'peana', seg=6, smooth=False)
    handles = []
    for side in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.06 * s, minor_radius=0.008 * s, major_segments=20, minor_segments=8,
            location=(side * cup * 0.98, 0, 0.44 * s), rotation=(math.radians(90), 0, 0))
        t = bpy.context.object; t.data.materials.append(M[mat]); t.scale = (0.7, 1, 1.15); handles.append(t)
    for o in handles + [base]:
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    for o in [body, base] + handles: o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o = join([body, base] + handles, name)
    return o


trofeos = [trophy('trofeo-1', 'oro', 0.6, 0.12), trophy('trofeo-2', 'plata', 0.48, 0.1), trophy('trofeo-3', 'bronce', 0.44, 0.095)]

# ── La botella (el origen, en mitad del cuerpo; el cuello hacia +z) ──
bottle = lathe('botella-vidrio', [(0, -0.15), (0.045, -0.15), (0.047, -0.13), (0.047, 0.03), (0.042, 0.06), (0.024, 0.1),
                                  (0.016, 0.13), (0.015, 0.165), (0.0, 0.165)], 'vidrio')
foil = lathe('botella-lamina', [(0.0175, 0.09), (0.026, 0.1), (0.0175, 0.13), (0.0165, 0.17), (0.0, 0.172)], 'lamina')
label = lathe('botella-etiqueta', [(0.0482, -0.08), (0.0482, 0.0)], 'etiqueta')
botella = join([bottle, foil, label], 'botella')

# Separados para verlos a la vez en Blender; el juego los coloca.
for i, t in enumerate(trofeos): t.location = (-0.6 + 0.6 * i, -3.5, 0)
botella.location = (1.4, -3.5, 0)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_cameras=False, export_lights=False,
    export_extras=True, export_animations=False, export_yup=True)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
print('PODIO', OUT, 'triángulos', tris)
