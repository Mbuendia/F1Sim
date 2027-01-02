// DC7 — Un helicóptero de verdad (Sprint 22). Contrato aprobado por el usuario el 01/01/2027 («Sí, apruébalo»):
// docs/design/dc7-helicoptero/propuesta.md. «Que parezca un helicóptero, no que siga perfectamente al coche».
//  1. Vuela con inercia: en los 23 circuitos a ×1, acelera 2,2 g como mucho el 95 % del tiempo y nunca más de 6; no pasa de 350 km/h.
//  2. No va clavado: se adelanta, va al lado y se queda atrás; entre 20 y 140 m del coche a ×1, y a 480 m como mucho a ×8.
//  3. El operador corrige con retraso: el coche se mueve por la imagen, pero nunca sale de su parte central, a ninguna velocidad ni zoom.
//  4. Vibra un poco: con el coche quieto, entre 0,3 y 2,5 píxeles de media, igual a ×1 que a ×8 y con zoom. Con «reducir movimiento», nada.
//  5. Sin saltos: al entrar, al cambiar de piloto, de velocidad, en pausa, en la vuelta de formación y con el coche parado.
//  6. El mismo vuelo a 30, 60 y 144 fotogramas por segundo, sin azar; las otras siete cámaras, iguales que antes.
//  7. Los planos de helicóptero de la televisión vuelan igual.
//  Los edificios, en helicoptero-sitios-dc7 y helicoptero-sitios-2-dc7.
import { createHash } from 'node:crypto';
import { openFlight, pct, mean, alarm, turn, FPS, SCALE } from '../support/helicoptero.mjs';

/** Lo que enseñan hoy las otras siete cámaras (huella tomada en ad6127f, antes de DC7); de la televisión, sus planos fijos. */
const OTHER_CAMERAS = 'a300680b038b20081526e826b6004d8022249716';
const SOME = ['monza', 'monaco', 'spa', 'las-vegas', 'hungaroring'];

export default async function run({ server, assert, test }) {
  const { ids, trackOf, carAt, groundOf, fly, motion, swing, shake, CameraDirector3D } = await openFlight(server);
  assert(ids.length === 23, 'DC7: se comprueban los 23 circuitos', String(ids.length));
  const flights = new Map(), lapOf = (id, speed = 1) => { const k = `${id}${speed}`; if (!flights.has(k)) flights.set(k, fly(id, { speed })); return flights.get(k); };
  const off = f => Math.max(Math.abs(f.x), Math.abs(f.y)), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  await test('DC7.1: vuela con inercia', () => {
    const hard = [], fast = [], climbs = [];
    for (const id of ids) {
      const { v, g, climb } = motion(lapOf(id)), g95 = pct(g, 0.95), top = Math.max(...g), kmh = Math.max(...v) * 3.6;
      if (g95 > 2.2 || top > 6) hard.push(`${id}: ${g95.toFixed(1)} g, con tirones de ${top.toFixed(1)}`);
      if (kmh > 350) fast.push(`${id}: ${kmh.toFixed(0)} km/h`);
      if (Math.max(...climb) > 12) climbs.push(`${id}: ${Math.max(...climb).toFixed(0)} m/s`);
    }
    assert(!hard.length, 'DC7.1: el 95 % del tiempo acelera 2,2 g como mucho, y nunca más de 6', `${hard.length} circuitos: ${alarm(hard)}`);
    assert(!fast.length, 'DC7.1: no pasa de 350 km/h', alarm(fast));
    assert(!climbs.length, 'DC7.1: no sube ni baja a más de 12 m/s', alarm(climbs));
  });

  await test('DC7.2: no va clavado al coche', () => {
    const sides = [], reach = [], lost = [], low = [];
    for (const id of ids) {
      const f = lapOf(id).slice(FPS), d = f.map(q => q.dist), seen = f.map(q => Math.abs(turn(q.a, Math.atan2(q.view.position.y - q.p.y, q.view.position.x - q.p.x))) * 180 / Math.PI), share = (a, b) => 100 * seen.filter(v => v >= a && v < b).length / seen.length;
      const [ahead, beside, behind] = [share(0, 60), share(60, 120), share(120, 181)];
      if (Math.min(ahead, beside, behind) < 8) sides.push(`${id}: delante ${ahead.toFixed(0)} %, al lado ${beside.toFixed(0)} %, detrás ${behind.toFixed(0)} %`);
      if (pct(d, 0.02) < 20 || pct(d, 0.98) > 140) reach.push(`${id}: de ${pct(d, 0.02).toFixed(0)} a ${pct(d, 0.98).toFixed(0)} m`);
      if (f.some(q => q.view.position.z - q.p.z < 30)) low.push(id);
      const eight = Math.max(...lapOf(id, 8).slice(FPS / 2).map(q => q.dist)); if (eight > 480) lost.push(`${id}: ${eight.toFixed(0)} m`);
    }
    assert(!sides.length, 'DC7.2: en una vuelta se le ve por delante, al lado y por detrás del coche, al menos el 8 % del tiempo cada cosa', `${sides.length} circuitos: ${alarm(sides)}`);
    assert(!reach.length, 'DC7.2: a ×1, entre 20 y 140 m del coche', alarm(reach));
    assert(!low.length, 'DC7.2: siempre a 30 m de alto o más sobre el coche', alarm(low));
    assert(!lost.length, 'DC7.2: a ×8, a 480 m como mucho', alarm(lost));
  });

  await test('DC7.3: el operador corrige con retraso', () => {
    const out = [], stiff = [], dizzy = [], zoomed = [];
    for (const id of ids) {
      for (const speed of [1, 2, 4, 8]) { const f = lapOf(id, speed).slice(FPS / 2), worst = Math.max(...f.map(off)); if (worst > 0.5 || f.some(q => !q.front)) out.push(`${id} ×${speed}: ${worst.toFixed(2)}`); }
      const o = lapOf(id).slice(FPS).map(off), swings = swing(lapOf(id)); if (pct(o, 0.95) - pct(o, 0.05) < 0.08 || mean(o) < 0.04) stiff.push(`${id}: se mueve ${(pct(o, 0.95) - pct(o, 0.05)).toFixed(2)}`);
      if (pct(swings, 0.95) > 120 || pct(swings, 0.99) > 250) dizzy.push(`${id}: ${pct(swings, 0.95).toFixed(0)} y ${pct(swings, 0.99).toFixed(0)} °/s`);
    }
    for (const id of SOME) { const f = fly(id, { lens: 4 }).slice(FPS), worst = Math.max(...f.map(off)); if (worst > 0.7) zoomed.push(`${id}: ${worst.toFixed(2)}`); }
    assert(!out.length, 'DC7.3: el coche, siempre en la mitad central de la imagen, a ×1, ×2, ×4 y ×8', `${out.length} casos: ${alarm(out)}`);
    assert(!stiff.length, 'DC7.3: pero no clavado en el centro: el encuadre llega un poco tarde', alarm(stiff));
    assert(!dizzy.length, 'DC7.3: la imagen no gira más de 120 °/s el 95 % del tiempo, ni más de 250 el 99 %', alarm(dizzy));
    assert(!zoomed.length, 'DC7.3: con el zoom al máximo tampoco se sale', alarm(zoomed));
  });

  await test('DC7.4: vibra un poco', () => {
    const still = (o = {}) => shake(fly('monza', { seconds: 12, pace: () => 0, ...o })), one = still(), eight = still({ speed: 8 }), zoom = still({ lens: 4 }), calm = still({ still: true }), text = s => `media ${mean(s).toFixed(2)}, máx. ${Math.max(...s).toFixed(1)} px`;
    assert(mean(one) >= 0.3 && mean(one) <= 2.5 && Math.max(...one) <= 6, 'DC7.4: con el coche quieto, la imagen vibra entre 0,3 y 2,5 píxeles de media y 6 como mucho (en 900 de alto)', text(one));
    assert(Math.abs(mean(eight) - mean(one)) <= mean(one) * 0.3 + 0.01 && Math.abs(mean(zoom) - mean(one)) <= mean(one) * 0.3 + 0.01 && mean(one) > 0.3, 'DC7.4: lo mismo a ×8 y con zoom', `×1 ${text(one)} · ×8 ${text(eight)} · zoom ${text(zoom)}`);
    // Con «reducir movimiento»: ni vibración ni órbita, pero sigue al coche con la misma suavidad.
    const ride = fly('monza', { still: true }), turns = fly('monza', { still: true, seconds: 12, pace: () => 0 }).slice(FPS), yaw = f => Math.atan2(f.view.position.y - f.p.y, f.view.position.x - f.p.x);
    assert(Math.max(...calm) < 0.05 && Math.abs(turn(yaw(turns[0]), yaw(turns[turns.length - 1]))) < 0.02 && pct(motion(ride).g, 0.95) <= 2.2, 'DC7.4: con «reducir movimiento», sin vibración ni órbita, y con la misma suavidad', text(calm));
  });

  await test('DC7.5: sin saltos', () => {
    const bad = [], note = (id, what, f) => bad.push(`${id}, ${what}: ${f}`);
    /** El mayor salto de la cámara entre dos fotogramas (m). */
    const hop = f => { let w = 0; for (let i = 1; i < f.length; i++) w = Math.max(w, far(f[i].view.position, f[i - 1].view.position)); return w; }, usual = speed => 110 * SCALE[speed] / FPS;
    for (const id of SOME) {
      const lap = trackOf(id).lapLengthMeters;
      // Al entrar: ya en vuelo, con el coche en el centro.
      const start = fly(id, { from: lap * 0.4, seconds: 2 }); if (start[0].dist > 140 || off(start[0]) > 0.3 || hop(start) > usual(1)) note(id, 'al entrar', `a ${start[0].dist.toFixed(0)} m, centro ${off(start[0]).toFixed(2)}, salto ${hop(start).toFixed(1)} m`);
      // De una velocidad a otra: sube o baja poco a poco.
      const a = fly(id, { seconds: 4 }), b = fly(id, { speed: 8, from: a.m, seconds: 3, rig: a.rig }), jump = far(a[a.length - 1].view.position, b[0].view.position); if (jump > usual(8) || hop(b) > usual(8) * 1.5) note(id, 'de ×1 a ×8', `${jump.toFixed(0)} y ${hop(b).toFixed(0)} m`);
      // En pausa no se mueve, y al seguir no salta.
      const p = fly(id, { seconds: 6, each: (o, t) => { o.paused = t >= 2 && t < 4; } }), frozen = p.slice(2 * FPS + 1, 4 * FPS - 1); if (frozen.some(f => far(f.view.position, frozen[0].view.position) + far(f.view.target, frozen[0].view.target) > 1e-9) || hop(p) > usual(1)) note(id, 'en pausa', `salto ${hop(p).toFixed(1)} m`);
      // Otro piloto: a 60 m, vuela hasta él; en la otra punta del circuito, corte con el coche ya centrado.
      const here = carAt(id, lap * 0.3).car, away = Array.from({ length: 40 }, (_, i) => lap * (i + 1) / 41).map(g => ({ g, c: carAt(id, lap * 0.3 + g).car })).sort((u, w) => Math.hypot(w.c.worldX - here.worldX, w.c.worldY - here.worldY) - Math.hypot(u.c.worldX - here.worldX, u.c.worldY - here.worldY))[0].g;
      for (const gap of [60, away]) { const q = fly(id, { from: lap * 0.3, seconds: 6, each: (o, t) => { const m = trackOf(id).lapLengthMeters * o.cars[0].trackT; o.cars.push(carAt(id, m + gap, 2).car); o.selected = t >= 3 ? 2 : 1; } }), i = 3 * FPS, moved = far(q[i].view.position, q[i - 1].view.position), later = q.slice(i + 1.5 * FPS);
        if (gap === 60 ? moved > usual(1) : off(q[i]) > 0.3 || q[i].dist > 140) note(id, `otro piloto a ${gap.toFixed(0)} m`, `movido ${moved.toFixed(0)} m, centro ${off(q[i]).toFixed(2)}`); if (later.some(f => off(f) > 0.5)) note(id, `otro piloto a ${gap.toFixed(0)} m`, 'al segundo y medio sigue fuera del centro'); }
      // En la vuelta de formación el reloj de carrera no corre y los coches van a menos de la mitad.
      const roll = fly(id, { clock: false, pace: () => 0.4, seconds: 40 }).slice(FPS); if (roll.some(f => f.dist > 140 || off(f) > 0.5) || Math.max(...roll.map(f => f.dist)) - Math.min(...roll.map(f => f.dist)) < 5) note(id, 'vuelta de formación', `hasta ${Math.max(...roll.map(f => f.dist)).toFixed(0)} m`);
      // Un coche que frena y se queda parado: no lo pierde ni da tirones, y sigue dando vueltas a su alrededor.
      const stop = fly(id, { from: lap * 0.2, seconds: 20, pace: t => Math.max(0, 1 - Math.max(0, t - 3) / 1.5) }), rest = stop.slice(-5 * FPS), yaw = f => Math.atan2(f.view.position.y - f.p.y, f.view.position.x - f.p.x), orbit = rest.slice(1).reduce((a, f, i) => a + Math.abs(turn(yaw(rest[i]), yaw(f))), 0) * 180 / Math.PI / 5; if (stop.some(f => f.dist > 220 || off(f) > 0.5) || hop(stop) > usual(1) || orbit < 1 || orbit > 15) note(id, 'coche parado', `hasta ${Math.max(...stop.map(f => f.dist)).toFixed(0)} m, gira ${orbit.toFixed(1)} °/s`);
    }
    assert(!bad.length, 'DC7.5: al entrar, al cambiar de velocidad o de piloto, en pausa, en la vuelta de formación y con el coche parado', `${bad.length} casos: ${alarm(bad)}`);
  });

  await test('DC7.6: siempre el mismo vuelo, y lo demás igual', () => {
    const apart = [], random = Math.random; let asked = 0;
    for (const id of SOME) { const every = fps => { const f = fly(id, { fps, seconds: 30 }); return Array.from({ length: 29 }, (_, s) => f[Math.min(f.length - 1, (s + 1) * fps - 1)].view.position); }, base = every(60); for (const fps of [30, 144]) { const worst = Math.max(...every(fps).map((p, i) => far(p, base[i]))); if (!(worst <= 8)) apart.push(`${id} a ${fps}: ${worst.toFixed(1)} m`); } }
    assert(!apart.length, 'DC7.6: a 30, 60 y 144 fotogramas por segundo pasa por los mismos sitios (8 m de margen)', alarm(apart));
    Math.random = () => { asked++; return random(); }; try { fly('monza', { seconds: 20 }); } finally { Math.random = random; }
    const again = JSON.stringify(fly('monza', { seconds: 20 }).map(f => f.view)) === JSON.stringify(fly('monza', { seconds: 20 }).map(f => f.view));
    assert(!asked && again, 'DC7.6: no usa el azar (es el del motor de la carrera) y dos veces lo mismo sale igual', `${asked} tiradas`);
    const hash = createHash('sha1'), r = p => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`;
    for (const id of SOME) for (const mode of ['vista', 'cenital', 'cenital-giro', 'persecucion', 'tv', 'a-bordo', 'libre']) for (const speed of [1, 8]) for (const f of fly(id, { mode, speed, laps: 0.5 }).filter((_, i) => i % 15 === 0)) hash.update(mode === 'tv' && f.flying ? `${f.shot}` : `${r(f.view.position)} ${r(f.view.target)} ${f.view.fov.toFixed(2)}`);
    const got = hash.digest('hex'); assert(got === OTHER_CAMERAS, 'DC7.6: las otras siete cámaras enseñan exactamente lo de antes', got);
  });

  await test('DC7.7: el helicóptero de la televisión', () => {
    const stiff = [], lost = []; let shots = 0;
    for (const id of ids) {
      const f = fly(id, { mode: 'tv', laps: 2 }), runs = []; for (const q of f) { const last = runs[runs.length - 1]; if (last && last[0].shot === q.shot) last.push(q); else runs.push([q]); }
      for (const s of runs.filter(q => q[0].flying && q.length > 2 * FPS)) { shots++; const away = s.map(q => ({ x: q.view.position.x - q.p.x, y: q.view.position.y - q.p.y })), moved = Math.max(...away.map(o => Math.hypot(o.x - away[0].x, o.y - away[0].y))); if (moved < 5) stiff.push(`${id}: ${moved.toFixed(1)} m`); if (s.some(q => off(q) > 0.5 || q.dist > 160)) lost.push(id); }
    }
    assert(shots >= 10 && !stiff.length, 'DC7.7: en la televisión tampoco va clavado al coche', `${stiff.length} de ${shots} planos: ${alarm(stiff)}`);
    assert(!lost.length, 'DC7.7: y el coche sigue en la mitad central, a 160 m como mucho', alarm(lost));
  });

  await test('DC7.8: lo que cuesta', () => {
    const ground = groundOf('monaco'), track = trackOf('monaco'), cars = Array.from({ length: 1200 }, (_, i) => carAt('monaco', i * 2.5).car), director = new CameraDirector3D(track, 'monaco', { mode3d: 'helicoptero' }), took = [];
    for (const [i, car] of cars.entries()) { const t = performance.now(); director.view([car], 1, 100 + i * SCALE[1] / FPS, 1 / FPS, 16 / 9, c => ground(c.worldX, c.worldY)); took.push(performance.now() - t); }
    assert(took[0] <= 50 && pct(took.slice(1), 0.5) <= 0.2, 'DC7.8: al entrar no para la imagen más de 50 ms, y luego cuesta 0,2 ms por fotograma como mucho', `${took[0].toFixed(1)} ms y ${pct(took.slice(1), 0.5).toFixed(3)} ms`);
  });
}
