// PW1 — Controles de carrera (Sprint 19). Contrato aprobado por el usuario el 10/12/2026 («Empieza»), con la maqueta
// docs/design/pw-maquetas/pw1-carrera.html aprobada el mismo día:
//  1. La barra de velocidad tiene ×1, ×2, ×4 y ×8 y ninguna más (en el móvil, un solo botón que pasa de una a otra). Con
//     invitados, ×8 sale desactivado, porque el motor no pasa de ×4.
//  2. Las teclas 1 a 4 ponen ×1, ×2, ×4 y ×8; el 5 y el 6 no hacen nada. En pausa, Espacio sigue a la velocidad que se
//     llevaba. Una carrera guardada a ×16 o ×32 sigue a ×8. La lógica sale de App.tsx a funciones pequeñas.
//  3. En los controles de la parada no queda ninguna casilla: «Morro» es un chip que se marca como pulsado y, encendido,
//     la parada pide el morro (nose: true). BOX lleva el compuesto elegido y dice «Aceptada» cuando el equipo acepta la
//     parada. (El mismo día el usuario limitó la comprobación de casillas a la parada, «Limita PW1.3»: el interruptor
//     «Delegar en el estratega» sigue siendo una casilla, como fija R54.)
//  4. «Reiniciar carrera» solo sale en el menú ≡ si recibe onRestartRace (el anfitrión o una carrera sin sala; los
//     invitados, no). Va la última y en rojo; su ventana dice en qué vuelta vas y el foco empieza en «Cancelar».
// Ese día el usuario autorizó cambiar tres comprobaciones de tests anteriores: MJ2.1 y LU2.4 (Espacio vuelve a la
// velocidad que se llevaba; antes, a ×1) y Q10 de box-ui (con la parada confirmada, BOX, Seguir y el chip de morro, los
// tres desactivados). Siguen igual MJ8.1, el tope de ×4 con invitados (owners-n6 y el motor) y los tests del motor a ×16
// y ×32: el motor sigue sabiendo ir a esas velocidades.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';
import { viewsFactory } from '../support/views.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const html = (C, props) => renderToStaticMarkup(createElement(C, props));

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const make = await raceFactory(server);
  const wallProps = await viewsFactory(server);

  await test('PW1.1: la barra va de ×1 a ×8 y, con invitados, ×8 sale desactivado', async () => {
    const { SpeedControls } = await load('/src/components/SpeedControls.tsx');
    const speeds = await load('/src/utils/raceSpeeds.ts');
    const bar = props => html(SpeedControls, { currentSpeed: 1, isPaused: false, onSpeedChange() {}, raceTimeFormatted: '00:00:00', leaderLap: 1, totalLaps: 66, ...props });
    const steps = markup => [...markup.matchAll(/<button([^>]*data-speed="(\d+)"[^>]*)>/g)].map(m => [Number(m[2]), /\sdisabled=""/.test(m[1])]);
    const solo = bar({}), guests = bar({ maxSpeed: 4 });
    const only = JSON.stringify(steps(solo)) === '[[1,false],[2,false],[4,false],[8,false]]' && !/(?:16|32)\s*[x×]|[x×]\s*(?:16|32)/.test(solo);
    const capped = JSON.stringify(steps(guests)) === '[[1,false],[2,false],[4,false],[8,true]]';
    // En el móvil, el botón único recorre ×1, ×2, ×4 y ×8 (con invitados, hasta ×4) y vuelve a empezar.
    const cycle = max => { const seen = [1]; for (let i = 0; i < 4; i++) seen.push(speeds.nextSpeed(seen.at(-1), max)); return seen.join(); };
    const mobile = cycle(8) === '1,2,4,8,1' && cycle(4) === '1,2,4,1,2';
    // La aplicación pone el tope de los invitados en una sala.
    const wired = /<SpeedControls[\s\S]*?maxSpeed=\{[^}]*guestSpeedCap[^}]*\}[\s\S]*?\/>/.test(src('src/App.tsx'));
    assert(only && capped && mobile && wired, 'PW1: la barra tiene ×1, ×2, ×4 y ×8 y ninguna más; en el móvil un botón las recorre; en una sala, ×8 sale desactivado',
      JSON.stringify({ solo: steps(solo), guests: steps(guests), mobile: [cycle(8), cycle(4)], wired }));
  });

  await test('PW1.2: teclas 1 a 4, Espacio a la velocidad que se llevaba y carreras guardadas a ×8 como mucho', async () => {
    const speeds = await load('/src/utils/raceSpeeds.ts');
    const { createSnapshot, restoreSnapshot } = await load('/src/simulation/Snapshot.ts');
    const keys = ['1', '2', '3', '4', '5', '6'].map(key => speeds.raceKeySpeed(key, false, 2));
    const keysOk = JSON.stringify(keys) === '[1,2,4,8,null,null]';
    const space = [speeds.raceKeySpeed(' ', true, 4), speeds.raceKeySpeed(' ', false, 4), speeds.raceKeySpeed(' ', true, 1)];
    const spaceOk = JSON.stringify(space) === '[4,0,1]';
    // Una carrera guardada a ×16 o ×32 (de antes de PW1) se carga en pausa a ×8; a ×4, sigue a ×4.
    const loaded = from => {
      const sim = make(); sim.setSpeed(from);
      const copy = make();
      const outcome = restoreSnapshot(copy, createSnapshot(sim));
      speeds.pauseSavedRace(copy);
      return outcome.ok && copy.isPaused ? copy.speedMultiplier : -1;
    };
    const saved = [16, 32, 4].map(loaded);
    const savedOk = JSON.stringify(saved) === '[8,8,4]';
    // App.tsx ya no decide las teclas: llama a la función y carga las carreras guardadas con ella.
    const app = src('src/App.tsx');
    const handler = app.slice(app.indexOf('const handleKeyDown'), app.indexOf("window.addEventListener('keydown', handleKeyDown)"));
    const wired = handler.includes('raceKeySpeed(e.key, isPaused, speedMultiplier)') && !/'5':\s*16|'6':\s*32/.test(app)
      && (app.match(/pauseSavedRace\(simulation\)/g) ?? []).length === 2;
    assert(keysOk && spaceOk && savedOk && wired, 'PW1: las teclas 1 a 4 ponen ×1, ×2, ×4 y ×8 y el 5 y el 6 no hacen nada; en pausa, Espacio sigue a la velocidad que se llevaba; una carrera guardada a ×16 o ×32 sigue a ×8',
      JSON.stringify({ keys, space, saved, wired }));
  });

  await test('PW1.3: sin casillas en la parada; el chip de morro pide el morro y BOX dice el compuesto y «Aceptada»', async () => {
    const box = await load('/src/components/BoxControls.tsx');
    const sim = make(), car = sim.cars[0];
    const wall = () => html(box.BoxControls, wallProps(sim, car));
    const calm = wall();
    // [PW1, 10/12/2026] Cambio autorizado por el usuario («Limita PW1.3»): «ninguna casilla» se comprueba solo en los
    // controles de la parada de cada coche (compuesto, chip de morro, BOX y «Seguir»). El interruptor «Delegar en el
    // estratega» sigue siendo una casilla, como fija R54.
    const stopRows = [...calm.matchAll(/<div class="[^"]*orderRow[^"]*">[\s\S]*?Seguir<\/button>/g)].map(m => m[0]);
    const noCheckbox = stopRows.length > 0
      && stopRows.every(row => /data-nose-chip/.test(row) && /data-box/.test(row) && !/type="checkbox"/.test(row));
    const chipTag = markup => (markup.match(/<button[^>]*data-nose-chip[^>]*>/) ?? [''])[0];
    const chipOff = /aria-pressed="false"/.test(chipTag(calm)) && /Morro/.test(calm);
    const chipOn = /aria-pressed="true"/.test(chipTag(html(box.NoseChip, { checked: true, onToggle() {} })));
    const withNose = JSON.stringify(box.boxOrder(7, 'medium', true)) === JSON.stringify({ kind: 'box', carId: 7, compound: 'medium', nose: true });
    const withoutNose = JSON.stringify(box.boxOrder(7, 'medium', false)) === JSON.stringify({ kind: 'box', carId: 7, compound: 'medium' });
    // BOX dice el compuesto elegido (de entrada, el duro) y, cuando el equipo acepta esa parada, «Aceptada».
    const boxText = markup => ((markup.match(/<button[^>]*data-box[^>]*>([\s\S]*?)<\/button>/) ?? ['', ''])[1]).replace(/<[^>]+>/g, '').trim();
    const before = boxText(calm);
    sim.issueBoxOrder(car.id, 'hard');
    const after = boxText(wall());
    const labels = /^BOX · DURO$/.test(before) && /^Aceptada\b/.test(after);
    assert(noCheckbox && chipOff && chipOn && withNose && withoutNose && labels,
      'PW1: en los controles de la parada no queda ninguna casilla; el chip de morro se marca como pulsado y, encendido, la parada pide el morro; BOX dice el compuesto y «Aceptada» al aceptarse',
      JSON.stringify({ noCheckbox, filas: stopRows.length, chipOff, chipOn, withNose, withoutNose, before, after }));
  });

  await test('PW1.4: «Reiniciar carrera» al final del menú ≡, con su ventana; solo el anfitrión o sin sala', async () => {
    const { RaceMenu } = await load('/src/components/RaceMenu.tsx');
    const { RestartRaceDialog } = await load('/src/components/RestartRaceDialog.tsx');
    const audio = { level: 1, labels: ['Sonido apagado', 'Sonido bajo', 'Sonido alto'], onLevel() {} };
    const menu = extra => html(RaceMenu, { safetyCarDeployed: false, defaultOpen: true, luckVariantEnabled: true, onToggleLuckVariant() {}, onSaveGame() {}, audio, ...extra });
    const hidden = !/Reiniciar carrera/.test(menu({}));
    const items = [...menu({ onRestartRace() {}, raceLap: { lap: 23, total: 57 } }).matchAll(/<button([^>]*role="menuitem[^"]*"[^>]*)>([\s\S]*?)<\/button>/g)];
    const last = items.at(-1) ?? ['', '', ''];
    const shown = /Reiniciar carrera/.test(last[2]) && /data-danger/.test(last[1]);
    const dialog = html(RestartRaceDialog, { lap: 23, totalLaps: 57, onCancel() {}, onConfirm() {} });
    const says = /role="alertdialog"/.test(dialog) && /vas por la vuelta 23 de 57/i.test(dialog.replace(/<[^>]+>/g, ''));
    const focus = /<button[^>]*autofocus=""[^>]*>Cancelar<\/button>/.test(dialog);
    // La aplicación (el anfitrión o una carrera sin sala) le pasa onRestartRace; la pantalla del invitado, no.
    const menuProps = (src('src/App.tsx').match(/<RaceMenu[\s\S]*?\/>/) ?? [''])[0];
    const hostOnly = /onRestartRace=\{/.test(menuProps) && !/onRestartRace/.test(src('src/components/ClientRace.tsx'));
    assert(hidden && shown && says && focus && hostOnly,
      'PW1: «Reiniciar carrera» solo sale con onRestartRace, la última y en rojo; la ventana dice en qué vuelta vas y el foco empieza en «Cancelar»; el invitado no lo tiene',
      JSON.stringify({ hidden, shown, items: items.length, says, focus, hostOnly }));
  });
}
