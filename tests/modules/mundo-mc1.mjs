// MC — El mundo de cada circuito (la «opción 2» de la muestra, en los 23 circuitos y con aspecto propio en cada uno).
// Contrato acordado con el usuario el 24/12/2026 (propuesta y tabla de circuitos en docs/design/mundo-mc.md).
//  MC1. Carácter propio: cada circuito tiene su ficha (circuitCharacter) con su edificio de boxes, fachadas, suelo, plantas, luz,
//       asfalto y público. No hay dos edificios de boxes iguales y dos circuitos cualesquiera comparten como mucho la mitad de los rasgos.
//       Cada uno enseña al menos tres sitios reconocibles, con su fuente pública (OpenStreetMap, Wikimedia Commons o Wikipedia).
//  MC2. Nada estorba: ni edificios, ni gradas, ni árboles, ni farolas sobre la pista, el carril de boxes o la zona de trabajo. En los
//       circuitos de ciudad no queda tierra ni césped a menos de 15 m de la pista, salvo jardines de verdad (con su fuente).
//  MC3. Cámaras de TV: el coche queda tapado como mucho en el 5 % de la vuelta en cada circuito (los túneles no cuentan), con las mismas
//       cámaras en las tres calidades.
//  MC4. Boxes: nada sólido cruza el carril de punta a punta; los garajes miran al carril, y en Mónaco además al puerto (el edificio da la
//       espalda a la recta); entrada y salida llevan raya, flechas y cartel, y el cartel de entrada se ve desde la pista 60 m antes.
//  MC5. Paradas: el código que para los coches no cambia, y alrededor de cada cajón hay sitio libre para el coche y sus mecánicos.
//       (La parada en sí la siguen vigilando repaso-3d-rv2, double-stack, pit-stop y los demás módulos de boxes, sin tocarlos.)
//  MC6. Lluvia: mojar la pista solo mueve valores; no prepara materiales nuevos, que es lo que hoy congela la imagen.
//  MC7. Coste: en calidad alta, 450 llamadas de dibujo y 3,5 millones de triángulos como mucho; en media y baja, 250 llamadas (el límite de
//       siempre) y 1,2 y 0,5 millones. Cada circuito descarga solo lo suyo: 400 KB como mucho, más 2.500 KB comunes a todos.
//  Nada más cambia: ni menús, ni coches, ni liveries, ni el motor de carrera. De eso responden los módulos que ya existen
//  (race-split-pf5, repaso-3d-rv2, double-stack, pit-stop, los de liveries…), que tienen que seguir en verde sin tocarlos.
//  Por lo que tardan, MC2 a MC5 y lo que se dibuja de MC7 van aparte, repartidos por circuitos: mundo-circuitos-1-mc1 a mundo-circuitos-6-mc1.
import { statSync } from 'node:fs';
import { COMMON_KB, openWorlds, OWN_KB, SOURCE, TRAITS } from '../support/mundo.mjs';

export default async function run({ server, assert, test }) {
  const { ids, planOf, alarm, circuitCharacter, buildWorld } = await openWorlds(server);

  await test('MC1: carácter propio', () => {
    assert(ids.length === 23, 'MC1: los 23 circuitos', String(ids.length));
    assert(typeof circuitCharacter === 'function', 'MC1: src/scene3d/world/character.ts da la ficha de cada circuito');
    const cards = Object.fromEntries(ids.map(id => [id, circuitCharacter(id)])), key = v => JSON.stringify(v);
    const lacking = ids.filter(id => !cards[id] || TRAITS.some(k => cards[id][k] === undefined));
    assert(!lacking.length, 'MC1: cada ficha tiene boxes, fachadas, suelo, plantas, luz, asfalto y público', alarm(lacking));
    const twins = [], alike = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = cards[ids[i]], b = cards[ids[j]]; if (key(a.pit) === key(b.pit)) twins.push(`${ids[i]} y ${ids[j]}`); const same = TRAITS.filter(k => key(a[k]) === key(b[k])); if (same.length > TRAITS.length / 2) alike.push(`${ids[i]} y ${ids[j]}: ${same.join(', ')}`); }
    assert(!twins.length, 'MC1: no hay dos edificios de boxes iguales', alarm(twins));
    assert(!alike.length, 'MC1: dos circuitos comparten como mucho la mitad de los rasgos', alarm(alike));
    const few = ids.filter(id => { const p = planOf(id).places ?? []; return new Set(p.map(q => q.name)).size < 3 || p.some(q => !SOURCE.test(q.source ?? '') || !Number.isFinite(q.x) || !Number.isFinite(q.y)); });
    assert(!few.length, 'MC1: al menos tres sitios reconocibles por circuito, puestos en el mapa y con fuente pública', alarm(few));
  });

  await test('MC6: lluvia sin parones', () => {
    assert(typeof buildWorld === 'function', 'MC6: src/scene3d/world/build.ts monta el mundo');
    const bad = [];
    for (const id of ['monaco', 'marina-bay', 'spa', 'suzuka']) {
      const w = buildWorld(planOf(id)), mats = new Set(); w.group.traverse(o => { for (const m of [o.material].flat()) if (m) mats.add(m); });
      const look = () => [...mats].map(m => `${m.uuid}|${m.version}|${m.customProgramCacheKey()}|${JSON.stringify(m.defines ?? {})}|${m.transparent}|${m.side}`).join('\n'), shown = () => { let n = 0; w.group.traverseVisible(o => { if (o.isMesh) n++; }); return n; };
      w.setWet(0); const dry = look(), n0 = shown(); w.setWet(1); if (look() !== dry) bad.push(`${id}: cambia el material`); if (shown() !== n0) bad.push(`${id}: aparecen mallas nuevas`); w.dispose?.();
    }
    assert(!bad.length, 'MC6: mojar la pista no prepara materiales ni mallas nuevas', alarm(bad));
  });

  await test('MC7: coste', () => {
    const big = [];
    for (const id of ids) { const kb = planOf(id).files.own.reduce((s, f) => s + statSync(`public/${f}`).size / 1024, 0); if (kb > OWN_KB) big.push(`${id} ${kb.toFixed(0)} KB`); }
    const common = new Set(ids.flatMap(id => planOf(id).files.common)), kb = [...common].reduce((s, f) => s + statSync(`public/${f}`).size / 1024, 0);
    assert(!big.length, `MC7: cada circuito descarga ${OWN_KB} KB suyos como mucho`, alarm(big));
    assert(kb <= COMMON_KB, `MC7: lo común a todos, ${COMMON_KB} KB como mucho`, `${kb.toFixed(0)} KB`);
  });
}
