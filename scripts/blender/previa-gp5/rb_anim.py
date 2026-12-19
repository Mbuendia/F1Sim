import bpy
from mathutils import Vector, Quaternion, Matrix
SKIP_BONE = ("Finger", "Toe", "Nub")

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

