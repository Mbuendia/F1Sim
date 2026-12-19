# Manos de los avatares Rocketbox (esqueleto Biped): flexión de dedos, pulgar en oposición y orientación de la muñeca.
# Los ejes se calibran en la pose de reposo (palmas hacia el muslo, pulgar delante), así que sirve para las dos manos.
import bpy, math
from mathutils import Vector, Matrix

# Ángulos (grados) por dedo: (base, medio, punta). Dedos 1 índice … 4 meñique.
POSES = {
    'relajada': dict(fingers={1: (10, 18, 10), 2: (14, 22, 12), 3: (17, 25, 13), 4: (20, 27, 14)}, thumb=(12, 6, 10, 8)),
    'puno':     dict(fingers={1: (58, 82, 42), 2: (64, 88, 46), 3: (70, 90, 48), 4: (76, 88, 44)}, thumb=(48, 30, 22, 18)),
    'pinza':    dict(fingers={1: (38, 22, 10), 2: (42, 24, 12), 3: (46, 26, 12), 4: (50, 28, 14)}, thumb=(26, -6, 6, 4)),
    'asa':      dict(fingers={1: (30, 42, 22), 2: (34, 46, 24), 3: (38, 48, 26), 4: (42, 50, 26)}, thumb=(30, 10, 12, 10)),
}


class Hands:
    def __init__(self, arm):
        self.arm = arm
        self.flex, self.th_y, self.th_z, self.palm_local = {}, {}, {}, {}
        bpy.context.view_layer.update()
        for s in ('L', 'R'):
            self._calibrate(s)

    # ── utilidades ──
    def pb(self, n):
        return self.arm.pose.bones['Bip01 ' + n]

    def P(self, n):
        return self.arm.matrix_world @ self.pb(n).head

    def M(self, n):
        return self.arm.matrix_world @ self.pb(n).matrix

    def _turn_local(self, n, axis, deg):
        b = self.pb(n)
        b.matrix_basis = b.matrix_basis @ Matrix.Rotation(math.radians(deg), 4, axis)

    def _tip(self, s, k):
        """Punta aproximada del dedo k: la última falange prolongada."""
        a, b = self.P('%s Finger%d1' % (s, k) if k else '%s Finger01' % s), self.P('%s Finger%d2' % (s, k) if k else '%s Finger02' % s)
        return b + (b - a) * 0.9

    def _calibrate(self, s):
        up = bpy.context.view_layer.update
        hand = self.P(s + ' Hand'); d = (self.P(s + ' Finger2') - hand).normalized()
        medial = Vector((-1.0 if hand.x > 0 else 1.0, 0, 0))
        p = (medial - d * medial.dot(d)).normalized()
        across = self.P(s + ' Finger1') - self.P(s + ' Finger4'); across = (across - d * across.dot(d)).normalized()
        # Dedos: qué signo del eje Z local lleva la punta hacia la palma.
        t0 = self._tip(s, 2); self._turn_local(s + ' Finger2', 'Z', 30); up(); t1 = self._tip(s, 2); self._turn_local(s + ' Finger2', 'Z', -30); up()
        self.flex[s] = 1 if (t1 - t0).dot(p) > 0 else -1
        # Pulgar: Y local hacia la palma, Z local hacia el meñique.
        t0 = self._tip(s, 0)
        self._turn_local(s + ' Finger0', 'Y', 25); up(); t1 = self._tip(s, 0); self._turn_local(s + ' Finger0', 'Y', -25); up()
        self.th_y[s] = 1 if (t1 - t0).dot(p) > 0 else -1
        self._turn_local(s + ' Finger0', 'Z', 25); up(); t2 = self._tip(s, 0); self._turn_local(s + ' Finger0', 'Z', -25); up()
        self.th_z[s] = 1 if (t2 - t0).dot(-across) > 0 else -1
        R = self.M(s + ' Hand').to_3x3().normalized()
        self.palm_local[s] = R.inverted() @ p

    # ── marco de la mano ahora ──
    def frame(self, s):
        hand = self.P(s + ' Hand')
        d = (self.P(s + ' Finger2') - hand).normalized()
        p = (self.M(s + ' Hand').to_3x3().normalized() @ self.palm_local[s]); p = (p - d * p.dot(d)).normalized()
        a = (self.P(s + ' Finger1') - self.P(s + ' Finger4')); a = (a - d * a.dot(d) - p * a.dot(p)).normalized()
        return hand, d, a, p

    def _rotate_world(self, n, R3, about):
        b = self.pb(n); bpy.context.view_layer.update()
        M = self.arm.matrix_world @ b.matrix
        R = R3.to_4x4()
        b.matrix = self.arm.matrix_world.inverted() @ (Matrix.Translation(about) @ R @ Matrix.Translation(-about) @ M)
        bpy.context.view_layer.update()

    def orient(self, s, d_t, p_t, split=0.5):
        """Gira la muñeca para que los nudillos apunten a d_t y la palma mire a p_t. Parte del giro lo hace el antebrazo."""
        d_t = d_t.normalized(); p_t = (p_t - d_t * p_t.dot(d_t)).normalized()
        if split:
            elbow = self.P(s + ' Forearm'); wrist = self.P(s + ' Hand'); f = (wrist - elbow).normalized()
            _, d, a, p = self.frame(s)
            pc = (p - f * p.dot(f)); pt = (p_t - f * p_t.dot(f))
            if pc.length > 1e-4 and pt.length > 1e-4:
                pc.normalize(); pt.normalize()
                ang = math.atan2(f.dot(pc.cross(pt)), pc.dot(pt))
                self._rotate_world(s + ' Forearm', Matrix.Rotation(ang * split, 3, f), elbow)
        hand, d, a, p = self.frame(s)
        Fc = Matrix((d, p, d.cross(p))).transposed()
        Ft = Matrix((d_t, p_t, d_t.cross(p_t))).transposed()
        self._rotate_world(s + ' Hand', Ft @ Fc.transposed(), hand)

    def pose(self, s, name, amount=1.0):
        """Cierra los dedos según la postura (sumado a lo que ya traiga la animación)."""
        spec = POSES[name]; f = self.flex[s]
        for k, angs in spec['fingers'].items():
            for seg, ang in zip(('', '1', '2'), angs):
                self._turn_local('%s Finger%d%s' % (s, k, seg), 'Z', f * ang * amount)
        ty, tz, t1, t2 = spec['thumb']
        self._turn_local(s + ' Finger0', 'Y', self.th_y[s] * ty * amount)
        self._turn_local(s + ' Finger0', 'Z', self.th_z[s] * tz * amount)
        self._turn_local(s + ' Finger01', 'Z', self.th_z[s] * t1 * amount)
        self._turn_local(s + ' Finger02', 'Z', self.th_z[s] * t2 * amount)
        bpy.context.view_layer.update()

    def fist_center(self, s):
        """Centro del hueco del puño (por donde pasa el mango), con la mano ya cerrada."""
        _, d, a, p = self.frame(s)
        base = sum((self.P('%s Finger%d' % (s, k)) for k in (1, 2, 3, 4)), Vector()) / 4
        mid = sum((self.P('%s Finger%d1' % (s, k)) for k in (1, 2, 3, 4)), Vector()) / 4
        return base.lerp(mid, 0.5) + p * 0.006, a
