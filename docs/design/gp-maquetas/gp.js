// [Sprint 20, maquetas del 11/12/2026] Datos y piezas comunes de las maquetas de «El fin de semana del Gran Premio» (GP1 a GP6).
// El calendario y los circuitos salen de src/data/calendar.ts (2026) y src/data/circuits.ts; los trazados, de public/circuits/minimal.
// Equipo, pilotos y rivales inventados (Escudería Brava), como en las maquetas del Sprint 19.
const GP = {
  equipo: 'Escudería Brava',
  pilotos: [{ code: 'ARR', name: 'Valeria Arranz', num: 7 }, { code: 'MOR', name: 'Marco Moreno', num: 23 }],
  circuitos: {
    melbourne: ['Albert Park', 'Australia', 'melbourne-2.svg', 58], shanghai: ['Shanghái', 'China', 'shanghai-2026.svg', 56],
    suzuka: ['Suzuka', 'Japón', 'suzuka-2.svg', 53], bahrain: ['Sakhir', 'Baréin', 'bahrain-2026.svg', 57],
    jeddah: ['Yeda', 'Arabia Saudí', 'jeddah-1.svg', 50], miami: ['Miami', 'Estados Unidos', 'miami-2026.svg', 57],
    montreal: ['Gilles-Villeneuve', 'Canadá', 'montreal-6.svg', 70], monaco: ['Mónaco', 'Mónaco', 'monaco-6.svg', 78],
    barcelona: ['Barcelona-Catalunya', 'España', 'catalunya-6.svg', 66], spielberg: ['Spielberg', 'Austria', 'spielberg-2026.svg', 71],
    silverstone: ['Silverstone', 'Reino Unido', 'silverstone-8.svg', 52], spa: ['Spa-Francorchamps', 'Bélgica', 'spa-francorchamps-4.svg', 44],
    hungaroring: ['Hungaroring', 'Hungría', 'hungaroring-3.svg', 70], zandvoort: ['Zandvoort', 'Países Bajos', 'zandvoort-5.svg', 72],
    monza: ['Monza', 'Italia', 'monza-7.svg', 53], baku: ['Bakú', 'Azerbaiyán', 'baku-2026.svg', 51],
    'marina-bay': ['Marina Bay', 'Singapur', 'marina-bay-4.svg', 62], austin: ['Austin', 'Estados Unidos', 'austin-2026.svg', 56],
    'mexico-city': ['Hermanos Rodríguez', 'México', 'mexico-city-2026.svg', 71], interlagos: ['Interlagos', 'Brasil', 'interlagos-2.svg', 71],
    'las-vegas': ['Las Vegas', 'Estados Unidos', 'las-vegas-2026.svg', 50], lusail: ['Lusail', 'Catar', 'lusail-1.svg', 57],
    'yas-marina': ['Yas Marina', 'Emiratos', 'yas-marina-2.svg', 58],
  },
  // Calendario de 2026 (24 rondas): la 16 es Madrid, que el juego corre en Barcelona. Sprints de 2026.
  orden: ['melbourne', 'shanghai', 'suzuka', 'bahrain', 'jeddah', 'miami', 'montreal', 'monaco', 'barcelona', 'spielberg', 'silverstone', 'spa',
    'hungaroring', 'zandvoort', 'monza', 'barcelona', 'baku', 'marina-bay', 'austin', 'mexico-city', 'interlagos', 'las-vegas', 'lusail', 'yas-marina'],
  sprints: ['shanghai', 'miami', 'montreal', 'silverstone', 'zandvoort', 'marina-bay'],
  // Resultados inventados de las 8 rondas ya corridas: puesto de ARR y de MOR.
  hechos: [[6, 11], [9, 7], [5, 13], [8, 10], [12, 9], [7, 6], [4, 8], [10, 15]],
  rivales: ['Aurum', 'Kestrel', 'Volta', 'Nordia', 'Halcón', 'Sierra', 'Ferro', 'Lumen', 'Orca'],
};
GP.svg = id => `../../../public/circuits/minimal/${GP.circuitos[id][2]}`;
GP.estado = () => new URLSearchParams(location.search).get('e') || '';

/** Sesiones del fin de semana con clasificación; `actual` es el índice de la sesión de ahora. */
GP.sesiones = [
  { dia: 'Vie', id: 'FP1', nombre: 'Libres 1', icono: 'Wrench' }, { dia: 'Vie', id: 'FP2', nombre: 'Libres 2', icono: 'Wrench' },
  { dia: 'Sáb', id: 'FP3', nombre: 'Libres 3', icono: 'Wrench' }, { dia: 'Sáb', id: 'Q', nombre: 'Clasificación', icono: 'Timer' },
  { dia: 'Dom', id: 'GP', nombre: 'Carrera', icono: 'Flag' },
];
GP.lineaTiempo = actual => `<ol class="linea">${GP.sesiones.map((s, i) => `
  <li class="${i < actual ? 'hecha' : i === actual ? 'ahora' : ''}"><span class="dia">${s.dia}</span>
    <span class="marca"><svg class="ico s"><use href="#${i < actual ? 'Check' : s.icono}"/></svg></span>
    <b>${s.id === 'Q' || s.id === 'GP' ? `<span class="largo">${s.nombre}</span><span class="corto">${s.id === 'Q' ? 'Clasif.' : 'Carrera'}</span>` : s.id}</b><small>${i < actual ? 'Hecha' : i === actual ? 'Ahora' : s.id === 'GP' ? '66 vueltas' : s.id === 'Q' ? 'Q1 · Q2 · Q3' : s.nombre}</small></li>`).join('')}</ol>`;

/** Juegos de neumáticos del fin de semana (8 blandos, 3 medios, 2 duros); `usados` dice la sesión que gastó cada uno. */
GP.juegos = usados => {
  const grupos = [['s', 'Blando', 8], ['m', 'Medio', 3], ['h', 'Duro', 2]];
  return `<div class="juegos">${grupos.map(([k, nombre, n]) => {
    const u = usados[k] ?? [];
    return `<div class="grupo"><span class="tyre ${k}">${k.toUpperCase()}</span><div><b>${nombre}</b><small>${n - u.length} ${n - u.length === 1 ? 'nuevo' : 'nuevos'} · ${u.length} ${u.length === 1 ? 'usado' : 'usados'}</small>
      <div class="pips">${Array.from({ length: n }, (_, i) => i < u.length ? `<i class="usado ${k}" title="Usado en ${u[i]}">${u[i]}</i>` : `<i class="${k}"></i>`).join('')}</div></div></div>`;
  }).join('')}</div>`;
};

/** Cabecera del fin de semana: nombre del GP, formato y botón para volver a ver el circuito. */
GP.cabecera = ({ formato = 'Con clasificación', extra = '' } = {}) => `
  <header class="finde-top">
    <img class="traza" src="${GP.svg('barcelona')}" alt="">
    <div><span class="kicker">Ronda 9 de 24 · ${formato}</span><h1 class="titular">Gran Premio de <em>España</em></h1></div>
    <span class="spacer"></span>${extra}
    <button class="ghost"><svg class="ico"><use href="#Eye"/></svg>Ver el circuito</button>
  </header>`;

/** «i» de una gráfica: abre o cierra su explicación (aria-controls) y lo dice con aria-expanded. */
GP.info = id => `<button class="info-btn" aria-expanded="false" aria-controls="${id}" aria-label="Qué es esta gráfica" onclick="GP.abre(this)">i</button>`;
GP.abre = boton => { const panel = document.getElementById(boton.getAttribute("aria-controls")); const abierto = boton.getAttribute("aria-expanded") === "true"; boton.setAttribute("aria-expanded", String(!abierto)); panel.hidden = abierto; };
