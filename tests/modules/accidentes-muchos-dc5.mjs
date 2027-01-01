// DC5 — El punto 6 del contrato de accidentes-dc5.mjs: la carrera aguanta con «Muchos» (aparte, por lo que tardan las carreras enteras).
import { levelRaces } from '../support/accidentes.mjs';

export default async function run({ server, assert, test }) {
  await test('DC5.6: la carrera aguanta con «Muchos»', async () => {
    const { list, held, text } = await levelRaces(path => server.ssrLoadModule(path), 'muchos', 5000);
    assert(list.every(r => r.done && r.finished >= 14), 'DC5: con «Muchos», en seis circuitos a 5 y 10 vueltas, todas acaban con 14 coches o más en meta', text);
    assert(held <= 0.5, 'DC5: con «Muchos», de media van neutralizadas el 50 % del tiempo como mucho', (held * 100).toFixed(0) + ' %');
    const early = list.flatMap(r => r.errors).filter(e => e.lap < 2 && !/CURVA 1/.test(e.kind) && e.kind !== 'dnf');
    assert(!early.length, 'DC5: ningún accidente en la primera vuelta, salvo los toques de la curva 1', JSON.stringify(early.slice(0, 3)));
  });
}
