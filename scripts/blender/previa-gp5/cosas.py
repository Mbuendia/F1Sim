# GP5: las cosas de la casilla (las del estudio equipo.py) y de los boxes, para el juego: parrilla.glb.
# Uso: blender -b -P cosas.py -- <salida>
# Cada cosa cuelga de un vacío con su nombre, con su origen en el suelo donde la coloca el juego (respecto al coche:
# x hacia delante, y a su izquierda). Los materiales que acaban en «_equipo» los pinta el juego con el color principal del
# equipo y los de «_equipo2», con el secundario.
import bpy, math, os, sys
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1].replace('\\', '/')
FONT = 'C:/Windows/Fonts/ariblk.ttf'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def material(name, color, rough=0.7, metal=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.4
    return m


DARK = material('negro', lin((0.06, 0.06, 0.065)), 0.55)
METAL = material('metal', lin((0.6, 0.61, 0.63)), 0.35, 0.8)
RUBBER = material('goma', lin((0.035, 0.035, 0.035)), 0.9)
TEAM = material('cosas_equipo', (0.8, 0.8, 0.8), 0.5)
TEAM2 = material('cosas_equipo2', (0.8, 0.8, 0.8), 0.5)
WHITE = material('blanco', lin((0.93, 0.93, 0.92)), 0.6)
BLANKET = material('manta', lin((0.08, 0.08, 0.09)), 0.92)
ROOT = None


def root(name):
    global ROOT
    ROOT = bpy.data.objects.new(name, None); sc.collection.objects.link(ROOT)
    return ROOT


def put(o, mat):
    o.data.materials.append(mat); o.parent = ROOT
    for p in getattr(o.data, 'polygons', []): p.use_smooth = True
    return o


def box(size, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.active_object
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new('bisel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    o = put(o, mat)
    for p in o.data.polygons: p.use_smooth = False
    return o


def cyl(r, d, loc, mat, rot=(0, 0, 0), verts=20, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot); o = bpy.context.active_object
    if bevel:
        b = o.modifiers.new('bisel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    o = put(o, mat)
    try: o.data.shade_smooth_by_angle(angle=math.radians(40))
    except Exception: pass
    return o


def text(body, size, loc, rot, mat):
    cu = bpy.data.curves.new('texto', 'FONT'); cu.body = body; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.resolution_u = 2
    o = bpy.data.objects.new('texto', cu); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    m = bpy.data.objects.new('texto', me); sc.collection.objects.link(m); m.matrix_world = o.matrix_world; bpy.data.objects.remove(o)
    return put(m, mat)


def hose(pts, r, mat, res=6):
    cu = bpy.data.curves.new('tubo', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.resolution_u = res
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts): sp.points[k].co = (*p, 1)
    sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    o = bpy.data.objects.new('tubo', cu); sc.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    m = bpy.data.objects.new('tubo', me); sc.collection.objects.link(m); m.matrix_world = o.matrix_world; bpy.data.objects.remove(o)
    return put(m, mat)


# ── Mantas en las cuatro ruedas (origen: el centro de la rueda en el suelo), con su rótulo ──
WHEELS = {'FL': (0.356, 0.373, 1, 'DEL IZQ'), 'FR': (0.356, 0.374, -1, 'DEL DER'), 'RL': (0.356, 0.452, 1, 'TRAS IZQ'), 'RR': (0.356, 0.452, -1, 'TRAS DER')}
for key, (r, w, side, label) in WHEELS.items():
    root('manta-' + key)
    c = Vector((0, 0, 0.354))
    cyl(r + 0.028, w + 0.045, c, BLANKET, rot=(math.pi / 2, 0, 0), verts=28, bevel=0.025)
    cyl(r + 0.031, 0.075, c + Vector((0, side * (w / 2 - 0.02), 0)), TEAM, rot=(math.pi / 2, 0, 0), verts=28)
    face = c + Vector((0, side * (w / 2 + 0.024), 0))
    text(label, 0.075, face + Vector((0, side * 0.002, 0.03)), (math.pi / 2, 0, 0 if side < 0 else math.pi), WHITE)
    # El cable de la manta, hacia la caja de control.
    start = c + Vector((0, side * (w / 2 + 0.01), -0.25))
    hose([start, start + Vector((0, side * 0.12, -0.08)), start + Vector((0, side * 0.3, -0.095))], 0.006, DARK, 4)

# ── Caja de control de las mantas, junto al pontón izquierdo ──
root('caja-mantas')
box((0.32, 0.22, 0.16), (0, 0, 0.08), DARK); box((0.2, 0.005, 0.06), (0, -0.111, 0.11), material('leds', lin((0.05, 0.3, 0.1)), 0.3, emit=lin((0.1, 0.9, 0.2))))

# ── Aire acondicionado con su tubo anillado al pontón (origen: la máquina; el tubo llega al coche) ──
root('refrigeracion')
box((0.75, 0.55, 0.85), (0, 0, 0.5), TEAM, bevel=0.03)
for i in range(6): box((0.62, 0.01, 0.025), (0, -0.28, 0.3 + i * 0.09), DARK)
for dx in (-0.3, 0.3):
    for dy in (-0.21, 0.21): cyl(0.05, 0.04, (dx, dy, 0.05), RUBBER, rot=(math.pi / 2, 0, 0), verts=12)
ac = Vector((0.55, -1.75, 0))
hose([Vector(p) - ac for p in ((0.45, -1.57, 0.93), (0.35, -1.35, 1.05), (0.42, -0.98, 0.85), (0.36, -0.7, 0.68), (0.32, -0.6, 0.63))],
     0.055, material('tubo', lin((0.58, 0.59, 0.61)), 0.4, 0.5), 10)

# ── Generador (cuerpo y jaula) ──
root('generador')
box((0.7, 0.48, 0.5), (0, 0, 0.36), material('generador', lin((0.85, 0.55, 0.05)), 0.5), bevel=0.02)
box((0.5, 0.36, 0.05), (0, 0, 0.62), DARK)
for dx in (-0.37, 0.37):
    for dy in (-0.26, 0.26): cyl(0.016, 0.62, (dx, dy, 0.32), METAL, verts=8)
for dz in (0.03, 0.63):
    for dy in (-0.26, 0.26): cyl(0.016, 0.75, (0, dy, dz), METAL, rot=(0, math.pi / 2, 0), verts=8)

# ── Carro de ruedas de repuesto: un juego en sus mantas ──
root('ruedas-recambio')
for dx in (-0.42, 0.42): box((0.04, 0.55, 1.35), (dx, 0, 0.7), METAL)
for dz in (0.12, 0.78): box((0.9, 0.55, 0.04), (0, 0, dz), METAL)
for dx, dz in ((-0.2, 0.14), (0.2, 0.14), (-0.2, 0.8), (0.2, 0.8)):
    cyl(0.36, 0.38, (dx, 0, dz + 0.36), BLANKET, rot=(0, math.pi / 2, 0), verts=18, bevel=0.02)
    cyl(0.365, 0.07, (dx + (0.16 if dx > 0 else -0.16), 0, dz + 0.36), TEAM, rot=(0, math.pi / 2, 0), verts=18)
for dx in (-0.38, 0.38):
    for dy in (-0.24, 0.24): cyl(0.05, 0.04, (dx, dy, 0.05), RUBBER, rot=(math.pi / 2, 0, 0), verts=12)

# ── Pistola de ruedas en el suelo ──
root('pistola')
cyl(0.045, 0.24, (0, 0, 0.05), material('pistola', lin((0.9, 0.75, 0.05)), 0.4), rot=(0, math.pi / 2, 0), verts=16)
cyl(0.032, 0.08, (0.16, 0, 0.05), METAL, rot=(0, math.pi / 2, 0), verts=12)
box((0.04, 0.035, 0.16), (-0.05, 0, 0.02), DARK, rot=(0, 0.35, 0))

# ── Botella de nitrógeno con su carro y la manguera ──
root('botella')
cyl(0.11, 1.1, (0, 0, 0.62), material('botella', lin((0.15, 0.25, 0.55)), 0.4), verts=20)
box((0.3, 0.3, 0.05), (0, 0, 0.05), METAL)
hose([(0, -0.08, 1.1), (-0.2, -0.3, 0.3), (-0.4, -0.35, 0.02), (-0.5, -0.43, 0.06)], 0.009, DARK, 6)

# ── Carro del ingeniero con dos pantallas ──
root('carro-ingeniero')
box((0.75, 0.5, 0.95), (0, 0, 0.55), TEAM, bevel=0.02)
for dx in (-0.3, 0.3):
    for dy in (-0.2, 0.2): cyl(0.045, 0.035, (dx, dy, 0.045), RUBBER, rot=(math.pi / 2, 0, 0), verts=12)
cyl(0.02, 0.5, (0, 0.15, 1.25), METAL, verts=8)
screen = material('pantalla_carro', lin((0.03, 0.05, 0.08)), 0.2, emit=lin((0.2, 0.45, 0.75)))
for dx in (-0.2, 0.2):
    box((0.38, 0.04, 0.25), (dx, 0.14, 1.48), DARK, rot=(math.radians(-12), 0, 0))
    box((0.35, 0.005, 0.22), (dx, 0.115, 1.48), screen, rot=(math.radians(-12), 0, 0))
box((0.34, 0.24, 0.02), (0, -0.1, 1.04), DARK, rot=(math.radians(8), 0, 0))

# ── Paraguas del equipo, en su pie con lastre ──
root('paraguas')
cyl(0.25, 0.08, (0, 0, 0.04), DARK, verts=16)
cyl(0.018, 2.15, (0, 0.18, 1.08), METAL, rot=(math.radians(-10), 0, 0), verts=8)
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=1.15, radius2=0.04, depth=0.42, location=(0, 0.55, 2.2), rotation=(math.radians(-10), 0, 0))
canopy = bpy.context.active_object; canopy.parent = ROOT
for p in canopy.data.polygons: p.use_smooth = True
canopy.data.materials.append(TEAM); canopy.data.materials.append(WHITE)
for p in canopy.data.polygons:
    a = math.atan2(p.center.y, p.center.x); p.material_index = int(((a + math.pi) / (2 * math.pi)) * 8) % 2

# ── Cartel del piloto delante del coche (la cara la pinta el juego: número y nombre) ──
root('cartel')
cyl(0.02, 1.6, (0, 0, 0.8), METAL, verts=8); cyl(0.2, 0.03, (0, 0, 0.015), DARK, verts=16)
box((0.06, 0.9, 0.5), (0, 0, 1.78), DARK)
box((0.062, 0.9, 0.08), (0, 0, 1.57), TEAM)
bpy.ops.mesh.primitive_plane_add(size=1, location=(-0.0315, 0, 1.8), rotation=(math.pi / 2, 0, -math.pi / 2))
f = bpy.context.active_object; f.scale = (0.86, 0.42, 1); bpy.ops.object.transform_apply(scale=True); f.name = 'cartel-cara'
f.data.materials.append(material('cartel_cara', (1, 1, 1), 0.6)); f.parent = ROOT

# ── Cordón del equipo detrás de la casilla ──
root('cordon')
for y in (-1.3, 0, 1.3):
    cyl(0.025, 0.95, (0, y, 0.48), METAL, verts=8); cyl(0.16, 0.03, (0, y, 0.015), DARK, verts=12)
for y0, y1 in ((-1.3, 0), (0, 1.3)):
    box((0.01, abs(y1 - y0), 0.05), (0, (y0 + y1) / 2, 0.88), TEAM)

# ── Lo de los boxes (como en la previa anterior) ──
root('carro')
box((0.9, 0.5, 0.82), (0, 0, 0.55), TEAM)
for i in range(4): box((0.84, 0.02, 0.012), (0, -0.255, 0.28 + i * 0.19), METAL)
box((0.92, 0.52, 0.04), (0, 0, 0.98), DARK)
for x in (-0.38, 0.38):
    for y in (-0.2, 0.2): cyl(0.06, 0.04, (x, y, 0.07), RUBBER, rot=(math.pi / 2, 0, 0), verts=10)
root('soporte-ruedas')
for x in (-0.5, 0.5): box((0.04, 0.5, 1.5), (x, 0, 0.75), METAL)
for z in (0.05, 0.78): box((1.04, 0.5, 0.04), (0, 0, z), METAL)
for x, z in ((-0.2, 0.42), (0.2, 0.42), (-0.2, 1.15), (0.2, 1.15)):
    cyl(0.36, 0.34, (x, 0, z), BLANKET, rot=(0, math.pi / 2, 0), verts=18)
    cyl(0.365, 0.07, (x + (0.14 if x > 0 else -0.14), 0, z), TEAM, rot=(0, math.pi / 2, 0), verts=18)
root('pantalla')
cyl(0.03, 1.4, (0, 0, 0.7), METAL, verts=8)
box((0.5, 0.5, 0.04), (0, 0, 0.02), DARK)
box((1.0, 0.07, 0.62), (0, 0, 1.6), DARK)
box((0.94, 0.01, 0.56), (0, -0.04, 1.6), material('pantalla_luz', lin((0.05, 0.12, 0.2)), 0.3, emit=lin((0.12, 0.35, 0.6))))
# Figura del público de las gradas, para repetirla miles de veces: cuerpo, cabeza y brazos (unos 60 triángulos).
root('figura-grada')
box((0.38, 0.24, 0.5), (0, 0, 0.32), material('grada_ropa', (0.8, 0.8, 0.8), 0.9))
for s in (-1, 1): box((0.1, 0.12, 0.42), (s * 0.22, 0, 0.36), material('grada_ropa', (0.8, 0.8, 0.8), 0.9), rot=(0, s * 0.12, 0))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11, location=(0, 0, 0.7)); put(bpy.context.active_object, material('grada_piel', (0.75, 0.55, 0.42), 0.8))

# Los modificadores (biseles) aplicados.
for o in list(sc.objects):
    if o.type == 'MESH' and o.modifiers:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
# Una malla por material en cada cosa: menos llamadas de dibujo en el juego (cada pieza es una instancia) y menos JSON.
for root in [o for o in sc.objects if o.type == 'EMPTY' and o.parent is None]:
    groups = {}
    for ch in [c for c in root.children if c.type == 'MESH']:
        if len(ch.data.materials) != 1: continue
        groups.setdefault(ch.data.materials[0].name, []).append(ch)
    for name, objs in groups.items():
        if len(objs) < 2: continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
tris = 0
for o in sc.objects:
    if o.type == 'MESH': o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
os.makedirs(OUT, exist_ok=True)
path = '%s/parrilla.glb' % OUT
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_cameras=False, export_lights=False, export_animations=False, export_extras=False)
print('PARRILLA', tris, 'triangulos', os.path.getsize(path) // 1024, 'KB')
