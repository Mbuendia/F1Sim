// GP2 — Presentación del circuito (Sprint 20). Contrato aprobado por el usuario el 11/12/2026 («Empieza»), con la
// maqueta docs/design/gp-maquetas/gp2-presentacion.html aprobada el mismo día:
//  1. Datos: los 23 circuitos dan km, vueltas, curvas, zonas de DRS y boxes como su ficha; «N der. · M izq.» solo donde
//     la lista de curvas del juego está completa (no en Barcelona ni en Hungaroring); el lado de las curvas claras sale
//     bien; tres curvas destacadas distintas (la frenada más fuerte, la más lenta y la más rápida); cada zona de DRS
//     con la curva de su detección; el adelantamiento es la zona de más calidad del juego; la vida del blando es menor
//     que la del medio y esta que la del duro; las paradas, al menos las mínimas; nombres propios solo de la lista.
//  2. Toma: cuatro capítulos en orden (trazado, curvas, DRS y adelantamiento, neumáticos) de 24 a 26 s; la cámara va
//     sobre el suelo (80 a 1.200 m), sin saltos y mirando al trazado; lo que señala cada capítulo queda delante de la
//     cámara y dentro del encuadre; siempre igual para el mismo circuito; con «reducir movimiento», una toma fija.
//  3. Pantalla: diálogo con la ronda y el lugar, el nombre oficial, los cuatro capítulos (el actual marcado),
//     «Saltar», la barra de datos, los rótulos del capítulo, la lista numerada igual, el dibujo 2D del trazado,
//     «No volver a verla» y la barra de progreso.
//  4. Cuándo sale: la primera vez que se entra al fin de semana de cada Gran Premio; no si ya se vio, si está
//     desactivada o si el fin de semana ha empezado; desde el fin de semana, siempre. El ajuste y lo visto se guardan en
//     el navegador (la partida no cambia); App la abre al entrar, la cabecera del fin de semana tiene «Ver la
//     presentación» y Ajustes tiene la opción en Gráficos.
//  5. Control: Escape y «Saltar» cierran; «No volver a verla» la desactiva; los capítulos llevan a su momento; el foco
//     vuelve al cerrar; el capítulo se anuncia; el lienzo 3D queda oculto a los lectores de pantalla.
//  6. Peso y regresiones: se carga aparte; la escena 3D solo con import dinámico; sin imágenes ni vídeos nuevos;
//     PF8, GP1, T4.3, MD3, UX2, MJ10, PF4, OF2 y MJ8 siguen pasando sin tocarlos (se comprueba corriendo esos módulos).
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const count = (html, re) => (html.match(re) ?? []).length;
const noop = () => {};

/** Proyección de cámara de agujero (fov vertical en grados): x e y en 0..1 del encuadre y si el punto queda delante. */
function project(shot, p, aspect) {
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const norm = a => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  const f = norm(sub(shot.target, shot.position)), r = norm(cross(f, { x: 0, y: 0, z: 1 })), u = cross(r, f);
  const d = sub({ x: p.x, y: p.y, z: p.z ?? 0 }, shot.position), depth = dot(d, f);
  const tv = Math.tan((shot.fov * Math.PI) / 360), th = tv * aspect;
  return { x: 0.5 + dot(d, r) / (depth * th) / 2, y: 0.5 - dot(d, u) / (depth * tv) / 2, front: depth > 0 };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const { buildTrackFromSvg } = await load('/src/utils/svgTrackParser.ts');
  const { overtakingZonesOf } = await load('/src/simulation/OvertakingZones.ts');
  const { tyreLifeLaps } = await load('/src/data/tyreCurves.ts');
  const { minStopsFor } = await load('/src/simulation/StrategyOptimizer.ts');
  const pres = await load('/src/simulation/CircuitPresentation.ts');
  const names = await load('/src/data/cornerNames.ts');
  const plans = await load('/src/simulation/PresentationPlan.ts');
  const settings = await load('/src/settings/presentation.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  const tracks = Object.fromEntries(ids.map(id => [id, buildTrackFromSvg(OFFICIAL_CIRCUITS[id])]));
  const data = Object.fromEntries(ids.map(id => [id, pres.circuitPresentation(id)]));
  const app = src('src/App.tsx'), view = src('src/components/CircuitPresentation.tsx');

  await test('GP2.1: datos de cada circuito', () => {
    assert(ids.length === 23, 'GP2: se presentan los 23 trazados del juego', String(ids.length));
    const wrong = ids.filter(id => {
      const c = OFFICIAL_CIRCUITS[id], d = data[id];
      return d.km !== c.lapLengthMeters / 1000 || d.laps !== c.totalLaps || d.turns !== c.turns || d.drsZones !== c.drsZoneSpecs.length || d.pitLossSec !== c.pitLaneTimeLossSec;
    });
    assert(wrong.length === 0, 'GP2: km, vueltas, curvas, zonas de DRS y segundos en boxes, como la ficha del circuito', wrong.join(', '));
    const split = ids.filter(id => {
      const complete = tracks[id].corners.length === OFFICIAL_CIRCUITS[id].turns, d = data[id];
      return complete ? d.right + d.left !== d.turns : d.right !== null || d.left !== null;
    });
    assert(split.length === 0 && data.barcelona.right === null && data.hungaroring.left === null && data.silverstone.right + data.silverstone.left === 18,
      'GP2: curvas a derechas más a izquierdas dan el total donde la lista está completa; en Barcelona y Hungaroring no se dan', split.join(', '));
    const side = (id, n) => data[id].sides.find(s => s.number === n)?.side;
    const known = [['barcelona', 1, 'derecha'], ['barcelona', 5, 'izquierda'], ['barcelona', 10, 'izquierda'], ['spa', 1, 'derecha'], ['silverstone', 9, 'derecha'],
      ['monaco', 1, 'derecha'], ['monaco', 6, 'izquierda'], ['interlagos', 1, 'izquierda'], ['suzuka', 15, 'izquierda']];
    const bad = known.filter(([id, n, s]) => side(id, n) !== s).map(([id, n, s]) => `${id} ${n}: ${side(id, n)} (es ${s})`);
    assert(bad.length === 0, 'GP2: el lado de las curvas claras sale bien del trazado', bad.join(' · '));

    const corners = ids.filter(id => {
      const k = data[id].corners, all = tracks[id].corners;
      if (k.length !== 3 || new Set(k.map(x => x.number)).size !== 3 || k.map(x => x.kind).join() !== 'frenada,lenta,rapida') return true;
      if (k.some(x => !['derecha', 'izquierda'].includes(x.side) || !(x.apexKmh > 0) || !all.some(c => c.number === x.number))) return true;
      const [brake, slow, fast] = k, apex = n => all.find(c => c.number === n).apexSpeedKmh;
      const rest = all.filter(c => c.number !== brake.number);
      if (!(brake.fromKmh > brake.apexKmh) || rest.some(c => c.apexSpeedKmh < apex(slow.number))) return true;
      return rest.filter(c => c.number !== slow.number).some(c => c.apexSpeedKmh > apex(fast.number));
    });
    assert(corners.length === 0, 'GP2: tres curvas destacadas distintas: la frenada más fuerte (con la velocidad de la que viene), la más lenta y la más rápida', corners.join(', '));

    const drs = ids.filter(id => {
      const c = OFFICIAL_CIRCUITS[id], d = data[id];
      if (d.drs.length !== c.drsZoneSpecs.length) return true;
      return d.drs.some(z => {
        const detected = (c.drsDetections ?? []).some(x => x.zoneIds.includes(z.id));
        if (!detected) return z.detectionCorner !== null;
        return !tracks[id].corners.some(k => k.number === z.detectionCorner) || !z.text.includes(`detección en la curva ${z.detectionCorner}`);
      });
    });
    assert(drs.length === 0 && data.barcelona.drs.find(z => z.id === 2)?.main === true && /Recta principal/.test(data.barcelona.drs.find(z => z.id === 2)?.text ?? ''),
      'GP2: cada zona de DRS con la curva de su detección; la que cruza la meta es la recta principal', drs.join(', '));

    const overtake = ids.filter(id => {
      const zones = overtakingZonesOf(tracks[id]);
      if (!zones.length) return data[id].overtaking !== null;
      const best = zones.reduce((a, b) => (b.quality > a.quality ? b : a));
      const gap = t => Math.min(Math.abs(t - best.endT), 1 - Math.abs(t - best.endT));
      const near = tracks[id].corners.reduce((a, b) => (gap(b.t) < gap(a.t) ? b : a));
      return data[id].overtaking?.corner !== near.number || !data[id].overtaking.text.includes(`curva ${near.number}`);
    });
    assert(overtake.length === 0, 'GP2: el mejor sitio para adelantar es la zona de más calidad del juego, por la curva que la cierra', overtake.join(', '));

    const tyres = ids.filter(id => {
      const c = OFFICIAL_CIRCUITS[id], t = data[id].tyres;
      if (t.pressure !== c.tireStressLevel || t.abrasion !== c.asphaltAbrasion || t.grip !== c.asphaltGripLevel) return true;
      if (['soft', 'medium', 'hard'].some(k => t.life[k] !== tyreLifeLaps(k, id)) || !(t.life.soft < t.life.medium && t.life.medium < t.life.hard)) return true;
      return t.stops < minStopsFor(id) || t.stops > 3 || !['delantero', 'trasero'].includes(t.loaded.axle) || !['izquierdo', 'derecho'].includes(t.loaded.side) || !/parada/.test(t.text);
    });
    assert(tyres.length === 0, 'GP2: presión, abrasión y agarre del circuito; vida de cada compuesto (blando < medio < duro), la rueda que más sufre y las paradas', tyres.join(', '));

    const named = [['barcelona', 1, 'Elf'], ['spa', 2, 'Eau Rouge'], ['monza', 11, 'Parabolica'], ['suzuka', 15, '130R'], ['barcelona', 2, null]];
    const badName = named.filter(([id, n, v]) => names.cornerName(id, n) !== v);
    const ghost = Object.entries(names.CORNER_NAMES).flatMap(([id, list]) => Object.keys(list).filter(n => !tracks[id]?.corners.some(k => k.number === Number(n))).map(n => `${id} ${n}`));
    const loose = ids.flatMap(id => data[id].corners.filter(k => k.name !== names.cornerName(id, k.number)).map(k => `${id} ${k.number}`));
    assert(badName.length === 0 && ghost.length === 0 && loose.length === 0, 'GP2: nombres propios solo de la lista, y solo de curvas que el juego tiene', [...badName.map(x => x.join(' ')), ...ghost, ...loose].join(', '));
  });

  await test('GP2.2: toma de helicóptero', () => {
    const plan = plans.presentationPlan(tracks.barcelona, data.barcelona, { aspect: 16 / 9 });
    const order = plan.chapters.map(c => c.id).join();
    const joined = plan.chapters.every((c, i) => (i === 0 ? c.start === 0 : Math.abs(c.start - plan.chapters[i - 1].end) < 1e-9)) && Math.abs(plan.chapters.at(-1).end - plan.duration) < 1e-9;
    assert(order === 'trazado,curvas,drs,neumaticos' && joined && plan.duration >= 24 && plan.duration <= 26, 'GP2: cuatro capítulos seguidos y en orden, de 24 a 26 s', `${order} · ${plan.duration} s`);
    assert(plan.chapters.map(c => c.label).join(' | ') === 'Trazado | Curvas | DRS y adelantamiento | Neumáticos', 'GP2: los capítulos se llaman como en la maqueta', plan.chapters.map(c => c.label).join(' | '));
    const again = plans.presentationPlan(tracks.barcelona, data.barcelona, { aspect: 16 / 9 });
    assert(JSON.stringify(plan.cameraAt(7.3)) === JSON.stringify(again.cameraAt(7.3)) && JSON.stringify(plan.chapters) === JSON.stringify(again.chapters), 'GP2: para el mismo circuito, la toma sale siempre igual');
    const anchors = plan.chapters.map(c => c.anchors.length).join();
    assert(plan.chapters[0].anchors.length >= 1 && plan.chapters[1].anchors.length === 3 && plan.chapters[2].anchors.length === data.barcelona.drs.length + 1 && plan.chapters[3].anchors.length >= 1,
      'GP2: cada capítulo señala lo suyo: la salida, las tres curvas, las zonas de DRS y el adelantamiento, y la recta de boxes', anchors);

    const problems = [];
    for (const id of ids) for (const aspect of [16 / 9, 0.9]) {
      const p = plans.presentationPlan(tracks[id], data[id], { aspect }), b = tracks[id].bounds;
      const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY), padX = (b.maxX - b.minX) * 0.1, padY = (b.maxY - b.minY) * 0.1;
      let prev = null;
      for (let t = 0; t <= p.duration + 1e-9; t += 0.1) {
        const s = p.cameraAt(t);
        if (!(s.position.z >= 80 && s.position.z <= 1200)) { problems.push(`${id} ${aspect.toFixed(2)} ${t.toFixed(1)} s: altura ${Math.round(s.position.z)} m`); break; }
        if (!(s.target.z >= 0 && s.target.z <= 50) || s.target.x < b.minX - padX || s.target.x > b.maxX + padX || s.target.y < b.minY - padY || s.target.y > b.maxY + padY) { problems.push(`${id} ${t.toFixed(1)} s: no mira al trazado`); break; }
        if (prev && (Math.hypot(s.position.x - prev.position.x, s.position.y - prev.position.y, s.position.z - prev.position.z) > diag * 0.1
          || Math.hypot(s.target.x - prev.target.x, s.target.y - prev.target.y) > diag * 0.1)) { problems.push(`${id} ${t.toFixed(1)} s: salto de cámara`); break; }
        prev = s;
        const ch = p.chapters.find(c => t >= c.start && t < c.end) ?? p.chapters.at(-1);
        if (ch !== p.chapters[0] && t < ch.start + plans.TRANSITION_SEC) continue;
        const out = ch.anchors.map(a => project(s, a, aspect)).filter(q => !q.front || q.x < 0.03 || q.x > 0.97 || q.y < 0.03 || q.y > 0.97);
        if (out.length) { problems.push(`${id} ${aspect.toFixed(2)} ${ch.id} ${t.toFixed(1)} s: ${out.length} punto(s) fuera`); break; }
      }
    }
    assert(problems.length === 0, 'GP2: en los 23 circuitos y en pantalla ancha o de móvil, la cámara va de 80 a 1.200 m sobre el suelo, sin saltos, mirando al trazado y con lo que señala cada capítulo dentro del encuadre', problems.slice(0, 4).join(' · '));

    const still = ids.filter(id => {
      const p = plans.presentationPlan(tracks[id], data[id], { aspect: 16 / 9, reducedMotion: true });
      return p.chapters.some(c => { const first = JSON.stringify(p.cameraAt(c.start)); for (let t = c.start; t < c.end; t += 0.25) if (JSON.stringify(p.cameraAt(t)) !== first) return true; return false; });
    });
    assert(still.length === 0, 'GP2: con «reducir movimiento», una toma fija en cada capítulo', still.join(', '));
  });

  const Presentation = (await load('/src/components/CircuitPresentation.tsx')).CircuitPresentation;
  const show = (props = {}) => renderToStaticMarkup(createElement(Presentation, {
    round: 9, location: 'Montmeló, Barcelona', gpName: 'Gran Premio de España', circuitId: 'barcelona', view: '2d', chapter: 'curvas',
    onClose: noop, onNeverAgain: noop, ...props,
  }));

  await test('GP2.3: la pantalla de la presentación', () => {
    const html = show(), t = text(html);
    assert(/role="dialog"/.test(html) && /aria-modal="true"/.test(html) && t.includes('Ronda 9 · Montmeló, Barcelona') && t.includes('Gran Premio de España'),
      'GP2: diálogo con la ronda, el lugar y el nombre oficial del Gran Premio', t.slice(0, 160));
    const chapters = [...html.matchAll(/<button[^>]*data-chapter="([a-z]+)"[^>]*>/g)];
    assert(chapters.map(m => m[1]).join() === 'trazado,curvas,drs,neumaticos' && chapters.filter(m => /aria-current="step"/.test(m[0])).map(m => m[1]).join() === 'curvas',
      'GP2: los cuatro capítulos, con el actual marcado', chapters.map(m => m[0]).join(' '));
    assert(/<button[^>]*data-skip/.test(html) && t.includes('Saltar') && /<button[^>]*data-never/.test(html) && t.includes('No volver a verla'), 'GP2: «Saltar» y «No volver a verla»');
    assert(['4,657', 'km por vuelta', '66', 'vueltas', '16', 'curvas', 'zonas de DRS', '22,4 s', 'se pierden en boxes'].every(x => t.includes(x)) && !t.includes(' der. ·'),
      'GP2: la barra de datos (en Barcelona, sin der. e izq. porque su lista de curvas no está completa)', t);
    const silver = text(show({ circuitId: 'silverstone', location: 'Silverstone', gpName: 'British Grand Prix' }));
    assert(silver.includes(`${data.silverstone.right} der. · ${data.silverstone.left} izq.`), 'GP2: donde la lista está completa, cuántas a derechas y cuántas a izquierdas', silver.slice(-300));
    const labels = [...html.matchAll(/data-label="(\d+)"[^>]*>([\s\S]*?)<\/(?:div|li)>/g)];
    const items = [...html.matchAll(/<li[^>]*data-item="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)];
    assert(labels.length === 3 && data.barcelona.corners.every(k => t.includes(`Curva ${k.number}`)) && items.length === 3 && items.every((m, i) => m[1] === String(i + 1)),
      'GP2: los rótulos de las tres curvas y, para el móvil, la lista numerada con lo mismo', `${labels.length} rótulos · ${items.length} en la lista`);
    assert(/<svg[^>]*data-track/.test(html) && /<path[^>]*d="M[^"]{40,}"/.test(html) && count(html, /data-pin="/g) === 3, 'GP2: el dibujo 2D del trazado, con un pin por rótulo');
    assert(/role="progressbar"[^>]*aria-valuenow="\d+"|aria-valuenow="\d+"[^>]*role="progressbar"/.test(html), 'GP2: barra de progreso');
    const drs = text(show({ chapter: 'drs' }));
    assert(drs.includes('Zona de DRS 1') && drs.includes('Zona de DRS 2') && drs.includes('Adelantamiento') && count(show({ chapter: 'drs' }), /data-item="/g) === data.barcelona.drs.length + 1,
      'GP2: el capítulo de DRS y adelantamiento', drs.slice(0, 400));
    const tyres = text(show({ chapter: 'neumaticos' }));
    assert(['Presión', 'Abrasión', 'Agarre', data.barcelona.tyres.pressure, `${data.barcelona.tyres.life.soft}`, `${data.barcelona.tyres.life.hard}`].every(x => tyres.includes(x)) && tyres.includes(data.barcelona.tyres.text),
      'GP2: el capítulo de neumáticos', tyres.slice(0, 500));
  });

  await test('GP2.4: cuándo sale', async () => {
    const yes = settings.shouldPresent({ on: true, seen: false, started: false });
    const no = [{ on: true, seen: true, started: false }, { on: false, seen: false, started: false }, { on: true, seen: false, started: true }].map(settings.shouldPresent);
    const replay = settings.shouldPresent({ on: false, seen: true, started: true, replay: true });
    assert(yes && no.every(x => x === false) && replay, 'GP2: la primera vez sí; vista, desactivada o con el fin de semana empezado, no; desde el fin de semana, siempre', JSON.stringify({ yes, no, replay }));
    const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    const on0 = settings.readPresentationOn(storage);
    settings.writePresentationOn(storage, false);
    assert(on0 === true && settings.readPresentationOn(storage) === false && store.has(settings.PRESENTATION_KEY) && settings.PRESENTATION_KEY.startsWith('f1sim.'),
      'GP2: el ajuste se guarda en el navegador (activado de partida)');
    const key = settings.presentationKey('Mi carrera', 2026, 9);
    const before = settings.wasPresented(storage, key);
    settings.markPresented(storage, key);
    for (let i = 0; i < 70; i++) settings.markPresented(storage, settings.presentationKey('Otra', 2027, i));
    const kept = JSON.parse(store.get(settings.PRESENTATION_SEEN_KEY) ?? '[]');
    assert(/Mi carrera/.test(key) && /2026/.test(key) && /9/.test(key) && before === false && kept.length <= 60 && settings.wasPresented(storage, settings.presentationKey('Otra', 2027, 69)) && settings.presentationKey('Mi carrera', 2026, 9) !== settings.presentationKey('Mi carrera', 2026, 10),
      'GP2: lo visto se guarda por partida, temporada y ronda, con un tope', `${kept.length} guardadas`);
    assert(/shouldPresent\(/.test(app) && /markPresented\(/.test(app) && /writePresentationOn\([^)]*false\)/.test(app) && /onPresentation=\{/.test(app) && /presentation:/.test(app) && /hub\.presentation/.test(src('src/components/HomeScreen.tsx')),
      'GP2: App la abre al entrar al fin de semana, la desactiva con «No volver a verla» y la pasa al fin de semana');
    const { default: Weekend } = await load('/src/components/RaceWeekendPanel.tsx');
    const round = { round: 9, name: 'España', circuitName: 'Circuit de Barcelona-Catalunya', laps: 66, rainPercent: 12 };
    const base = { round, totalRounds: 24, sessions: [], drivers: [], followedId: null, onFollow: noop, launchLabel: 'Entrar a pista', onStart: noop };
    const withButton = renderToStaticMarkup(createElement(Weekend, { ...base, onPresentation: noop })), without = renderToStaticMarkup(createElement(Weekend, base));
    assert(/<button[^>]*data-presentation/.test(withButton) && text(withButton).includes('Ver la presentación') && !/data-presentation/.test(without), 'GP2: la cabecera del fin de semana tiene «Ver la presentación»');
    const { default: Settings } = await load('/src/components/SettingsScreen.tsx');
    const { createFakeModelStore } = await load('/src/radio/model/ModelStore.ts');
    const page = renderToStaticMarkup(createElement(Settings, { onBack: noop, storage, radioProps: { store: createFakeModelStore({ totalBytes: 10, chunkBytes: 10 }), choice: { variant: 'q0f16', options: ['q0f16', 'q4'], mobile: false }, estimate: async () => ({ quota: 1e10, usage: 0 }), initialMode: 'ia', remember: false } }));
    const at = x => page.indexOf(x);
    assert(at('Presentación del circuito') > at('Gráficos') && at('Presentación del circuito') < at('Controles') && page.includes('Al entrar en cada Gran Premio') && page.includes('No volver a verla'),
      'GP2: Ajustes tiene la opción en Gráficos', `${at('Gráficos')} < ${at('Presentación del circuito')} < ${at('Controles')}`);
  });

  await test('GP2.5: control de la presentación', () => {
    const plan = plans.presentationPlan(tracks.barcelona, data.barcelona, { aspect: 16 / 9 });
    assert(plans.chapterAt(plan, plan.chapters[2].start + 0.01).id === 'drs' && plans.chapterAt(plan, 0).id === 'trazado' && plans.chapterAt(plan, plan.duration + 5).id === 'neumaticos',
      'GP2: el capítulo de cada momento (los botones de capítulo llevan a su comienzo)');
    assert(/'Escape'/.test(view) && /data-skip[^>]*onClick=\{onClose\}|onClick=\{onClose\}[^>]*data-skip/.test(view) && /data-never[^>]*onClick=\{onNeverAgain\}|onClick=\{onNeverAgain\}[^>]*data-never/.test(view),
      'GP2: Escape y «Saltar» cierran; «No volver a verla» la desactiva');
    assert(/seek\(/.test(view) && /chapter\.start/.test(view) && /\.focus\(\)/.test(view) && /aria-live="polite"/.test(view) && /data-scene[^>]*aria-hidden="true"|aria-hidden="true"[^>]*data-scene/.test(view) && /reducedMotion/.test(view),
      'GP2: los capítulos saltan, el foco vuelve al cerrar, el capítulo se anuncia, el lienzo 3D queda oculto a los lectores y se respeta «reducir movimiento»');
    const html = show({ view: '3d', chapter: 'trazado' });
    assert(/data-scene[^>]*aria-hidden="true"|aria-hidden="true"[^>]*data-scene/.test(html) && /data-track/.test(html), 'GP2: en 3D, el dibujo 2D está mientras carga la escena, que queda oculta a los lectores');
  });

  await test('GP2.6: peso', () => {
    const lazy = /lazy\(\(\) => import\('\.\/components\/CircuitPresentation'\)\)/.test(app) && !/^import[^\n]*'\.\/components\/CircuitPresentation'/m.test(app);
    const dynamic = /import\('\.\.\/scene3d\/RaceScene3D'\)/.test(view) && !/^import[^\n]*scene3d\/RaceScene3D'/m.test(view.replace(/^import type[^\n]*$/gm, ''));
    const code = [view, src('src/simulation/CircuitPresentation.ts'), src('src/simulation/PresentationPlan.ts')].join('\n');
    const assets = code.match(/['"`][^'"`]*\.(png|jpe?g|webp|avif|mp4|webm|glb)['"`]/g) ?? [];
    assert(lazy && dynamic && assets.length === 0, 'GP2: la presentación se carga aparte, la escena 3D solo con import dinámico y sin imágenes ni vídeos nuevos', JSON.stringify({ lazy, dynamic, assets }));
  });
}
