// PF5 — Partir el motor de carrera (Sprint 8). Contrato escrito el 29/10/2026 en el modo sin permisos que pide el usuario
// ese día (opción recomendada en cada decisión).
//  1. Misma semilla, misma carrera: tres sprints completos (seco en Monza; chubasco y Safety Car en Mónaco; VSC, roja,
//     orden de equipo y orden de boxes en Spa) dejan el motor exactamente en el mismo estado que antes (huella SHA-256
//     de createSnapshot, tomada el 29/10/2026 antes de tocar nada).
//  2. Partido en módulos en src/simulation/race/: el paso de cada coche (ritmo, adelantamientos, boxes en pista),
//     neutralizaciones (Safety Car, VSC, roja), clima, órdenes de equipo, muro (estratega y órdenes del jugador) y
//     salida y resultado; RaceSimulation los usa.
//  3. RaceSimulation.ts baja al menos un 40 % (de 4.064 líneas a 2.440 como mucho).
//  4. Nada cambia hacia fuera: los mismos métodos y propiedades en la clase (lista guardada antes de partirla).
import { readFileSync, existsSync } from 'node:fs';
import { raceFingerprints } from '../support/race-fingerprint.mjs';

// [CA6, autorizado por el usuario el 07/11/2026] Cada parada guarda además su motivo, la media de la carrera y los mecánicos:
// cambian las huellas de Mónaco y Spa. Quitando esos campos salen bit a bit las de antes (f37fa7c0… y fa37c2c9…): las carreras son
// idénticas.
// [CR2/CR10, autorizado por el usuario el 12/11/2026] El trazado de Spa cambió a propósito (La Source abierta y dos tramos
// llevados al real en CR2; eje a paso uniforme en CR10): cambia la huella de Spa. Monza y Mónaco siguen idénticas.
// [VS3, autorizado por el usuario el 13/11/2026] Cada circuito sale con su temperatura de pista y el asfalto calienta o
// enfría los neumáticos: cambian las tres huellas. Forzando la temperatura de antes (38,5 °C) salen bit a bit las
// anteriores (3382658b…, 5ac23726… y cb8d7d78…): lo comprueba tests/modules/track-temp-vs3.mjs.
// [ES2, autorizado por el usuario el 20/11/2026 («Sí, cámbialos»)] El pit lane de cada circuito se calibra con la realidad (líneas del limitador propias y vía de entrada a
// fondo hasta la línea): cambian las huellas de Mónaco y Spa, que paran en boxes (antes b060bf36… y 567324ab…). Monza,
// sin paradas, sigue idéntica.
// [ES7, autorizado por el usuario el 26/11/2026 («Sí, cámbialas»)] En la carrera con lluvia el muro propone «Plan lluvia» a los coches del jugador y esas propuestas van en el
// estado: cambia la huella de Mónaco (antes b3afbbef…). Sin las propuestas la carrera sale idéntica (comprobado). Monza y Spa, igual.
// [MD25, autorizado por el usuario el 03/12/2026 («Sí, actualízalos»)] Diferencia real entre compuestos y estrés de neumáticos de cada circuito:
// cambian las tres huellas (antes 465b6e28…, b8c8c890… y 51788a0c…).
// [MD26, autorizado por el usuario el 03/12/2026 («Sí, actualízalas»)] Errores de pilotaje con la frecuencia de cada circuito y Safety Car o VSC según
// el tipo de incidente: cambian las tres huellas (antes 4801e119…, ee34422b… y 43f346f0…).
// [GP6, autorizado por el usuario el 18/12/2026 («Sí, empieza»)] Arranque con reacción y tracción, carrera en paralelo hasta la
// curva 1, toques, vuelta de formación que calienta y salida de cada rival con la semilla: cambian las huellas de
// monza-seco, monaco-lluvia-sc, spa-vsc-roja-ordenes (antes 76a4b567…, 18e41fab…, 57742608…).
// [DC1, autorizado por el usuario el 01/01/2027 («Sí, apruébalas»)] La grúa retira el coche parado y el Safety Car se va cuando acaba: cambian las dos
// carreras con incidentes, Mónaco y Spa (antes 3349f53e… y e80d3dbb…). Monza, sin ninguno, sigue idéntica.
// [DC5, autorizado por el usuario el 01/01/2027 («Sí, apruébalas»)] Los errores de pilotaje pasan a la curva que toca: cambia Mónaco, que tiene dos (antes cdbe8d0e…).
// La carrera es idéntica hasta el primero, en el segundo 1.984 (comprobado con el motor de antes). Monza y Spa, sin errores de ese tipo, siguen iguales.
const BEFORE = {
  'monza-seco': 'd4794617246b80077316ef633a38dcb489ee73ecfb19968fa9d05737a778740e',
  'monaco-lluvia-sc': 'd4cd1fee1f41df027993fbf31542410b7131ea7b6f66c16fc20194657cd6b24d',
  'spa-vsc-roja-ordenes': '475ffd354e49fa6288f287673c450412f635f246ba29dcd18031cec4511f9ebc',
};
const MODULES = ['carStep', 'neutralization', 'weather', 'teamOrders', 'wall', 'startAndResult'];

export default async function run({ server, assert, test }) {
  await test('PF5.1: misma semilla, misma carrera', async () => {
    const now = await raceFingerprints(server);
    for (const [id, hash] of Object.entries(BEFORE)) {
      assert(now[id]?.finished === true, 'PF5: la carrera de prueba llega al final', id);
      assert(now[id]?.hash === hash, 'PF5: el motor acaba exactamente igual que antes de partirlo', `${id}: ${now[id]?.hash}`);
    }
    assert(Object.values(now['spa-vsc-roja-ordenes'].done).filter(Boolean).length === 4 && now['monaco-lluvia-sc'].done.sc, 'PF5: las carreras pasan por Safety Car, VSC, roja y órdenes');
  });

  await test('PF5.2: módulos', () => {
    const sim = readFileSync('src/simulation/RaceSimulation.ts', 'utf8');
    for (const m of MODULES) {
      assert(existsSync(`src/simulation/race/${m}.ts`), 'PF5: existe el módulo', m);
      assert(new RegExp(`from ['"][.]/race/${m}['"]`).test(sim), 'PF5: RaceSimulation usa el módulo', m);
    }
  });

  await test('PF5.3: RaceSimulation más corto', () => {
    const lines = readFileSync('src/simulation/RaceSimulation.ts', 'utf8').split(/\r?\n/).length;
    assert(lines <= 2440, 'PF5: RaceSimulation.ts baja al menos un 40 % (2.440 líneas como mucho)', String(lines));
  });

  await test('PF5.4: nada cambia hacia fuera', async () => {
    const api = JSON.parse(readFileSync('tests/fixtures/race-simulation-api.json', 'utf8'));
    const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
    const proto = Object.getOwnPropertyNames(RaceSimulation.prototype).sort();
    const missing = api.prototype.filter(n => !proto.includes(n));
    assert(missing.length === 0, 'PF5: la clase conserva todos sus métodos y propiedades', missing.join(', '));
    const statics = Object.getOwnPropertyNames(RaceSimulation).sort();
    assert(api.static.every(n => statics.includes(n)), 'PF5: y sus constantes y funciones estáticas');
  });
}
