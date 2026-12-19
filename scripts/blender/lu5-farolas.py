# [LU5, 09/12/2026] Farolas realistas para la noche (Sprint 18): farola urbana de brazo curvo (Las Vegas, Singapur y Yeda) y
# torre de focos (Baréin, Lusail y Yas Marina), con la cabeza encendida y la luz sobre el asfalto, sin halo grande ni cono
# en el aire. Este script hace el modelo y el render de noche para el visto bueno del usuario; en el juego las farolas se
# construyen en código con estas mismas medidas (src/scene3d/nightLights.ts, LAMP_SPECS; lo comprueba night-lamps-lu5),
# porque los modelos .glb están en su límite de peso (PF8). El coche es el de carbono, como en todas las escenas de Blender.
# Uso (Blender 5.2, con el MCP):
#   exec(open(r'.../scripts/blender/lu5-farolas.py').read())
#   build_scene('urbana', repo); render_to(repo + '/docs/lu5/farola-urbana-noche.png')
import bpy
import math
import json

# Mismas cifras que LAMP_SPECS en src/scene3d/nightLights.ts (metros y grados).
SPECS = json.loads('''{
  "urbana": {"poleHeight": 10.0, "poleBaseRadius": 0.14, "poleTopRadius": 0.08, "plinth": 0.55, "armReach": 2.6, "armRise": 0.7,
             "headLength": 0.8, "headWidth": 0.34, "headThickness": 0.12, "setback": 1.2, "poolRadius": 9.0, "glow": 1.4},
  "torre": {"mastHeight": 18.0, "mastBaseRadius": 0.34, "mastTopRadius": 0.18, "plinth": 1.2, "headWidth": 3.2, "rows": 2, "cols": 4,
            "lampWidth": 0.62, "lampHeight": 0.5, "lampDepth": 0.22, "tiltDeg": 35, "setback": 4.0, "poolRadius": 12.0, "glow": 0.9},
  "spacing": 30.0
}''')

ROAD_W = 14.0     # ancho de la pista
WALL = 0.6        # del borde de la pista al muro
ROAD_L = 200.0    # largo del tramo


def _clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.materials):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def mat(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    if hasattr(m, 'use_nodes') and not m.use_nodes:
        m.use_nodes = True
    nt = m.node_tree
    p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p is None:   # Blender 5: un material nuevo puede venir sin nodos
        p = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(p.outputs['BSDF'], out.inputs['Surface'])
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        p.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    return m


def _link(o, coll):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    coll.objects.link(o)
    return o


def _cone(coll, name, r0, r1, h, z0, verts, material):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r0, radius2=r1, depth=h, location=(0, 0, z0 + h / 2))
    o = _link(bpy.context.object, coll)
    o.name = name
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def _box(coll, name, size, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = _link(bpy.context.object, coll)
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    return o


def build_urbana(coll):
    """Farola urbana con el brazo hacia +X (la pista): base de hormigón, mástil cónico, brazo curvo y cabeza LED."""
    s = SPECS['urbana']
    steel = mat('lu5_acero_urbana', (0.20, 0.21, 0.23), rough=0.42, metal=0.75)
    concrete = mat('lu5_hormigon', (0.42, 0.41, 0.39), rough=0.9)
    led = mat('lu5_led_urbana', (1.0, 0.97, 0.9), rough=0.3, emit=(1.0, 0.94, 0.82), strength=60.0)
    H = s['poleHeight']
    _box(coll, 'urbana_base', (s['plinth'], s['plinth'], 0.6), (0, 0, 0.3), concrete)
    _cone(coll, 'urbana_mastil', s['poleBaseRadius'], s['poleTopRadius'], H, 0.0, 20, steel)
    # Brazo: sale vertical de lo alto del mástil y se curva hasta quedar casi horizontal sobre la pista.
    cu = bpy.data.curves.new('urbana_brazo', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 0.05
    cu.bevel_resolution = 3
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(1)
    a, b = sp.bezier_points
    a.co = (0, 0, H - 0.4)
    a.handle_left = (0, 0, H - 0.9)
    a.handle_right = (0, 0, H + 0.45)
    b.co = (s['armReach'], 0, H + s['armRise'])
    b.handle_left = (s['armReach'] * 0.42, 0, H + s['armRise'] + 0.08)
    b.handle_right = (s['armReach'] + 0.4, 0, H + s['armRise'] - 0.03)
    arm = bpy.data.objects.new('urbana_brazo', cu)
    coll.objects.link(arm)
    cu.materials.append(steel)
    # Cabeza LED: carcasa plana y la placa encendida por debajo, con 5° hacia arriba como las de verdad.
    hz = H + s['armRise'] - 0.02
    tilt = math.radians(5)
    hx = s['armReach'] + s['headLength'] / 2 - 0.05
    _box(coll, 'urbana_cabeza', (s['headLength'], s['headWidth'], s['headThickness']), (hx, 0, hz), steel, rot=(0, -tilt, 0))
    _box(coll, 'urbana_led', (s['headLength'] * 0.82, s['headWidth'] * 0.78, 0.012), (hx, 0, hz - s['headThickness'] / 2 - 0.004), led, rot=(0, -tilt, 0))
    return (hx, 0.0, hz - s['headThickness'] / 2 - 0.02)


def build_torre(coll):
    """Torre de focos con los focos hacia +X (la pista): zapata, mástil octogonal, plataforma y 2 × 4 focos inclinados."""
    s = SPECS['torre']
    steel = mat('lu5_acero_torre', (0.55, 0.57, 0.6), rough=0.38, metal=0.85)
    dark = mat('lu5_foco_carcasa', (0.08, 0.085, 0.09), rough=0.5, metal=0.6)
    concrete = mat('lu5_hormigon', (0.42, 0.41, 0.39), rough=0.9)
    led = mat('lu5_led_torre', (0.95, 0.98, 1.0), rough=0.25, emit=(0.93, 0.96, 1.0), strength=80.0)
    H = s['mastHeight']
    _cone(coll, 'torre_zapata', s['plinth'] / 2, s['plinth'] / 2 * 0.85, 0.8, 0.0, 16, concrete)
    _cone(coll, 'torre_mastil', s['mastBaseRadius'], s['mastTopRadius'], H, 0.0, 8, steel)
    W = s['headWidth']
    # Bastidor: dos travesaños, montantes y una plataforma de servicio con barandilla.
    for k, z in enumerate((H - 0.15, H + 0.75)):
        _box(coll, f'torre_travesano_{k}', (0.12, W, 0.1), (0.25, 0, z), steel)
    for y in (-W / 2, W / 2):
        _box(coll, f'torre_montante_{y:+.1f}', (0.1, 0.1, 1.05), (0.25, y, H + 0.3), steel)
    _box(coll, 'torre_plataforma', (0.9, W + 0.3, 0.05), (0.05, 0, H - 0.75), steel)
    _box(coll, 'torre_barandilla', (0.04, W + 0.3, 0.04), (-0.38, 0, H - 0.2), steel)
    tilt = math.radians(90 - s['tiltDeg'])   # tiltDeg: los focos, desde la vertical hacia la pista (0 = hacia abajo)
    heads = []
    for r in range(s['rows']):
        for c in range(s['cols']):
            y = -W / 2 + W / s['cols'] * (c + 0.5)
            z = H + 0.05 + r * 0.62
            x = 0.48
            _box(coll, f'torre_foco_{r}_{c}', (s['lampDepth'], s['lampWidth'], s['lampHeight']), (x, y, z), dark, rot=(0, tilt, 0))
            # Cara encendida, hacia la pista y hacia abajo.
            fx, fz = x + math.cos(tilt) * (s['lampDepth'] / 2 + 0.006), z - math.sin(tilt) * (s['lampDepth'] / 2 + 0.006)
            _box(coll, f'torre_led_{r}_{c}', (0.01, s['lampWidth'] * 0.86, s['lampHeight'] * 0.84), (fx, y, fz), led, rot=(0, tilt, 0))
            heads.append((fx, y, fz))
    return (0.6, 0.0, H + 0.35)


def _instance(coll, name, loc, yaw, scene):
    e = bpy.data.objects.new(name, None)
    e.instance_type = 'COLLECTION'
    e.instance_collection = coll
    e.location = loc
    e.rotation_euler = (0, 0, yaw)
    scene.collection.objects.link(e)
    return e


def _light(scene, name, kind, loc, rot, energy, color, spot=None, blend=0.5, radius=0.1):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    if kind == 'SPOT':
        d.spot_size = math.radians(spot)
        d.spot_blend = blend
    if hasattr(d, 'shadow_soft_size'):
        d.shadow_soft_size = radius
    o = bpy.data.objects.new(name, d)
    o.location = loc
    o.rotation_euler = rot
    scene.collection.objects.link(o)
    return o


def build_scene(kind, repo, car=True):
    """Tramo recto de noche con farolas cada 30 m a los dos lados, muro, valla o escapatoria, y el coche de carbono."""
    _clear()
    scene = bpy.context.scene
    lamp_coll = bpy.data.collections.new(f'lu5_{kind}')   # fuera de la escena: se usa como instancia
    head = build_urbana(lamp_coll) if kind == 'urbana' else build_torre(lamp_coll)
    s = SPECS[kind]
    asphalt = mat('lu5_asfalto', (0.085, 0.087, 0.093), rough=0.62)
    line = mat('lu5_linea', (0.85, 0.85, 0.82), rough=0.6)
    concrete = mat('lu5_muro', (0.5, 0.5, 0.48), rough=0.85)
    ground = mat('lu5_acera' if kind == 'urbana' else 'lu5_arena', (0.16, 0.16, 0.17) if kind == 'urbana' else (0.36, 0.28, 0.18), rough=0.95)
    _box(scene.collection, 'pista', (ROAD_L, ROAD_W, 0.02), (ROAD_L / 2 - 30, 0, -0.01), asphalt)
    _box(scene.collection, 'suelo', (ROAD_L, 120, 0.02), (ROAD_L / 2 - 30, 0, -0.04), ground)
    for side in (1, -1):
        _box(scene.collection, f'linea_{side}', (ROAD_L, 0.12, 0.004), (ROAD_L / 2 - 30, side * (ROAD_W / 2 - 0.25), 0.002), line)
        _box(scene.collection, f'muro_{side}', (ROAD_L, 0.6, 0.95), (ROAD_L / 2 - 30, side * (ROAD_W / 2 + WALL + 0.3), 0.475), concrete)
    # Farolas: una pareja enfrentada cada 30 m, detrás del muro, con la cabeza hacia la pista. La luz de cada una deja un
    # charco en el asfalto del radio de SPECS (poolRadius) y entre farola y farola queda más oscuro, como de verdad.
    n = 0
    off = ROAD_W / 2 + WALL + 0.6 + s['setback']
    for k in range(7):
        x = -12 + k * SPECS['spacing']
        for side in (1, -1):
            yaw = -side * math.pi / 2           # su +X (brazo o focos) mira a la pista
            _instance(lamp_coll, f'farola_{k}_{side}', (x, side * off, 0), yaw, scene)
            hx, _, hz = head
            px, py = x, side * (off - hx)        # la cabeza, ya girada
            if kind == 'urbana':
                cone = 2 * math.degrees(math.atan2(s['poolRadius'], hz))
                _light(scene, f'luz_{k}_{side}', 'SPOT', (px, py, hz), (0, 0, 0), 4000, (1.0, 0.93, 0.8), spot=cone, blend=0.85, radius=0.3)
            else:
                # Como los focos: hacia la pista, tiltDeg desde la vertical.
                aim = math.radians(s['tiltDeg'])
                slant = hz / math.cos(aim)
                cone = 2 * math.degrees(math.atan2(s['poolRadius'], slant))
                _light(scene, f'luz_{k}_{side}', 'SPOT', (px, py, hz), (-side * aim, 0, 0), 20000, (0.92, 0.96, 1.0), spot=cone, blend=0.7, radius=0.6)
            n += 1
    # Cielo de noche y una luna muy tenue.
    world = scene.world or bpy.data.worlds.new('lu5_noche')
    scene.world = world
    if hasattr(world, 'use_nodes') and not world.use_nodes:
        world.use_nodes = True
    wt = world.node_tree
    bg = next((nd for nd in wt.nodes if nd.type == 'BACKGROUND'), None)
    if bg is None:
        bg = wt.nodes.new('ShaderNodeBackground')
        out = next((nd for nd in wt.nodes if nd.type == 'OUTPUT_WORLD'), None) or wt.nodes.new('ShaderNodeOutputWorld')
        wt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    bg.inputs['Color'].default_value = (0.006, 0.009, 0.02, 1)
    bg.inputs['Strength'].default_value = 1.0
    _light(scene, 'luna', 'SUN', (0, 0, 50), (math.radians(55), 0, math.radians(-40)), 0.04, (0.7, 0.8, 1.0))
    if car:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=repo + '/public/models/f1-car.glb')
        imported = [o for o in bpy.data.objects if o not in before]
        holder = bpy.data.objects.new('lu5_coche', None)
        scene.collection.objects.link(holder)
        for o in imported:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            scene.collection.objects.link(o)
            if o.parent is None:
                o.parent = holder
        holder.location = (24.0, -2.4, 0.003)
        holder.rotation_euler = (0, 0, 0)
        exec(open(repo + '/scripts/blender/mj10-carbono.py', encoding='utf-8').read(), globals())
        carbon_car(scene.name, repo + '/scratch/lu5/carbono.png', 'lu5_coche')  # noqa: F821 (lo define mj10-carbono.py)
    # Cámara alta detrás del coche, mirando por la recta: se ven las farolas y los charcos de luz que dejan en el asfalto.
    cam_d = bpy.data.cameras.new('lu5_camara')
    cam_d.lens = 22
    cam = bpy.data.objects.new('lu5_camara', cam_d)
    scene.collection.objects.link(cam)
    from mathutils import Vector
    eye, look = ((9.0, -3.5, 6.0), (32.0, 0.5, 1.0)) if kind == 'urbana' else ((4.0, -3.0, 8.0), (36.0, 0.5, 2.0))
    cam.location = eye
    cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    r = scene.render
    r.engine = 'BLENDER_EEVEE'
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.0
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 48
    return {'farolas': n, 'cabeza': head, 'objetos': len(bpy.data.objects)}


def render_to(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path
