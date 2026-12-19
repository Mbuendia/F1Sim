// PW2 — El visor oculto de la sede (Sprint 19). Contrato aprobado por el usuario el 10/12/2026 («Empieza»), dentro de
// PW2 porque es lo que baja el coche en los menús:
//  5. En la sede de la carrera profesional (con paddock), HomeScreen no monta su vista antigua de tres columnas. Desde
//     T4.3 quedaba oculta con display: none pero montada, y su visor 3D bajaba el modelo del coche y lo dibujaba en cada
//     fotograma sin que se viera. Sin paddock, la vista sale como antes.
// Ningún test anterior cambia: R46 sigue pidiendo que la sede solo conozca la vitrina del coche, no el visor.
import { readFileSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ assert, test }) {
  await test('PW2.5: con paddock, la sede no monta la vista antigua ni su visor oculto', async () => {
    const home = src('src/components/HomeScreen.tsx');
    const onlyWithoutHub = /\{!hub && \(\s*<div className=\{styles\.mainLayout3Col\}/.test(home);
    const tag = home.match(/<div className=\{styles\.mainLayout3Col\}[^>]*>/)?.[0] ?? '';
    const notHidden = tag !== '' && !/display: 'none'/.test(tag);
    assert(onlyWithoutHub && notHidden,
      'PW2.5: la vista de tres columnas solo se monta sin paddock y ya no se esconde con display: none',
      JSON.stringify({ onlyWithoutHub, notHidden, tag }));
  });
}
