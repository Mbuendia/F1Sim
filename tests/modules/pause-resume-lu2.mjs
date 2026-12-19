// LU2 — La pausa reanuda (Sprint 18). Diagnóstico (09/12/2026): en una sala, el botón de la barra del invitado solo pide
// pausa y se desactiva en cuanto la carrera se para; para seguir había que buscar «Seguir» abajo, y si la paraba el
// anfitrión el invitado no veía ningún aviso. Contrato aprobado el 09/12/2026 («Si»):
//  1. El invitado que pidió la pausa ve en el mismo botón de la barra «Seguir» (icono de reproducir); al pulsarlo la
//     carrera sigue para todos.
//  2. Si la paró el anfitrión o la pidió otro, el botón dice «En pausa», desactivado, y una línea dice quién la paró y
//     quién puede seguir.
//  3. El anfitrión, con la pausa de un invitado o con la suya, hace seguir la carrera para todos con su botón.
//  4. En solitario, pausar y reproducir con el botón y con Espacio siguen funcionando.
// Los puntos 3 y 4 ya funcionaban: quedan como protección. MJ2 no se toca.
// Montaje: el mismo de pause-mj2 (motor del anfitrión, transporte simulado y la sesión de cada invitado).
import { readFileSync, existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';
import { createFakeServer } from '../support/fakeDb.mjs';
import { createDirectNet } from '../support/fakeDirect.mjs';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { LocalLink } = await load('/src/engine/LocalLink.ts');
  const { RaceSession, rosterOf } = await load('/src/engine/RaceSession.ts');
  const { ViewInterpolator } = await load('/src/engine/ViewInterpolator.ts');
  const { createRaceStore } = await load('/src/state/raceStore.ts');
  const { createLinkStore } = await load('/src/state/linkStore.ts');
  const { createSnapshot } = await load('/src/simulation/Snapshot.ts');
  const { createRoom, joinRoom } = await load('/src/net/RoomService.ts');
  const { watchLobby } = await load('/src/net/Lobby.ts');
  const { HostTransport, GuestTransport } = await load('/src/net/transport/Transport.ts');
  const shared = await load('/src/net/SharedRace.ts');
  const { ClientRaceScreen } = await load('/src/components/ClientRace.tsx');
  const make = await raceFactory(server);
  const frac = x => ((x % 1) + 1) % 1;
  const settle = () => new Promise(r => setTimeout(r, 0));
  const html = (C, props) => renderToStaticMarkup(createElement(C, props));
  const CONFIG = { fixedStepSec: 0.02, autoStartTyres: true, seededPreparation: true, autoTeamOrders: true, upgradeTradeoffs: {}, luckVariantEnabled: false };

  const seededRace = (cars = 6) => {
    const sim = make('barcelona', cars);
    sim.cars.forEach((c, i) => { c.progress = 2.2 - i * 0.01; c.trackT = frac(c.progress); });
    sim.setSeed(42); sim.setFixedStep(0.02);
    return sim;
  };

  /** Carrera compartida: anfitrión con el primer equipo, «Bea» (g1) con el segundo y un espectador (s1). */
  const race = async ({ blocked = false } = {}) => {
    const sim = seededRace();
    const T = [...new Set(sim.cars.map(c => c.team.id))];
    const roster = rosterOf(sim);
    const fake = createFakeServer();
    const net = createDirectNet();
    if (blocked) net.block();
    const clock = { t: 0, now() { return this.t; } };
    const hostDb = fake.client('host');
    const { code } = await createRoom(hostDb, { name: 'Ana', random: () => 0.3 });
    const transport = new HostTransport({ db: hostDb, code, direct: net.listener, clock, onOrder: () => ({ ok: false }) });
    await transport.start();
    const link = new LocalLink();
    const hostStore = createRaceStore();
    const pauses = [];
    const host = new shared.SharedRaceHost({ link, transport, store: hostStore, clock, names: { g1: 'Bea', s1: 'Eva' }, onPauseRequest: (uid, name) => pauses.push({ uid, name }) });
    const guests = {};
    for (const [uid, seat] of [['g1', { teamId: T[1] }], ['s1', { spectator: true }]]) {
      const db = fake.client(uid);
      await joinRoom(db, code, { name: uid });
      transport.addGuest(uid, { teamId: seat.teamId ?? '' });
      const linkStore = createLinkStore();
      const gt = new GuestTransport({ db, code, direct: net.connector(uid), clock, linkStore });
      await gt.start();
      const remote = new shared.RemoteLink(gt);
      const store = createRaceStore();
      const session = new RaceSession({ link: remote, store, linkStore });
      const fastLog = [];
      remote.onMessage(m => { if (m?.type === 'fast') fastLog.push({ view: structuredClone(m.view), at: clock.t }); });
      guests[uid] = { db, gt, remote, store, session, linkStore, fastLog, started: session.start({ snapshot: null, config: CONFIG, roster }) };
    }
    const lobby = {};
    watchLobby(guests.g1.db, code, s => { lobby.g1 = s; });
    const started = host.start({
      db: hostDb, code, snapshot: createSnapshot(sim), config: CONFIG, roster, circuitId: 'barcelona', weather: 'seco',
      hostUid: 'host', hostTeamId: T[0], players: [{ uid: 'g1', teamId: T[1] }, { uid: 's1', spectator: true }],
    });
    link.flush();
    const step = async (ms = 1000 / 60) => {
      clock.t += ms;
      link.tick(ms / 1000); link.flush();
      transport.tick();
      for (const g of Object.values(guests)) g.gt.tick();
      net.flush(); await settle(); link.flush(); net.flush(); await settle();
    };
    await started;
    for (const g of Object.values(guests)) await g.started;
    for (let i = 0; i < 30; i++) await step();
    return { sim, T, roster, fake, net, clock, code, hostDb, transport, link, hostStore, host, guests, step, pauses, lobby };
  };  const engine = r => r.link.host.sim;
  const src = f => readFileSync(f, 'utf8');
  const slowOf = g => g.store.getState().slow;
  const ask = async (r, fn) => { const p = fn(); for (let i = 0; i < 10; i++) await r.step(); return p; };
  /** Pantalla del invitado tal como la ve `uid` con la vista que le llega. */
  const screen = (r, g, uid) => html(ClientRaceScreen, { role: 'player', myTeamId: r.T[1], myUid: uid, roster: r.roster, fast: null, slow: slowOf(g),
    teams: g.store.getState().teams, link: 'direct', pauseRequested: false, track: null, onOrder: async () => ({ ok: true }), onRequestPause() {}, onResumePause() {}, onLeave() {} });
  /** El botón de la cabecera (el primero de la pantalla, antes de «Salir de la sala»). */
  const headButton = page => (page.match(/<header[^>]*>[\s\S]*?<\/header>/)?.[0].match(/<button[^>]*>[\s\S]*?<\/button>/) ?? [''])[0];
  /** El aviso de pausa (el muro tiene sus propios «Seguir» de órdenes de equipo). */
  const pauseBox = page => { const i = page.indexOf('data-pause-status'); return i < 0 ? '' : page.slice(i, page.indexOf('</div>', i)); };
  const client = () => src('src/components/ClientRace.tsx');

  await test('LU2.1: quien pidió la pausa sigue con el mismo botón de la barra', async () => {
    const r = await race();
    const g = r.guests.g1;
    const ack = await ask(r, () => shared.requestPause(g.session));
    const button = headButton(screen(r, g, 'g1'));
    const looks = ack.ok && />Seguir</.test(button) && !/disabled=""/.test(button) && button.includes('f1-icon-Play');
    // La pulsación llama a `onResumePause` (la misma orden que «Seguir» del aviso, ya cableada en RoomFlow).
    const wired = /onClick=\{myPause \? \(\) => onResumePause\?\.\(\) : onRequestPause\}/.test(client());
    await ask(r, () => shared.resumePause(g.session));
    const going = !engine(r).isPaused && !slowOf(g).paused && !slowOf(r.guests.s1).paused && !r.hostStore.getState().slow.paused && !slowOf(g).guestPause;
    assert(looks && wired && going, 'LU2: con su pausa, el botón de la barra del invitado dice «Seguir» con el icono de reproducir y la carrera sigue para todos',
      JSON.stringify({ ack: ack.ok, button: button.replace(/<svg[\s\S]*?<\/svg>/g, '[svg]').slice(0, 200), wired, going }));
  });

  await test('LU2.2: si la paró otro, el botón dice «En pausa» y una línea explica quién puede seguir', async () => {
    // a) La para el anfitrión: el invitado no tenía ningún aviso.
    const r = await race();
    const g = r.guests.g1;
    await ask(r, () => r.host.order({ kind: 'pause', paused: true }));
    const page = screen(r, g, 'g1');
    const host = headButton(page);
    const hostOk = slowOf(g).paused && />En pausa</.test(host) && /disabled=""/.test(host)
      && /la ha parado el anfitrión/.test(page) && /solo el anfitrión puede seguir/.test(page);
    // b) La pidió Bea y la ve otro jugador de la sala (otro uid): ni «Seguir» ni «Pedir pausa».
    const r2 = await race();
    await ask(r2, () => shared.requestPause(r2.guests.g1.session));
    const other = screen(r2, r2.guests.g1, 'g2');
    const otherBtn = headButton(other);
    const otherOk = />En pausa</.test(otherBtn) && /disabled=""/.test(otherBtn) && /la ha pedido Bea/.test(other)
      && /pueden seguir Bea o el anfitrión/.test(other)
      && !/>Seguir</.test(otherBtn) && !/>Seguir</.test(pauseBox(other));
    assert(hostOk && otherOk, 'LU2: con la pausa del anfitrión o de otro jugador, el botón del invitado dice «En pausa» desactivado y una línea dice quién la paró y quién puede seguir',
      JSON.stringify({ hostOk, otherOk, status: other.slice(other.indexOf('data-pause-status')).replace(/<[^>]*>/g, '').slice(0, 160), host: host.replace(/<svg[\s\S]*?<\/svg>/g, '[svg]').slice(0, 160), otherBtn: otherBtn.replace(/<svg[\s\S]*?<\/svg>/g, '[svg]').slice(0, 160) }));
  });

  await test('LU2.3: el anfitrión hace seguir la carrera para todos con su botón', async () => {
    // Con la pausa de un invitado: su botón manda la velocidad de antes y la pausa del invitado se acaba.
    const r = await race();
    await ask(r, () => shared.requestPause(r.guests.g1.session));
    const guestPaused = engine(r).isPaused && Boolean(slowOf(r.guests.g1).guestPause);
    await ask(r, () => r.host.order({ kind: 'speed', value: 1 }));
    const afterGuest = !engine(r).isPaused && !slowOf(r.guests.g1).paused && !slowOf(r.guests.g1).guestPause;
    // Con la suya.
    await ask(r, () => r.host.order({ kind: 'pause', paused: true }));
    const hostPaused = engine(r).isPaused && slowOf(r.guests.g1).paused;
    await ask(r, () => r.host.order({ kind: 'speed', value: 2 }));
    const afterHost = !engine(r).isPaused && !slowOf(r.guests.g1).paused && !slowOf(r.guests.s1).paused && engine(r).speedMultiplier === 2;
    assert(guestPaused && afterGuest && hostPaused && afterHost, 'LU2: el botón del anfitrión reanuda para todos, tanto la pausa de un invitado como la suya',
      JSON.stringify({ guestPaused, afterGuest, hostPaused, afterHost }));
  });

  await test('LU2.4: en solitario, pausar y reproducir con el botón y con Espacio siguen funcionando', async () => {
    const toggles = src('src/components/SpeedControls.tsx').includes('onClick={() => onSpeedChange(isPaused ? currentSpeed : 0)}');
    const app = src('src/App.tsx');
    // [PW1, 10/12/2026] Cambio autorizado por el usuario: en pausa, Espacio sigue a la velocidad que se llevaba (antes, a ×1).
    const { raceKeySpeed } = await load('/src/utils/raceSpeeds.ts');
    const space = raceKeySpeed(' ', true, 4) === 4 && raceKeySpeed(' ', false, 4) === 0 && app.includes('raceKeySpeed(e.key, isPaused, speedMultiplier)')
      && app.includes("speed === 0 ? { kind: 'pause', paused: true } : { kind: 'speed', value: speed }");
    const link = new LocalLink();
    const s = new RaceSession({ link, store: createRaceStore(), linkStore: createLinkStore() });
    const started = s.start({ snapshot: createSnapshot(seededRace()), config: CONFIG, teams: [], roster: rosterOf(seededRace()) });
    link.flush(); await started;
    const ticks = n => { for (let i = 0; i < n; i++) { link.tick(1 / 60); link.flush(); } };
    const sim = link.host.sim;
    ticks(300);
    const p = s.order({ kind: 'pause', paused: true }); link.flush(); await p;
    const t0 = sim.raceTimeSec; ticks(120);
    const stayed = sim.isPaused && sim.raceTimeSec === t0;
    const go = s.order({ kind: 'speed', value: 1 }); link.flush(); await go;
    ticks(120);
    const moved = !sim.isPaused && sim.raceTimeSec > t0;
    s.stop?.();
    assert(toggles && space && stayed && moved, 'LU2: en solitario la pausa para el motor y el botón o Espacio lo hacen seguir',
      JSON.stringify({ toggles, space, stayed, moved, t0, t1: sim.raceTimeSec }));
  });
}
