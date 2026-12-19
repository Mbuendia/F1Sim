# [PW, 10/12/2026] Vista de lado del coche de carbono, base de las maquetas del Sprint 19 (docs/design/pw-maquetas/coche/).
# El usuario: «Las siluetas de los coches no es correcta pon el coche en 3D de blender ponlo en lateral y hazle una
# captura para usarlo de base, puedes usar el que es de carbono».
# Cámara ortográfica por el lado derecho del coche (el morro a la derecha). No se toca la forma del coche: solo sus
# materiales en cada pasada. Las tres imágenes salen con fondo transparente y el coche en el mismo sitio:
#   carbono.webp  el coche de carbono con luces de estudio (la base, el aspecto aprobado para Blender);
#   luz.webp      el mismo coche en blanco (menos las ruedas): luces y sombras para teñirlo del color de cada livery;
#   lineas.png    las líneas del coche (Freestyle), para la silueta de la pantalla de carga.
# Dónde va la pintura no sale de aquí: las máscaras (mascara-cuerpo/alerones/placas.png) se sacan con el código del juego
# (paintZones de renderer/modelScene.ts) y esta misma cámara, para que carbono y pintura queden como en el juego.
# medidas.json da la escala para dibujar encima con las medidas del juego: las liveries están en (u, y), con u = 0 en el
# eje trasero y 1 en el delantero, e y en metros desde el suelo del modelo (data/liveryArt.ts, renderer/liveryPaint.ts).
# Uso: exec(open(r'.../scripts/blender/pw-lateral.py', encoding='utf-8').read()); build(r'<repo>'); render(r'<repo>', r'<carpeta>')
import bpy
import json
import math
import os
from mathutils import Vector

SCENE = 'PW_LATERAL'
HOLDER = 'pw_coche'
W, H = 2400, 540          # píxeles de las imágenes
ORTHO = 5.9               # metros que caben a lo ancho (el coche mide 5,68)
KEEP = ('tyre', 'rim', 'compound_band')


def _base(name):
    return name.split('.')[0]


def _look(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def _area(sc, name, loc, target, size, size_y, energy, color=(1, 1, 1)):
    ob = sc.objects.get(name)
    if ob is None:
        ld = bpy.data.lights.new(name, 'AREA')
        ob = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(ob)
    ld = ob.data
    ld.shape = 'RECTANGLE'
    ld.size, ld.size_y, ld.energy, ld.color = size, size_y, energy, color
    ob.location = loc
    _look(ob, target)
    return ob


def _mat(name, kind, rgb=(1, 1, 1)):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if kind == 'emit':
        sh = nt.nodes.new('ShaderNodeEmission')
        sh.inputs['Color'].default_value = (*rgb, 1)
        sh.inputs['Strength'].default_value = 1.0
    elif kind == 'holdout':
        sh = nt.nodes.new('ShaderNodeHoldout')
    else:
        # Pintura blanca con barniz, como el acabado «brillo» del juego (rugosidad 0,22).
        sh = nt.nodes.new('ShaderNodeBsdfPrincipled')
        sh.inputs['Base Color'].default_value = (*rgb, 1)
        sh.inputs['Roughness'].default_value = 0.3
        sh.inputs['Coat Weight'].default_value = 0.5
        sh.inputs['Coat Roughness'].default_value = 0.06
    nt.links.new(sh.outputs[0], out.inputs['Surface'])
    return m


def _meshes(sc):
    return [o for o in sc.objects[HOLDER].children_recursive if o.type == 'MESH']


def build(repo, texture=None):
    """Escena con el coche del juego (public/models/f1-car.glb), las luces de estudio y la cámara de lado."""
    sc = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    bpy.context.window.scene = sc
    if HOLDER not in sc.objects:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(repo, 'public', 'models', 'f1-car.glb'))
        holder = bpy.data.objects.new(HOLDER, None)
        sc.collection.objects.link(holder)
        for o in [o for o in bpy.data.objects if o not in before]:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            sc.collection.objects.link(o)
            if o.parent is None:
                o.parent = holder
    # Materiales de origen de cada hueco, para volver a ellos en cada pasada.
    for o in _meshes(sc):
        if 'pw_orig' not in o:
            o['pw_orig'] = [s.material.name if s.material else '' for s in o.material_slots]
    # La fibra de carbono de siempre (mj10-carbono.py): sarga 2x2 con barniz.
    ns = {}
    exec(open(os.path.join(repo, 'scripts', 'blender', 'mj10-carbono.py'), encoding='utf-8').read(), ns)
    ns['carbon_material'](ns['twill_image'](texture or os.path.join(bpy.app.tempdir, 'pw-carbono.png')))
    _mat('pw_luz', 'clay', (0.8, 0.8, 0.8))
    _mat('pw_hueco', 'holdout')
    # Luces de estudio: caja cenital (los reflejos por arriba), una caja alta y suave del lado de la cámara y una contra
    # fría baja por detrás, que recorta el perfil y las ruedas. Con más luz de lado, el barniz hacía manchas.
    c = (0.32, 0.0, 0.45)
    _area(sc, 'pw_cenital', (0.32, -0.3, 4.2), c, 7.5, 2.6, 380)
    _area(sc, 'pw_lateral', (0.32, -2.6, 4.0), c, 8.5, 1.2, 45)
    _area(sc, 'pw_contra', (0.32, 4.2, 1.4), c, 7.0, 1.5, 320, (0.78, 0.86, 1.0))
    w = sc.world or bpy.data.worlds.new('pw_mundo')
    sc.world = w
    w.use_nodes = True
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs['Color'].default_value = (0.06, 0.06, 0.065, 1)
        bg.inputs['Strength'].default_value = 1.0
    # Cámara ortográfica por el lado derecho (y negativa), centrada en el coche.
    cam = sc.objects.get('pw_camara')
    if cam is None:
        cam = bpy.data.objects.new('pw_camara', bpy.data.cameras.new('pw_camara'))
        sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = ORTHO
    cam.data.clip_end = 100
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(v) for o in _meshes(sc) for v in o.bound_box]
    cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2
    cz = (min(p.z for p in pts) + max(p.z for p in pts)) / 2
    cam.location = (cx, -12.0, cz)
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam
    r = sc.render
    r.engine = 'BLENDER_EEVEE'
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
    r.film_transparent = True
    if hasattr(sc.eevee, 'taa_render_samples'):
        sc.eevee.taa_render_samples = 96
    if hasattr(sc.eevee, 'use_raytracing'):
        sc.eevee.use_raytracing = True
    return {'scene': sc.name, 'meshes': len(_meshes(sc)), 'cx': round(cx, 4), 'cz': round(cz, 4)}


def set_pass(kind):
    """carbono | luz | lineas: cambia solo los materiales (y las líneas), nunca la forma."""
    sc = bpy.data.scenes[SCENE]
    fibra = bpy.data.materials['mj10_fibra']
    for o in _meshes(sc):
        if _base(o.name).startswith('decal'):
            o.hide_render = True        # el coche de carbono va sin pegatinas
            continue
        for slot, orig in zip(o.material_slots, o['pw_orig']):
            b = _base(orig)
            if kind == 'lineas':
                slot.material = bpy.data.materials['pw_hueco']
            elif b in KEEP:
                slot.material = bpy.data.materials[orig]
            elif kind == 'luz':
                # Todo en blanco, también lo que el modelo trae en carbono: el juego pinta piezas de carbono (laterales
                # del pontón, alerón trasero) y la máscara del juego decide dónde se usa esta luz.
                slot.material = bpy.data.materials['pw_luz']
            else:
                slot.material = fibra
    vs = sc.view_settings
    vs.view_transform = 'AgX' if kind in ('carbono', 'luz') else 'Standard'
    vs.look = 'None'
    vs.exposure = 0.45 if kind in ('carbono', 'luz') else 0.0
    vs.gamma = 1.0
    sc.render.use_freestyle = kind == 'lineas'
    vl = sc.view_layers[0]
    vl.use_freestyle = kind == 'lineas'
    if kind == 'lineas':
        sc.render.line_thickness_mode = 'ABSOLUTE'
        sc.render.line_thickness = 1.0
        fs = vl.freestyle_settings
        ls = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('pw_lineas')
        ls.select_by_visibility = True
        ls.visibility = 'VISIBLE'
        ls.select_by_edge_types = True
        # Solo contornos: los pliegues y los bordes abiertos del modelo reducido salían como rayajos.
        ls.select_silhouette = ls.select_external_contour = True
        ls.select_border = ls.select_crease = False
        st = ls.linestyle
        st.color = (1, 1, 1)
        st.thickness = 2.2
        st.alpha = 1.0
        st.use_length_min = False


def measures():
    """Escala de las imágenes: píxeles por metro, ejes, suelo, ruedas y huecos de los patrocinadores del juego."""
    sc = bpy.data.scenes[SCENE]
    cam = sc.camera
    ppm = W / ORTHO
    left = cam.location.x - ORTHO / 2
    top = cam.location.z + (ORTHO * H / W) / 2
    px = lambda x, z: [round((x - left) * ppm, 1), round((top - z) * ppm, 1)]
    wheels = {}
    for o in _meshes(sc):
        b = _base(o.name)
        if b.startswith('wheel_') and b.endswith(('FR', 'RR')):
            pts = [o.matrix_world @ Vector(v) for v in o.bound_box]
            c = o.matrix_world.translation
            wheels[b] = px(c.x, c.z) + [round((max(p.z for p in pts) - min(p.z for p in pts)) / 2 * ppm, 1)]
    xr = next(o for o in _meshes(sc) if _base(o.name) == 'wheel_RL').matrix_world.translation.x
    xf = next(o for o in _meshes(sc) if _base(o.name) == 'wheel_FL').matrix_world.translation.x
    # Pegatinas del juego en el lado que se ve (y < 0): dónde pone el coche los nombres y los patrocinadores.
    decals = {}
    for o in _meshes(sc):
        if not _base(o.name).startswith('decal'):
            continue
        me, mw = o.data, o.matrix_world
        for poly in me.polygons:
            m = o.material_slots[poly.material_index].material
            name = _base(o['pw_orig'][poly.material_index]) if m else _base(o.name)
            for vi in poly.vertices:
                p = mw @ me.vertices[vi].co
                if p.y > -0.05:
                    continue
                q = px(p.x, p.z)
                d = decals.setdefault(name, [1e9, 1e9, -1e9, -1e9])
                d[0], d[1], d[2], d[3] = min(d[0], q[0]), min(d[1], q[1]), max(d[2], q[0]), max(d[3], q[1])
    return {
        'ancho': W, 'alto': H, 'pxPorMetro': round(ppm, 3),
        'ejeTrasero': px(xr, 0)[0], 'ejeDelantero': px(xf, 0)[0], 'suelo': px(0, 0)[1],
        'ruedas': wheels,
        'pegatinas': {k: [round(v, 1) for v in d] for k, d in decals.items()},
        'nota': 'x = ejeTrasero + u * (ejeDelantero - ejeTrasero); y = suelo - metros * pxPorMetro (las medidas del dibujo de las liveries del juego)',
    }


def render(repo, folder, kinds=('carbono', 'luz', 'lineas')):
    os.makedirs(folder, exist_ok=True)
    sc = bpy.data.scenes[SCENE]
    r = sc.render
    done = []
    for kind in kinds:
        set_pass(kind)
        webp = kind in ('carbono', 'luz')
        r.image_settings.file_format = 'WEBP' if webp else 'PNG'
        r.image_settings.color_mode = 'RGBA'
        if webp:
            r.image_settings.quality = 90
        else:
            r.image_settings.compression = 90
        r.filepath = os.path.join(folder, kind + ('.webp' if webp else '.png'))
        bpy.ops.render.render(write_still=True)
        done.append(os.path.basename(r.filepath))
    set_pass('carbono')
    with open(os.path.join(folder, 'medidas.json'), 'w', encoding='utf-8') as f:
        json.dump(measures(), f, ensure_ascii=False, indent=2)
    return done
