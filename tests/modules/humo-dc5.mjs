// DC5 — El punto 5 del contrato de accidentes-dc5.mjs: el humo de las averías (Sprint 22).
import { openCrashes } from '../support/choques.mjs';

export default async function run({ server, assert, test }) {
  const { load, race, close } = await openCrashes({ server, assert, bits: 4 }), S = await load('/src/scene3d/smokeLayer.ts');
  const MOTOR = '🔥 FALLO MOTOR V6';

  /** La capa sola: un coche que se avería rodando, se para y se queda hasta que se lo lleva la grúa. Lo que se ve (nubes vivas y lo espesas que son) en cada segundo. */
  const watch = (reason, { level = 'alto', still = false, small = false, sec = 30 } = {}) => {
    const scene = { level, addPreRace() {} }, layer = S.mountSmoke({ scene, circuitId: 'monza', still, small, heightAt: () => 0 }), log = []; let x = 0;
    for (let k = 0; k <= sec * 20; k++) {
      const t = k / 20, left = 25 - t; x += Math.max(0, 60 - t * 12) / 20; layer.frame({ cars: [{ id: 7, status: 'out', dnfReason: reason, isRetiredVisible: left > 0, retireTimer: left, isInPitLane: false, worldX: x, worldY: 0, worldAngle: 0 }], timeSec: 500 + t, clouds: 0 });
      const g = layer.points.geometry, at = g.getAttribute('position'), born = g.getAttribute('born'), now = still ? 0 : 500 + t; let n = 0, much = 0, behind = 0; for (let i = 0; i < at.count; i++) { const age = now - born.getX(i); if (age < 0 || age > 6) continue; n++; much += born.getY(i); if (at.getX(i) < x) behind++; }
      if (k % 20 === 0) log.push({ t, n, much, behind, at: [...at.data.array.slice(0, 27)].join(), clock: layer.points.material.uniforms.uT.value, seen: layer.points.visible });
    }
    layer.dispose(); return log;
  };

  await test('DC5.5: el humo de las averías', async () => {
    const motor = watch(MOTOR), box = ['⚙️ CAJA DE CAMBIOS', '🔌 FALLO MGU-K', '💧 PRESIÓN HIDRÁULICA'].map(r => watch(r)), none = [watch('SIN COMBUSTIBLE'), watch('💥 ACCIDENTE CONTRA MURO'), watch('🔄 TROMPO: COCHE CALADO')], most = l => Math.max(...l.map(x => x.much));
    assert(motor[1].n > 3 && motor.slice(1, 19).every(x => x.much > 0 && x.seen) && motor.every(x => x.behind === x.n), 'DC5: una avería de motor echa humo por detrás del coche desde que falla hasta que la grúa se lo lleva', motor.map(x => x.much.toFixed(0)).join(' '));
    const late = motor.slice(9, 27).map(x => x.much); assert(late.every((v, i) => i === 0 || v <= late[i - 1] + 0.5) && motor[18].much < most(motor) * 0.35 && motor.at(-1).n === 0, 'DC5: cada vez menos, y al final nada');
    assert(box.every(b => most(b) > 0 && most(b) < most(motor) * 0.4) && none.every(b => b.every(x => x.n === 0)), 'DC5: una de caja, eléctrica o hidráulica, poco; sin combustible, nada', JSON.stringify([most(motor), ...box.map(most)].map(Math.round)));
    const low = watch(MOTOR, { level: 'bajo' }), phone = watch(MOTOR, { level: 'medio', small: true }), calm = watch(MOTOR, { still: true }); assert(Math.max(...low.map(x => x.n)) < Math.max(...motor.map(x => x.n)) / 2 && Math.max(...low.map(x => x.n)) > 5 && Math.max(...phone.map(x => x.n)) < Math.max(...motor.map(x => x.n)) / 2, 'DC5: en calidad baja hay menos humo, y en el móvil también');
    assert(calm[8].n > 3 && calm.slice(8, 20).every(x => x.at === calm[8].at && x.clock === calm[8].clock && x.n === calm[8].n) && !calm.at(-1).seen, 'DC5: con «reducir movimiento» el humo está quieto', `${calm[8].n} nubes`);
    // Al volver atrás para la repetición, el mismo humo de entonces.
    const layer = S.mountSmoke({ scene: { level: 'alto', addPreRace() {} }, circuitId: 'monza', still: false, small: false, heightAt: () => 0 }); layer.seek(499); const held = layer.points.material.uniforms.uT.value; layer.seek(null); layer.dispose(); assert(held === 499, 'DC5: la repetición puede ver el humo de hace unos segundos');
  });

  await test('DC5.5: en la carrera, también para un invitado', async () => {
    // La capa de verdad. `shared`: lo que recibe un invitado, sin la lista de accidentes; la avería la sabe por el motivo del abandono.
    for (const shared of [false, true]) {
      const r = await race({ events: [], seconds: 0.5, shared }), last = r.log.at(-1).engine, id = r.id(3); let n = 0;
      for (let k = 0; k < 90; k++) r.layer.frame({ cars: last.map(c => (c.id === id ? { ...c, status: 'out', dnfReason: MOTOR, isRetiredVisible: true, retireTimer: 25 - k * 0.07, worldX: c.worldX + k } : c)), dt: 1 / 30, raceTimeSec: 200 + k * 0.07, aspect: 1.7, tv: false });
      const born = r.named('averia-humo')?.geometry.getAttribute('born'); for (let i = 0; i < (born?.count ?? 0); i++) if (born.getX(i) > 0) n++;
      assert(n > 20, `DC5: el humo sale en la carrera${shared ? ' de un invitado, que solo sabe el motivo del abandono' : ''}`, `${n} nubes`); r.layer.dispose();
    }
  });
  close();
}
