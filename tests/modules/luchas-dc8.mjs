// DC8 — Multicámara de las luchas (Sprint 22): cuándo hay una lucha. Contrato aprobado por el usuario el 02/01/2027 («si») con las cinco opciones
// recomendadas: docs/design/dc8-multicamara/propuesta.md.
//  1. La señal. La pantalla y los invitados saben qué coches atacan. Sin ataques, el mensaje es idéntico al de hoy; con ataques, 1.500 bytes como
//     mucho con 20 coches. Sin la señal (un anfitrión con la versión anterior) no falla nada y se siguen viendo los que van en paralelo.
//  2. Se abre. Con un ataque de 0,3 s de carrera o más; con dos coches a menos de 6,5 m de largo y más de 1,2 m de lado; y cuando se cambian el
//     puesto. El texto pasa de «Ataca» a «En paralelo» y a «Adelanta».
//  3. No se abre. Con un coche pegado a otro durante una vuelta sin atacar, ni con doblados, boxes, coches fuera de la pista, banderas amarillas,
//     Safety Car, la salida hasta la primera curva, la vuelta de formación o después de la meta. Tampoco a ×4, a ×8 ni en pausa.
//  4. Trenes y sitio. Ocho coches seguidos con dos ataques abren un recuadro. Con cinco luchas separadas salen tres en ordenador y uno en móvil:
//     primero las de tus pilotos y luego la más adelantada. La del coche seguido, solo si le atacan a él.
//  5. Cuánto dura. 4 segundos reales o más a ×1 y a ×2, y se cierra entre 1,5 y 2 segundos después de la última acción. No se abre y se cierra dos
//     veces seguidas por la misma lucha en menos de 3 segundos.
//  6. Carreras de verdad: en luchas-carreras-dc8.mjs (corre seis carreras y no cabe aquí).
import { openFights, ready, PASS, PACE, FIGHT_FILES, line } from '../support/luchas.mjs';
import { raceFactory } from '../support/race.mjs';
import { existsSync } from 'node:fs';

export default async function run({ server, assert, test }) {
  const { load, play, duel, group, trackOf, viewOf, carAt, firstCornerT } = await openFights(server), { EngineHost } = await load('/src/engine/EngineHost.ts'), { fastView, decodeFast } = await load('/src/engine/RaceView.ts');

  await test('DC8.1: la señal', async () => {
    const sim = (await raceFactory(server))('monza', 20), host = new EngineHost(sim), same = () => JSON.stringify(host.fastView()) === JSON.stringify(fastView(sim));
    sim.cars.forEach((c, i) => { c.progress = 22.2 - i * 0.001; c.trackT = 0.2 - i * 0.001; c.isOvertaking = false; c.worldX = -1234.5 - i; c.worldY = 4321.5; c.telemetry = { ...c.telemetry, rpm: 12999, brake: 1 }; });
    assert(same() && !('a' in host.fastView()), 'DC8: sin ataques, el mensaje es idéntico al de hoy');
    Object.assign(sim.cars[4], { isOvertaking: true, attackTargetId: sim.cars[3].id }); Object.assign(sim.cars[9], { isOvertaking: true, attackTargetId: null });
    const v = host.fastView(); assert(JSON.stringify(v.a) === JSON.stringify([sim.cars[4].id, sim.cars[3].id, sim.cars[9].id, sim.cars[8].id]), 'DC8: con ataques dice quién ataca a quién; sin objetivo apuntado, al de delante', JSON.stringify(v.a));
    assert(JSON.stringify({ ...v, a: undefined }) === JSON.stringify(fastView(sim)) && decodeFast(v).length === 20, 'DC8: y lo demás no cambia: quien no la conoce, la ignora');
    sim.cars.forEach((c, i) => { c.isOvertaking = i > 0; c.attackTargetId = i ? sim.cars[i - 1].id : null; }); const bytes = JSON.stringify(host.fastView()).length; assert(bytes <= 1500, 'DC8: con 20 coches y todos atacando, 1.500 bytes como mucho', `${bytes} bytes`);
    // Llega entera a quien mira: por el canal directo, por el respaldo (la base de datos no guarda listas vacías) y al almacén de la pantalla.
    const { toDb, fromDb } = await load('/src/net/dbSafe.ts'), { createRaceStore } = await load('/src/state/raceStore.ts'), store = createRaceStore(); store.getState().receive({ type: 'fast', view: fromDb(toDb(structuredClone(v))) }, 1);
    assert(store.getState().fast.a?.join() === v.a.join(), 'DC8: los invitados la reciben');
    if (!ready()) return assert(false, 'DC8: existen el detector, el sitio, la cámara, la capa y los recuadros', FIGHT_FILES.filter(f => !existsSync(f)).join(', '));
    const old = play({ ...duel(), attacks: () => [] }); assert(old.lives.length === 1 && old.lives[0].states.join() === 'paralelo,adelanta' && old.lives[0].from > 3, 'DC8: sin la señal de un anfitrión anterior se siguen viendo los que van en paralelo', JSON.stringify(old.lives));
  });
  if (!ready()) return;

  await test('DC8.2: se abre', () => {
    const full = play(duel()), l = full.lives[0]; assert(full.lives.length === 1 && l.cars.join() === '1,2' && l.states.join() === 'ataca,paralelo,adelanta', 'DC8: el texto pasa de «Ataca» a «En paralelo» y a «Adelanta»', JSON.stringify(full.lives));
    const late = (l.from - 2) * PACE[1]; assert(late >= 0.25 && late <= 0.45, 'DC8: se abre a los 0,3 s de carrera de ataque', late.toFixed(2));
    const brief = d => play({ ...duel({ gap: () => 12, attack: t => t >= 2 && t < 2 + d / PACE[1] }), seconds: 6 }).lives.length; assert(brief(0.2) === 0 && brief(0.4) === 1, 'DC8: un amago más corto no lo abre', `${brief(0.2)} y ${brief(0.4)}`);
    const side = (gap, lat) => play({ ...duel({ gap: () => gap, lat: () => lat, attack: () => false }), seconds: 3 }).lives.length; assert(side(6, 1.5) === 1 && side(7, 1.5) === 0 && side(6, 1) === 0, 'DC8: en paralelo es a menos de 6,5 m de largo y más de 1,2 m de lado', [side(6, 1.5), side(7, 1.5), side(6, 1)].join());
    // En una horquilla, dos coches en fila no van en paralelo aunque el giro los separe de lado.
    const bends = []; for (const at of trackOf('monaco').corners.map(c => c.t)) if (play({ circuit: 'monaco', from: 3 + at - 0.01, kmh: 60, ...duel({ gap: () => 6, attack: () => false }), seconds: 2.5 }).lives.length) bends.push(at.toFixed(2)); assert(!bends.length, 'DC8: dos coches en fila en una horquilla no cuentan', bends.join(', '));
    const swap = play({ ...duel({ gap: line([[0, 5], [3, 3], [3.5, -3], [4, -8]]), attack: () => false }), seconds: 6 }), s = swap.lives[0]; assert(swap.lives.length === 1 && s.states.join() === 'adelanta' && s.cars.join() === '1,2' && Math.abs(s.from - 3.25) < 0.1, 'DC8: también cuando se cambian el puesto sin más', JSON.stringify(swap.lives));
    const guest = play({ ...duel(), rate: 15, speed: 2 }); assert(guest.lives.length === 1 && guest.lives[0].from < 2.2, 'DC8: a un invitado (15 vistas por segundo) se le abre igual', JSON.stringify(guest.lives));
    // Si el pasado contraataca, es él quien ataca.
    const back = play({ ...duel({ ...PASS, gap: line([[0, 14], [2, 13], [3, 8], [4.2, 0], [5, -8], [6, -8], [7, -3], [8, 4], [9, 12]]) }), attacks: t => (PASS.attack(t) ? [[1, 2]] : t > 5.5 && t < 7.4 ? [[2, 1]] : []), seconds: 11 }), then = back.at(6.5).fights[0]; assert(back.lives.length === 1 && then?.attacker === 2 && then.target === 1 && back.at(8.5).fights[0]?.state === 'adelanta', 'DC8: y si el otro contraataca, es él quien ataca, en el mismo recuadro', JSON.stringify(then));
  });

  await test('DC8.3: no se abre', () => {
    const T = trackOf('monza'), lap = T.lapLengthMeters, half = (T.trackWidthMeters || 12) / 2, turn1 = firstCornerT(T.corners), yes = duel(), none = { 'un coche pegado a otro durante una vuelta sin atacar': { ...duel({ gap: () => 8, lat: () => 0.5, attack: () => false }), seconds: lap / 69.4 / PACE[1] + 1 } };
    const change = fix => ({ ...yes, cars: (t, m) => yes.cars(t, m).map(c => ({ ...c, ...fix(c) })) });
    none['un doblado con bandera azul'] = change(c => (c.id === 2 ? { blue: true } : {}));
    none['un doblado, una vuelta por detrás'] = change(c => (c.id === 2 ? { m: c.m - lap } : {}));
    none['el que ataca, en boxes'] = change(c => (c.id === 1 ? { pit: true } : {})); none['el atacado, en boxes'] = change(c => (c.id === 2 ? { pit: true, status: 'pit' } : {}));
    none['un coche fuera de la pista'] = change(c => (c.id === 2 ? { lat: half + 2.5 } : {})); none['un coche accidentado'] = { ...yes, slow: { crashes: [[1, 2, 'trompo', 0.3, 9]] } }; none['un coche retirado'] = change(c => (c.id === 2 ? { status: 'out' } : {}));
    none['bandera amarilla'] = { ...yes, slow: { flag: 'yellow', sectorFlags: ['yellow', 'green', 'green'] } }; none['amarilla en su sector'] = { ...yes, from: 3.1, seconds: 6, slow: { sectorFlags: ['yellow', 'green', 'green'] } };
    for (const flag of ['sc', 'vsc', 'red']) none[`bandera «${flag}»`] = { ...yes, slow: { flag } };
    none['la salida, antes de la primera curva'] = { ...yes, from: 0.001, kmh: turn1 * lap * 0.9 / 5 / PACE[1] * 3.6, seconds: 5 };
    none['la vuelta de formación'] = { ...yes, slow: { light: 'formation-lap' } }; none['la parrilla'] = { ...yes, slow: { light: 'idle' } }; none['la carrera acabada'] = { ...yes, slow: { finished: true } }; none['un coche que ya ha cruzado la meta'] = change(c => (c.id === 2 ? { status: 'finished' } : {}));
    none['a ×4'] = { ...yes, speed: 4 }; none['a ×8'] = { ...yes, speed: 8 }; none['en pausa'] = { ...yes, slow: { paused: true } }; none['con otra cosa en la pantalla'] = { ...yes, busy: () => true };
    const bad = Object.entries(none).filter(([, o]) => play(o).lives.length).map(([n]) => n); assert(!bad.length, 'DC8: no se abre en ninguno de estos casos', bad.join(' · '));
    assert(play({ ...yes, from: turn1 + 0.05 }).lives.length === 1 && play({ ...yes, slow: { sectorFlags: ['green', 'green', 'yellow'] } }).lives.length === 1, 'DC8: pasada la primera curva de la salida, sí; y con amarilla en otro sector, también');
    const faster = play({ ...yes, speed: t => (t < 3 ? 1 : 4) }); assert(faster.at(2.9).fights.length === 1 && !faster.at(3.1).fights.length, 'DC8: al pasar a ×4 se cierran');
    const held = play({ ...yes, slow: t => ({ paused: t > 3 && t < 9 }), cars: (t, m) => yes.cars(t > 9 ? t - 6 : Math.min(t, 3), m), attacks: t => yes.attacks(t > 9 ? t - 6 : Math.min(t, 3)), seconds: 14 }), frozen = new Set(held.log.filter(x => x.t > 3.05 && x.t < 8.95).map(x => JSON.stringify(x.fights))); assert(held.lives.length === 1 && frozen.size === 1 && held.lives[0].to > 10, 'DC8: en pausa, los que hay se quedan como estaban y luego siguen', String(frozen.size));
  });

  await test('DC8.4: trenes y sitio', () => {
    const queue = { cars: (t, m) => Array.from({ length: 8 }, (_, i) => ({ id: i + 1, m: m - i * 12 + (i === 2 || i === 6 ? Math.max(0, Math.min(7, (t - 2) * 6)) : 0), lat: i === 2 || i === 6 ? 2 : 0 })), attacks: t => (t > 2 && t < 5 ? [[3, 2], [7, 6]] : []) }, train = play(queue);
    assert(train.most === 1 && train.lives[0].cars.join() === '3,2', 'DC8: ocho coches seguidos con dos ataques abren un recuadro, el del más adelantado', JSON.stringify(train.lives));
    const five = group([0, 1, 2, 3, 4].map(i => duel(PASS, [i * 2 + 1, i * 2 + 2], -i * 300))), names = r => r.lives.filter(l => l.from < 2.3).map(l => l.cars[0]).sort((a, b) => a - b).join();
    assert(names(play(five)) === '1,3,5' && names(play({ ...five, max: 1 })) === '1', 'DC8: con cinco luchas, tres en ordenador y una en móvil, las más adelantadas', `${names(play(five))} y ${names(play({ ...five, max: 1 }))}`);
    assert(names(play({ ...five, own: [8] })) === '1,3,7' && names(play({ ...five, own: [9], max: 1 })) === '9', 'DC8: primero las de tus pilotos, ataquen o se defiendan', names(play({ ...five, own: [8] })));
    const slots = play(five); assert(slots.log.every(x => new Set(x.fights.map(f => f.slot)).size === x.fights.length && x.fights.every(f => f.slot >= 0 && f.slot < 3)) && slots.lives.every(l => new Set(slots.log.flatMap(x => x.fights.filter(f => f.id === l.id).map(f => f.slot))).size === 1), 'DC8: cada recuadro conserva su sitio mientras está');
    assert(!play({ ...duel(), followed: 1 }).lives.length && play({ ...duel(), followed: 2 }).lives.length === 1, 'DC8: la del coche que sigues, solo si le atacan a él');
    const picked = play({ ...duel(), followed: t => (t < 3 ? null : 1) }); assert(picked.at(2.9).fights.length === 1 && !picked.at(3.1).fights.length && picked.lives.length === 1, 'DC8: al ponerte a seguir al que ataca, su recuadro se cierra: ya lo ves en grande');
    const fewer = play({ ...five, max: t => (t < 3 ? 3 : 1) }); assert(fewer.at(2.9).fights.length === 3 && fewer.at(3.1).fights.length === 1, 'DC8: si deja de haber sitio, se quedan los que caben');
  });

  await test('DC8.5: cuánto dura', () => {
    for (const speed of [1, 2]) {
      const short = play({ ...duel({ gap: () => 12, attack: t => t >= 2 && t < 2.5 }), speed, seconds: 12 }).lives[0], long = play({ ...duel({ gap: () => 12, attack: t => t >= 2 && t < 8 }), speed, seconds: 14 }).lives[0];
      assert(short.to - short.from >= 3.95 && short.to - short.from <= 4.3, `DC8: a ×${speed}, un ataque corto se ve 4 s`, (short.to - short.from).toFixed(2)); assert(long.to - 8 >= 1.45 && long.to - 8 <= 2, `DC8: y a ×${speed} se cierra entre 1,5 y 2 s después de la última acción`, (long.to - 8).toFixed(2));
    }
    const again = play({ ...duel({ gap: () => 12, attack: t => (t >= 2 && t < 2.5) || (t >= 6.5 && t < 12) }), seconds: 16 }), [a, b] = again.lives; assert(again.lives.length === 2 && b.from - a.to >= 3 && b.from - a.to < 3.3, 'DC8: la misma lucha no se abre y se cierra dos veces en menos de 3 s', JSON.stringify(again.lives));
    // Con uno de los dos fuera (boxes), el recuadro acaba sus 4 segundos con el que queda.
    const y = duel(), gone = play({ ...y, cars: (t, m) => y.cars(t, m).map(c => (c.id === 2 && t > 3 ? { ...c, pit: true, status: 'pit' } : c)) }).lives[0]; assert(gone.to - gone.from >= 3.95 && gone.to - gone.from < 4.3, 'DC8: también si uno se va a boxes a mitad', (gone.to - gone.from).toFixed(2));
    const words = play({ ...duel({ gap: t => 6.5 + Math.sin(t * 9) * 0.4, lat: () => 2, attack: t => t > 1 }), seconds: 8 }).lives[0]; assert(words.states.length <= 3, 'DC8: el texto no parpadea cuando van justo en el límite', words.states.join());
  });
}
