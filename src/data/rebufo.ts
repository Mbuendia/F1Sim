/**
 * [MD7, 27/11/2026] Banco de frases de «Rebufo», la red social de parodia del Desafío. Cada frase tiene su momento, su
 * autor y huecos que se rellenan con la partida: {EQUIPO} tu equipo, {PILOTO} y {COMPANERO} tus pilotos, {GANADOR} y
 * {RIVAL} quien ganó y su equipo, {PUESTO}, {CIRCUITO}, {DECISION} el título del dilema, {CARTA} la carta elegida,
 * {ESTRELLA} y {DESTINO} el fichaje sonado, {ANIO} el año. Solo nombres de parodia; sin internet y al instante.
 */
export type RebufoAuthor = 'equipo' | 'piloto' | 'rival' | 'aficion' | 'prensa' | 'federacion' | 'memes';
export type RebufoTrigger = 'victoria' | 'podio' | 'puntos' | 'cero' | 'abandono' | 'rivalGana' | 'decision' | 'evento' | 'fichaje' | 'rumor' | 'despido' | 'invierno'
  /** [MD12] La votación de la federación ({DECISION}: lo aprobado o «Todo sigue igual»). */
  | 'votacion'
  /** [MD13] Protesta contra un agujero del reglamento y copia de los rivales ({DECISION}: el agujero). */
  | 'protesta' | 'copia'
  /** [MD19] La rueda de prensa ({DECISION}: la frase más sonada) y el pique con el rival, ganado o perdido. */
  | 'prensa' | 'piqueGanado' | 'piquePerdido';

export interface RebufoTemplate { trigger: RebufoTrigger; author: RebufoAuthor; text: string; poll?: string[] }

/** Cuentas fijas. Las del equipo, los pilotos y los rivales salen de la partida. */
export const ACCOUNTS = {
  prensa: [{ name: 'Lucía Pistón', handle: 'LuciaPiston', verified: true }, { name: 'El Pit Diario', handle: 'ElPitDiario', verified: true }, { name: 'Radio Rebufo', handle: 'RadioRebufo', verified: true }],
  federacion: [{ name: 'Federación', handle: 'ElComunicado', verified: true }],
  memes: [{ name: 'MuroDeBoxes', handle: 'MuroDeBoxes', verified: false }, { name: 'Curva Uno TV', handle: 'CurvaUnoTV', verified: false }, { name: 'Neumático Triste', handle: 'NeumaticoTriste', verified: false }],
  aficion: [{ name: 'Paquita Rebufo', handle: 'Paquita_Rebufo', verified: false }, { name: 'El del Sofá', handle: 'ElDelSofa', verified: false }, { name: 'Tifosi de Chinchón', handle: 'TifosiChinchon', verified: false },
    { name: 'Manolo DRS', handle: 'ManoloDRS', verified: false }, { name: 'Abuela Telemetría', handle: 'AbuelaTelemetria', verified: false }],
} as const;

export const REBUFO: RebufoTemplate[] = [
  // Victoria
  { trigger: 'victoria', author: 'equipo', text: '¡VICTORIA en {CIRCUITO}! Gracias a todos. Y no, no os vamos a enseñar el fondo plano. 🤫' },
  { trigger: 'victoria', author: 'piloto', text: 'Increíble. Gracias, equipo. Esta noche no hay dieta. 🏆' },
  { trigger: 'victoria', author: 'aficion', text: 'He llorado más con la victoria de {PILOTO} que en mi boda. Mi mujer lo sabe.' },
  { trigger: 'victoria', author: 'prensa', text: '{EQUIPO} gana en {CIRCUITO} con {PILOTO}. El paddock pregunta qué han traído en el último camión.' },
  { trigger: 'victoria', author: 'memes', text: 'Los ingenieros de {RIVAL} viendo la telemetría de {EQUIPO}: 👁️👄👁️' },
  { trigger: 'victoria', author: 'federacion', text: 'Felicitamos a {EQUIPO} por su victoria. También revisaremos su coche, por pura costumbre.' },
  { trigger: 'victoria', author: 'memes', text: '¿Quién gana la próxima protesta contra {EQUIPO}?', poll: ['{RIVAL}', 'Errari', 'La federación, por cansancio'] },
  // Podio
  { trigger: 'podio', author: 'equipo', text: 'P{PUESTO} en {CIRCUITO}. ¡Podio! El champán ya está en la moqueta. 🍾' },
  { trigger: 'podio', author: 'piloto', text: 'Podio. Buen trabajo de todos. La próxima, el escalón de arriba.' },
  { trigger: 'podio', author: 'aficion', text: '{PILOTO} en el podio y yo con la camiseta del revés desde el jueves. No pienso cambiarla.' },
  { trigger: 'podio', author: 'prensa', text: '{PILOTO} sube al podio en {CIRCUITO} y {EQUIPO} ya no se esconde.' },
  { trigger: 'podio', author: 'memes', text: '{PILOTO} en el podio con cara de no saber qué hacer con el trofeo. Nosotros tampoco sabríamos.' },
  { trigger: 'podio', author: 'aficion', text: 'P{PUESTO}. Que alguien abrace al estratega de {EQUIPO}, se lo ha ganado.' },
  // Puntos
  { trigger: 'puntos', author: 'equipo', text: 'Puntos en {CIRCUITO}. Paso a paso. P{PUESTO} para {PILOTO}.' },
  { trigger: 'puntos', author: 'piloto', text: 'Buenos puntos hoy. El coche iba bien, yo iba mejor. 😎' },
  { trigger: 'puntos', author: 'aficion', text: 'P{PUESTO} con este coche es como aparcar un camión en un garaje de moto. Bravo, {PILOTO}.' },
  { trigger: 'puntos', author: 'prensa', text: '{EQUIPO} suma en {CIRCUITO}. Sin titulares, pero con puntos.' },
  { trigger: 'puntos', author: 'memes', text: 'El muro de {EQUIPO} celebrando un P{PUESTO} como si fuera un título. Respeto.' },
  { trigger: 'puntos', author: 'aficion', text: 'Mi abuela dice que {PILOTO} está más fino que nunca. Mi abuela no ve carreras, pero lo dice.' },
  // Cero
  { trigger: 'cero', author: 'aficion', text: '{EQUIPO} sin puntos en {CIRCUITO}. Me voy a hacer de ping-pong.' },
  { trigger: 'cero', author: 'memes', text: 'La estrategia de {EQUIPO} hoy: «Ya se nos ocurrirá algo». No se les ocurrió.' },
  { trigger: 'cero', author: 'prensa', text: 'Domingo para olvidar en {EQUIPO}: ni un punto en {CIRCUITO}.' },
  { trigger: 'cero', author: 'equipo', text: 'Hoy no ha salido. Volveremos más fuertes. O al menos más descansados.' },
  { trigger: 'cero', author: 'piloto', text: 'Día difícil. No hay excusas. Bueno, alguna hay, pero no la voy a decir aquí.' },
  { trigger: 'cero', author: 'aficion', text: 'El coche de {EQUIPO} tiene menos ritmo que mi tío bailando en las bodas.' },
  { trigger: 'cero', author: 'memes', text: '¿Qué ha fallado hoy en {EQUIPO}?', poll: ['El coche', 'La estrategia', 'El horóscopo'] },
  // Abandono
  { trigger: 'abandono', author: 'memes', text: 'Los dos coches de {EQUIPO} fuera. Han inventado el abandono sincronizado. 🩰' },
  { trigger: 'abandono', author: 'aficion', text: 'He apagado la tele cuando {PILOTO} se ha quedado parado. Luego la he vuelto a encender por si acaso. Seguía parado.' },
  { trigger: 'abandono', author: 'prensa', text: 'Desastre en {EQUIPO}: ningún coche ve la bandera a cuadros en {CIRCUITO}.' },
  { trigger: 'abandono', author: 'equipo', text: 'Hoy no hemos terminado. Estamos investigando qué ha pasado. Spoiler: nada bueno.' },
  { trigger: 'abandono', author: 'federacion', text: 'Recordamos a los equipos que el reglamento recomienda terminar las carreras.' },
  { trigger: 'abandono', author: 'memes', text: 'El mecánico de {EQUIPO} buscando la pieza rota: 🔍🔧🤡' },
  // Victoria de un rival
  { trigger: 'rivalGana', author: 'rival', text: 'Victoria en {CIRCUITO} para {GANADOR}. Seguimos empujando. 💪' },
  { trigger: 'rivalGana', author: 'prensa', text: '{GANADOR} gana en {CIRCUITO} y {RIVAL} sale reforzado.' },
  { trigger: 'rivalGana', author: 'memes', text: '{GANADOR} ganando otra vez y el resto mirando el móvil a ver si hay algo bueno en la tele.' },
  { trigger: 'rivalGana', author: 'aficion', text: 'Gana {GANADOR}. Yo quería otra cosa, pero tampoco me han preguntado.' },
  { trigger: 'rivalGana', author: 'memes', text: '¿Quién para a {GANADOR}?', poll: ['Nadie', 'La lluvia', 'Una protesta'] },
  { trigger: 'rivalGana', author: 'aficion', text: 'Si {GANADOR} sigue así le van a dar el título por correo.' },
  { trigger: 'rivalGana', author: 'federacion', text: 'Felicitamos a {GANADOR}. El resto de equipos puede presentar sus quejas en el formulario de siempre.' },
  // Decisiones entre carreras
  { trigger: 'decision', author: 'prensa', text: 'Movimiento en {EQUIPO}: «{DECISION}». La decisión, en manos del director.' },
  { trigger: 'decision', author: 'memes', text: 'Lo que dicen que pasa en {EQUIPO}: «{DECISION}». Lo que de verdad pasa: nadie lo sabe.' },
  { trigger: 'decision', author: 'aficion', text: 'He leído «{DECISION}» y me ha dado más miedo que el café del circuito.' },
  { trigger: 'decision', author: 'memes', text: '«{DECISION}». Esto en {EQUIPO} pasa un martes cualquiera.' },
  { trigger: 'decision', author: 'prensa', text: 'Fuentes de {EQUIPO} confirman: «{DECISION}». El director no quiso hacer declaraciones, pero puso cara.' },
  { trigger: 'decision', author: 'aficion', text: 'Si yo fuera el director de {EQUIPO} con lo de «{DECISION}»… menos mal que no lo soy.' },
  // Eventos de temporada
  { trigger: 'evento', author: 'prensa', text: '{EQUIPO} lo tiene claro: «{CARTA}». Veremos si les sale bien.' },
  { trigger: 'evento', author: 'memes', text: '{EQUIPO}: «{CARTA}». El resto del paddock: 📝📝📝' },
  { trigger: 'evento', author: 'equipo', text: 'Nuevo capítulo en {EQUIPO}: «{CARTA}». Ilusión a tope.' },
  { trigger: 'evento', author: 'aficion', text: '«{CARTA}». No sé qué significa, pero me gusta cómo suena.' },
  { trigger: 'evento', author: 'federacion', text: 'Tomamos nota de lo de {EQUIPO}: «{CARTA}». Tomamos nota de todo, en realidad.' },
  { trigger: 'evento', author: 'memes', text: '¿Saldrá bien lo de «{CARTA}» en {EQUIPO}?', poll: ['Sí, de calle', 'Ni de broma', 'Preguntad en julio'] },
  // Fichaje sonado
  { trigger: 'fichaje', author: 'prensa', text: 'BOMBAZO: {ESTRELLA} ficha por {DESTINO}. La cláusula, en cifras que marean.' },
  { trigger: 'fichaje', author: 'memes', text: '{ESTRELLA} recogiendo sus cosas del motorhome con una caja de cartón. 📦' },
  { trigger: 'fichaje', author: 'aficion', text: '{ESTRELLA} a {DESTINO}. Me compré su camiseta ayer. AYER.' },
  { trigger: 'fichaje', author: 'rival', text: 'Bienvenido a casa, {ESTRELLA}. 🤝' },
  { trigger: 'fichaje', author: 'memes', text: '¿Acierta {ESTRELLA} yéndose a {DESTINO}?', poll: ['Fichaje del año', 'Error histórico', 'Solo quería un mono nuevo'] },
  { trigger: 'fichaje', author: 'federacion', text: 'Recordamos que los fichajes deben comunicarse por escrito. Las fotos con gafas de sol no cuentan.' },
  // Rumores que se cumplen
  { trigger: 'rumor', author: 'memes', text: 'Os lo dijimos. Lo de {ESTRELLA} y {DESTINO} era verdad. Ahora, a por la siguiente.' },
  { trigger: 'rumor', author: 'prensa', text: 'Confirmado lo que se rumoreaba: {ESTRELLA} correrá en {DESTINO}.' },
  { trigger: 'rumor', author: 'aficion', text: 'Yo ya lo sabía lo de {ESTRELLA}. Mi cuñado conoce a un mecánico.' },
  { trigger: 'rumor', author: 'memes', text: 'El rumor de {ESTRELLA} a {DESTINO}: humo durante meses, fuego en invierno. 🔥' },
  { trigger: 'rumor', author: 'prensa', text: 'El mercado se mueve: {ESTRELLA} y {DESTINO}, juntos el año que viene.' },
  // Despido
  { trigger: 'despido', author: 'prensa', text: 'ÚLTIMA HORA: {EQUIPO} prescinde de su director tras no cumplir los objetivos.' },
  { trigger: 'despido', author: 'memes', text: 'El director de {EQUIPO} saliendo del edificio con la taza. Al menos le han dejado la taza. ☕' },
  { trigger: 'despido', author: 'aficion', text: 'Gracias por todo, jefe. Bueno, por casi todo.' },
  { trigger: 'despido', author: 'equipo', text: '{EQUIPO} comunica la salida de su director. Le deseamos suerte en sus próximos retos.' },
  { trigger: 'despido', author: 'federacion', text: 'Lamentamos la salida del director de {EQUIPO}. Nos deja tres recursos sin contestar.' },
  { trigger: 'despido', author: 'memes', text: '¿Quién será el nuevo director de {EQUIPO}?', poll: ['Un ingeniero', 'Un influencer', 'El de la cafetería'] },
  // Invierno
  { trigger: 'invierno', author: 'prensa', text: 'Se cierra el {ANIO}. {EQUIPO} ya piensa en el coche nuevo.' },
  { trigger: 'invierno', author: 'memes', text: 'Pretemporada: cuando todos los coches son los más rápidos del mundo en las presentaciones.' },
  { trigger: 'invierno', author: 'aficion', text: 'Cuatro meses sin carreras. Voy a tener que hablar con mi familia.' },
  { trigger: 'invierno', author: 'equipo', text: 'Gracias por el {ANIO}. Lo mejor está por venir. (Lo decimos todos los años, pero esta vez va en serio).' },
  { trigger: 'invierno', author: 'memes', text: '¿Cómo acabará {EQUIPO} el año que viene?', poll: ['Arriba', 'En medio', 'Mejor no preguntar'] },
  { trigger: 'invierno', author: 'federacion', text: 'Os dejamos el reglamento del año que viene. Son solo 412 páginas. Feliz invierno.' },
  { trigger: 'victoria', author: 'aficion', text: 'Hoy en mi pueblo hay fiesta por {PILOTO}. Mañana, resaca por {PILOTO}.' },
  { trigger: 'podio', author: 'federacion', text: 'Recordamos a {PILOTO} que el champán se rocía, no se bebe entero.' },
  { trigger: 'puntos', author: 'federacion', text: 'Confirmamos el resultado de {CIRCUITO}. Nadie ha protestado. Es raro, pero lo celebramos.' },
  { trigger: 'cero', author: 'prensa', text: 'En {EQUIPO} ya miran el calendario: quedan carreras para arreglarlo. Pocas, pero quedan.' },
  { trigger: 'abandono', author: 'aficion', text: 'He comprado entradas para ver a {EQUIPO} en directo. ¿Me devuelven el dinero si no terminan?' },
  { trigger: 'rivalGana', author: 'rival', text: 'Otro domingo, otro trofeo. Gracias a todo el equipo de {RIVAL}. 🏆' },
  { trigger: 'decision', author: 'federacion', text: 'Estamos al tanto de lo de {EQUIPO} («{DECISION}»). Por ahora, sin comentarios. Por ahora.' },
  { trigger: 'fichaje', author: 'aficion', text: 'Si {ESTRELLA} puede cambiar de equipo, yo puedo cambiar de compañía de teléfono. Mañana lo hago.' },
  { trigger: 'invierno', author: 'prensa', text: 'Balance del {ANIO}: {EQUIPO} cierra la temporada con más preguntas que respuestas.' },
  // [MD12] Votación de la federación
  { trigger: 'votacion', author: 'federacion', text: 'Comunicado oficial tras la votación: «{DECISION}». Don Fermín Banderín agradece a los equipos su espíritu constructivo.' },
  { trigger: 'votacion', author: 'prensa', text: 'La federación ha votado: «{DECISION}». En {EQUIPO} ya hacen cuentas.' },
  { trigger: 'votacion', author: 'memes', text: 'Los equipos saliendo de la votación de la federación («{DECISION}»): 🤝😇. Los equipos en el aparcamiento: 🔪' },
  { trigger: 'votacion', author: 'aficion', text: '«{DECISION}». Yo solo quiero saber si el año que viene se adelanta o no.' },
  // [MD13] Agujeros del reglamento
  { trigger: 'protesta', author: 'rival', text: 'Hemos presentado una protesta formal contra {EQUIPO} por «{DECISION}». Por el deporte. Y por los puntos.' },
  { trigger: 'protesta', author: 'federacion', text: 'Los comisarios estudian «{DECISION}» en el coche de {EQUIPO}. Han pedido lupa, metro y un café largo.' },
  { trigger: 'protesta', author: 'prensa', text: 'Polémica en el paddock: los rivales señalan «{DECISION}» en {EQUIPO}. La federación decidirá.' },
  { trigger: 'protesta', author: 'memes', text: 'Los ingenieros de {EQUIPO} explicando «{DECISION}» a los comisarios: 🧑‍🏫📐🙃' },
  { trigger: 'protesta', author: 'aficion', text: 'Si «{DECISION}» es trampa o genialidad depende de si eres de {EQUIPO} o no. Yo lo tengo claro.' },
  { trigger: 'copia', author: 'prensa', text: 'Media parrilla aparece con su versión de «{DECISION}». En {EQUIPO} ya no son los únicos listos.' },
  { trigger: 'copia', author: 'memes', text: '{EQUIPO} inventando «{DECISION}» / el resto de la parrilla una semana después: 📸📸📸' },
  { trigger: 'copia', author: 'equipo', text: 'Nos halaga que copien «{DECISION}». Nos halagaría más que no lo hicieran.' },
  { trigger: 'votacion', author: 'equipo', text: 'Respetamos la decisión de la federación («{DECISION}»). Nuestros abogados también la respetan, de momento.' },
  // [MD19] Ruedas de prensa y piques
  { trigger: 'prensa', author: 'prensa', text: '«{DECISION}». El jefe de {EQUIPO}, hoy en la sala de prensa. Tomamos nota.' },
  { trigger: 'prensa', author: 'memes', text: 'El jefe de {EQUIPO} en rueda de prensa: «{DECISION}». El jefe de prensa, detrás: 😐' },
  { trigger: 'prensa', author: 'aficion', text: '«{DECISION}». Este hombre dice lo que todos pensamos. Que le den un programa de radio.' },
  { trigger: 'prensa', author: 'aficion', text: 'Yo con el jefe de {EQUIPO} hasta el final, pero lo de «{DECISION}» no hacía falta decirlo en voz alta.' },
  { trigger: 'prensa', author: 'federacion', text: 'Recordamos a todos los equipos que en la sala de prensa también hay normas. Lo decimos por nada. Por «{DECISION}».' },
  { trigger: 'prensa', author: 'memes', text: '¿Qué te parece lo que ha dicho el jefe de {EQUIPO}?', poll: ['Un genio', 'Que se calle', 'Quiero más'] },
  { trigger: 'piqueGanado', author: 'equipo', text: 'Dijimos que en pista se vería. Se ha visto. Saludos a {RIVAL}. 👋' },
  { trigger: 'piqueGanado', author: 'prensa', text: '{EQUIPO} acaba por delante de {RIVAL} tras el pique de la rueda de prensa. El jefe tenía razón.' },
  { trigger: 'piqueGanado', author: 'memes', text: '{RIVAL} tras perder el pique con {EQUIPO}: 🫠' },
  { trigger: 'piquePerdido', author: 'rival', text: 'Mucho hablar en la sala de prensa. En pista, por delante estábamos nosotros. Saludos a {EQUIPO}.' },
  { trigger: 'piquePerdido', author: 'prensa', text: '{RIVAL} acaba por delante y deja en mal lugar las palabras del jefe de {EQUIPO}.' },
  { trigger: 'piquePerdido', author: 'memes', text: 'El jefe de {EQUIPO} el jueves: 🦁 El jefe de {EQUIPO} el domingo: 🐑' },
];

/** Respuestas que pueden colgar de una publicación (de cualquier aficionado). */
export const REPLIES: string[] = [
  'Esto hay que enmarcarlo.', 'No me lo creo ni viéndolo.', 'Mi gato opina lo mismo.', 'Lo vi venir desde la vuelta 1.',
  'Pues yo no lo veo tan claro.', 'Que alguien guarde este mensaje para dentro de un año.', 'JAJAJAJA', 'Respeto máximo.',
  'Esto es lo que pasa cuando dejan al becario el muro.', 'Ni el guionista se lo cree.', 'Hilo 🧵', '¿Alguien tiene la repetición?',
];
