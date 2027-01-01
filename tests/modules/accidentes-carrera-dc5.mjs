// DC5 — El punto 6 del contrato de accidentes-dc5.mjs: la carrera aguanta con «Más» (aparte, por lo que tardan las carreras enteras).
import { levelRaces, wholeRace } from '../support/accidentes.mjs';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);

  await test('DC5.6: la carrera aguanta con «Más»', async () => {
    const { list, held, text } = await levelRaces(load, 'mas', 1000);
    assert(list.every(r => r.done && r.finished >= 14), 'DC5: con «Más», en seis circuitos a 5 y 10 vueltas, todas acaban con 14 coches o más en meta', text);
    assert(held <= 0.35, 'DC5: con «Más», de media van neutralizadas el 35 % del tiempo como mucho', (held * 100).toFixed(0) + ' %');
    assert(list.some(r => r.errors.some(e => e.kind === 'crash')) && list.some(r => r.errors.some(e => e.kind !== 'crash' && e.kind !== 'dnf')), 'DC5: con «Más» se ven accidentes y sustos', list.map(r => r.errors.length).join(' '));
  });

  await test('DC5.6: misma semilla, misma carrera', async () => {
    const race = { id: 'monza', laps: 5, level: 'muchos', seed: 606 }, one = await wholeRace(load, { ...race, saveAt: 2 }), two = await wholeRace(load, race), three = one.saved ? await wholeRace(load, { ...race, from: one.saved }) : null;
    assert(one.errors.length > 0 && one.print === two.print, 'DC5: con la misma semilla y el mismo nivel sale la misma carrera', `${one.errors.length} errores`);
    assert(three && three.print === one.print, 'DC5: y también si se guarda con un accidente ya sorteado que aún no ha pasado', three ? '' : 'no había ninguno a la espera');
  });
}
