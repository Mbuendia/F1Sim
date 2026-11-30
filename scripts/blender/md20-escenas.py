# [MD20, 30/11/2026] Escenas del Desafío para el juego. Parte de las salas de md-maquetas.py (que se queda como está) y,
# de cada una, saca:
#   · las capas del respaldo (public/desafio/capas/<id>-fondo.png y <id>-frente.png): el fondo sin lo que está cerca de
#     la cámara y el primer plano solo, con transparencia y tapado por lo de detrás (holdout); el juego las mueve un poco
#     con el ratón o el giro del móvil. Mismo encuadre que la cámara de la escena 3D.
#   · la escena 3D (public/desafio/escenas/<id>.glb) de las cinco salas que van en tiempo real: sin el coche (el juego
#     pone el modelo de siempre con tu livery donde está el vacío «coche»), con las luces de área pasadas a focos (glTF
#     no tiene luces de área) y con la cámara final «Camara».
# Se ejecuta dentro de Blender en un archivo vacío: exec(open(ruta, encoding='utf-8').read()); build_scene('prensa') …
import bpy, math, os
from mathutils import Vector

ROOT = r'C:\Users\Usuario\Documents\antigravity\brave-mendeleev'
exec(open(os.path.join(ROOT, 'scripts', 'blender', 'md-maquetas.py'), encoding='utf-8').read(), globals())
CAR = os.path.join(ROOT, 'public', 'models', 'f1-car.glb')
LAYERS = os.path.join(ROOT, 'assets3d', 'md20-capas')
GLB = os.path.join(ROOT, 'public', 'desafio', 'escenas')

# id: (constructor, ¿escena 3D?, primer plano: lo que queda a menos de tantos metros de la cámara, o las piezas que
# empiezan por esos nombres). El primer plano se mueve más que el fondo en el respaldo con capas.
SCENES = {
    'juntas': (lambda: build_juntas(False), True, 5.5),
    'despido': (lambda: build_juntas(True), False, 5.0),
    'tunel': (lambda: build_tunel(CAR), True, 7.5),
    'pista': (lambda: build_pista(CAR), True, 11.0),
    'prensa': (lambda: build_prensa(), True, 8.0),
    'voto': (lambda: build_voto(), True, 8.0),
    'garaje': (lambda: build_garaje(CAR), False, 9.0),
    'vitrina': (lambda: build_vitrina(), False, ('medallon_', 'canto_')),
}


def _materials(o):
    return [s.material.name for s in getattr(o, 'material_slots', []) if s.material]


def car_objects(sc):
    """Lo importado del modelo del coche: piezas sin material de la maqueta (todos empiezan por md_) y sus padres."""
    meshes = [o for o in sc.objects if o.type == 'MESH' and _materials(o) and not any(m.startswith('md_') for m in _materials(o))]
    found = set(meshes)
    for o in meshes:
        p = o.parent
        while p:
            found.add(p); p = p.parent
    return [o for o in sc.objects if o in found]


def _bbox(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def foreground(sc, near):
    """El primer plano: lo que está a menos de `near` metros de la cámara (sin suelos ni paredes enormes) o, si `near`
    es una lista de nombres, las piezas que empiezan por ellos."""
    out = []
    for o in sc.objects:
        if o.type not in {'MESH', 'CURVE', 'FONT'} or o.hide_render:
            continue
        if isinstance(near, tuple):
            if o.name.startswith(near):
                out.append(o)
            continue
        lo, hi = _bbox(o)
        if max(hi - lo) > 6:
            continue
        if ((lo + hi) / 2 - sc.camera.location).length < near:
            out.append(o)
    return out


def _scene_center(sc):
    cam = sc.camera
    d = cam.matrix_world.to_quaternion() @ Vector((0, 0, -1))
    return cam.location + d * 7


def render_layers(sc, sid, near):
    os.makedirs(LAYERS, exist_ok=True)
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.image_settings.file_format = 'PNG'
    try:
        sc.eevee.taa_render_samples = 32
    except Exception:
        pass
    fg = foreground(sc, near)
    fg_set = set(fg)
    # Fondo: sin el primer plano.
    for o in fg:
        o.hide_render = True
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.filepath = os.path.join(LAYERS, f'{sid}-fondo.png')
    bpy.ops.render.render(write_still=True, scene=sc.name)
    for o in fg:
        o.hide_render = False
    if not fg:
        return {'fondo': sc.render.filepath, 'frente': None, 'cerca': 0}
    # Primer plano: solo lo cercano, con lo demás tapándolo donde toca (holdout) y el resto transparente.
    held = [o for o in sc.objects if o.type in {'MESH', 'CURVE', 'FONT'} and o not in fg_set and not o.hide_render]
    for o in held:
        o.is_holdout = True
    sc.render.film_transparent = True
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = os.path.join(LAYERS, f'{sid}-frente.png')
    bpy.ops.render.render(write_still=True, scene=sc.name)
    for o in held:
        o.is_holdout = False
    sc.render.film_transparent = False
    return {'fondo': os.path.join(LAYERS, f'{sid}-fondo.png'), 'frente': sc.render.filepath, 'cerca': len(fg), 'piezas': [o.name for o in fg][:20]}


def to_realtime(sc):
    """Prepara la escena para el juego: el coche fuera (queda el vacío «coche»), luces de área a focos y sin ayudantes."""
    car = car_objects(sc)
    if car:
        meshes = [o for o in car if o.type == 'MESH']
        los, his = zip(*[_bbox(o) for o in meshes])
        lo = Vector((min(v.x for v in los), min(v.y for v in los), min(v.z for v in los)))
        hi = Vector((max(v.x for v in his), max(v.y for v in his), max(v.z for v in his)))
        roots = [o for o in car if o.parent is None]
        root = next((o for o in roots if o.name.startswith('body')), roots[0] if roots else car[0])
        # Los nombres son de todo el archivo: el «coche» de otra escena deja sitio para que este se llame así.
        stale = bpy.data.objects.get('coche')
        if stale:
            stale.name = 'coche_otra_escena'
        empty = bpy.data.objects.new('coche', None)
        # En el origen del modelo importado: el juego pone ahí el mismo modelo (el de siempre, con tu livery).
        empty.location = root.matrix_world.to_translation()
        empty.rotation_euler = root.matrix_world.to_euler()
        empty['largo'] = max(hi.x - lo.x, hi.y - lo.y)
        sc.collection.objects.link(empty)
        for o in car:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in list(sc.objects):
        if o.type == 'LIGHT' and o.data.type == 'AREA':
            d = bpy.data.lights.new(o.name + '_foco', 'SPOT')
            d.energy = o.data.energy * 1.4; d.color = o.data.color
            d.spot_size = math.radians(120); d.spot_blend = 1.0
            n = bpy.data.objects.new(o.name, d); n.matrix_world = o.matrix_world.copy()
            sc.collection.objects.link(n)
            bpy.data.objects.remove(o, do_unlink=True)
    # Los flashes de los fotógrafos son bokeh de la foto: en tiempo real sobran.
    for o in list(sc.objects):
        if o.type == 'MESH' and _materials(o) == ['md_flash']:
            bpy.data.objects.remove(o, do_unlink=True)
    lighten(sc)
    join_by_material(sc)


# Lo que el juego busca por su nombre (luces de voto, barras y textos de la pantalla de la votación): no se une.
KEEP = ('voto_', 'barra_si', 'barra_no', 'pant_')


def lighten(sc):
    """Menos detalle donde no se nota en tiempo real: curvas y letras más simples, biseles de un corte, esferas más bajas."""
    for o in sc.objects:
        if o.type in {'FONT', 'CURVE'}:
            o.data.resolution_u = 2
            if o.type == 'CURVE':
                o.data.bevel_resolution = 0
        for m in getattr(o, 'modifiers', []):
            if m.type == 'BEVEL':
                m.segments = 1
        if o.type == 'MESH' and len(o.data.polygons) > 400 and not o.modifiers and o.data.users == 1 and o.name.startswith(('Esfera', 'Sphere')):
            dec = o.modifiers.new('menos', 'DECIMATE'); dec.ratio = 0.35


def join_by_material(sc):
    """Todo a malla (con sus modificadores) y una pieza por material: menos nodos y menos llamadas de dibujo."""
    bpy.context.window.scene = sc
    vl = bpy.context.view_layer
    for o in sc.objects:
        o.select_set(False)
    shapes = [o for o in sc.objects if o.type in {'MESH', 'FONT', 'CURVE'} and o.visible_get()]
    helpers = [o for o in sc.objects if o.type in {'MESH', 'FONT', 'CURVE'} and not o.visible_get()]
    for o in shapes:
        o.select_set(True)
    vl.objects.active = shapes[0]
    bpy.ops.object.convert(target='MESH')
    for o in helpers:
        bpy.data.objects.remove(o, do_unlink=True)
    # Sin padres (las sillas cuelgan de vacíos): cada pieza conserva su sitio en el mundo.
    for o in [o for o in sc.objects if o.type == 'MESH' and o.parent]:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in [o for o in sc.objects if o.type == 'EMPTY' and o.name != 'coche' and not o.children]:
        bpy.data.objects.remove(o, do_unlink=True)
    groups = {}
    for o in sc.objects:
        if o.type == 'MESH' and not o.name.startswith(KEEP):
            groups.setdefault(_materials(o)[0] if _materials(o) else '-', []).append(o)
    for name, objs in groups.items():
        for o in sc.objects:
            o.select_set(False)
        for o in objs:
            o.select_set(True)
        vl.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        objs[0].name = 'm_' + name


def export_glb(sc, sid):
    os.makedirs(GLB, exist_ok=True)
    path = os.path.join(GLB, f'{sid}.glb')
    window = bpy.context.window
    previous = window.scene
    window.scene = sc
    for o in sc.objects:
        o.select_set(False)
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_active_scene=True, use_visible=True, export_apply=True,
                                  export_yup=True, export_texcoords=False, export_normals=True, export_materials='EXPORT',
                                  export_cameras=True, export_lights=True, export_extras=True)
    finally:
        window.scene = previous
    return path


def build_scene(sid, layers=True, glb=True):
    builder, realtime, near = SCENES[sid]
    info = builder()
    sc = bpy.data.scenes[info['scene']]
    bpy.context.window.scene = sc
    out = {'id': sid}
    if layers:
        out.update(render_layers(sc, sid, near))
    if glb and realtime:
        to_realtime(sc)
        path = export_glb(sc, sid)
        out['glb'] = path
        out['kb'] = round(os.path.getsize(path) / 1024)
        out['tris'] = 0
        dg = bpy.context.evaluated_depsgraph_get()
        for o in sc.objects:
            if o.type in {'MESH', 'CURVE', 'FONT'} and o.visible_get():
                ev = o.evaluated_get(dg)
                try:
                    me = ev.to_mesh(); me.calc_loop_triangles(); out['tris'] += len(me.loop_triangles); ev.to_mesh_clear()
                except Exception:
                    pass
    return out
