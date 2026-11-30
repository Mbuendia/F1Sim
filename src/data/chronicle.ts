/**
 * [MD8, 27/11/2026] Banco de textos de «Tu crónica» (maqueta docs/design/md-maquetas/despido.html): para cada hito de la
 * partida, varios titulares con su frase, con la guasa de la casa. Los huecos van entre llaves y se rellenan con los
 * nombres de la partida: {EQUIPO}, {PILOTO}, {COMPANERO}, {CIRCUITO}, {PUESTO}, {ANIO}, {TEMPORADAS}, {DECISION},
 * {OPCION}, {RIESGO}, {VENTAJA}, {ESTRELLA} y {DESTINO}. Solo nombres de parodia.
 */
export type ChronicleKind =
  | 'puntos' | 'podio' | 'victoria' | 'doblePodio' | 'dobleAbandono'
  | 'campeon' | 'campeonPiloto' | 'mejorPuesto' | 'objetivos' | 'fallado' | 'despido'
  | 'decision' | 'riesgo' | 'ventaja' | 'maldicion' | 'fichaje' | 'seVa' | 'rumor'
  // [MD9] Lo elegido al empezar con los desbloqueos: la ventaja inicial y cada reto.
  | 'desbloqueo' | 'reto'
  // [MD12] Lo que aprueba la federación para el año siguiente.
  | 'reglamento'
  // [MD13] Los agujeros del reglamento: el que encuentras y el que te prohíben o te sancionan.
  | 'agujero' | 'prohibido' | 'sancion'
  // [MD19] La frase más sonada de una rueda de prensa ({DECISION}).
  | 'prensa';

export interface ChronicleTemplate { title: string; text: string }

/** Cuánto pesa cada hito para ser el titular del año (gana el que más pesa; a igualdad, el primero). */
export const CHRONICLE_WEIGHT: Record<ChronicleKind, number> = {
  despido: 100, campeon: 95, campeonPiloto: 90, victoria: 85, mejorPuesto: 70, podio: 65, fichaje: 60, doblePodio: 58,
  fallado: 55, seVa: 50, maldicion: 45, riesgo: 42, puntos: 40, dobleAbandono: 38, objetivos: 35, rumor: 30, ventaja: 28, decision: 20,
  reto: 33, desbloqueo: 25, reglamento: 22, agujero: 32, prohibido: 48, sancion: 52, prensa: 26,
};

export const CHRONICLE: Record<ChronicleKind, ChronicleTemplate[]> = {
  puntos: [
    { title: 'Los primeros puntos', text: '{PILOTO} puntúa en {CIRCUITO}. En la fábrica alguien llora y dice que es alergia.' },
    { title: 'Ya no estamos a cero', text: 'Primeros puntos de {EQUIPO} con {PILOTO} en {CIRCUITO}. El contable los apunta con bolígrafo, por si acaso.' },
    { title: 'Un punto de partida', text: '{PILOTO} rasca puntos en {CIRCUITO}. La directiva pide enmarcar la clasificación.' },
  ],
  podio: [
    { title: 'Primer podio', text: '{PILOTO} acaba {PUESTO}.º en {CIRCUITO}. El champán del armario llevaba ahí desde la temporada pasada.' },
    { title: 'Champán en {CIRCUITO}', text: 'Primer podio de la partida: {PILOTO}, {PUESTO}.º. El jefe de prensa no sabía qué cara poner.' },
    { title: 'Subimos al cajón', text: '{PILOTO} se sube al podio en {CIRCUITO} y hace la foto con el trofeo del revés.' },
  ],
  victoria: [
    { title: 'Primera victoria', text: '{PILOTO} gana en {CIRCUITO}. Nadie en {EQUIPO} sabía dónde estaba el himno.' },
    { title: 'Ganamos en {CIRCUITO}', text: 'Primera victoria de la partida. {PILOTO} cruza la meta y el muro tarda tres segundos en creérselo.' },
    { title: 'Lo nunca visto', text: '{PILOTO} gana en {CIRCUITO}. La directiva convoca una reunión para decidir cómo presumir.' },
  ],
  doblePodio: [
    { title: 'Doble podio', text: '{PILOTO} y {COMPANERO} en el cajón de {CIRCUITO}. Por una vez se dan la mano sin abogados.' },
    { title: 'Los dos ahí arriba', text: 'Doble podio en {CIRCUITO}. El fotógrafo de {EQUIPO} pide un objetivo más ancho.' },
    { title: 'Media parrilla celebra', text: '{PILOTO} y {COMPANERO} al podio en {CIRCUITO}. Hoy no hay órdenes de equipo que discutir.' },
  ],
  dobleAbandono: [
    { title: 'Abandono doble', text: 'Los dos coches fuera en {CIRCUITO}. El camión de vuelta lleva más piezas que ganas.' },
    { title: 'Domingo de grúa', text: 'Ni {PILOTO} ni {COMPANERO} ven la bandera en {CIRCUITO}. Los mecánicos piden el día libre.' },
    { title: 'Cero coches en meta', text: '{CIRCUITO} se traga a los dos de {EQUIPO}. La directiva no llama: escribe.' },
  ],
  campeon: [
    { title: 'Campeones del mundo', text: '{EQUIPO} gana el mundial de constructores de {ANIO}. Ni el consejo se lo cree.' },
    { title: 'El título es nuestro', text: 'Campeones de constructores en {ANIO}. La taza de la directiva ahora tiene una estrella.' },
    { title: 'El mundial a casa', text: '{EQUIPO}, campeón de {ANIO}. Hay que hacer sitio en la vitrina: fuera los trofeos de bolos.' },
  ],
  campeonPiloto: [
    { title: '{PILOTO}, campeón', text: '{PILOTO} gana el mundial de pilotos de {ANIO}. Su madre ya lo sabía desde el karting.' },
    { title: 'Corona para {PILOTO}', text: 'Mundial de pilotos de {ANIO} para {PILOTO}, de {EQUIPO}. El número 1 ya está en el coche.' },
    { title: 'Campeón de la casa', text: '{PILOTO} se lleva el título de {ANIO}. El contrato nuevo lo negocia él, y lo sabe.' },
  ],
  mejorPuesto: [
    { title: 'El mejor año', text: '{EQUIPO} acaba {PUESTO}.º en constructores, su mejor puesto de la partida. Se nota en el café.' },
    { title: 'Subimos en la tabla', text: '{PUESTO}.º en {ANIO}. Nunca habíamos estado tan arriba y la junta lo dice cada lunes.' },
    { title: 'Récord de la casa', text: '{EQUIPO} cierra {ANIO} en {PUESTO}.º. El becario hace una gráfica que solo sube.' },
  ],
  objetivos: [
    { title: 'Objetivos cumplidos', text: '{EQUIPO} acaba {PUESTO}.º y la directiva firma el año sin mirar la letra pequeña.' },
    { title: 'La junta sonríe', text: 'Año cumplido: {PUESTO}.º en constructores. Hay pastas en la reunión del lunes.' },
    { title: 'Aprobado en {ANIO}', text: 'Los objetivos de {ANIO} se cumplen. La directiva dice «bien» y nadie sabe si es ironía.' },
  ],
  fallado: [
    { title: 'Año sin objetivos', text: '{EQUIPO} acaba {PUESTO}.º y no llega. La directiva deja de saludar en el ascensor.' },
    { title: 'Suspenso en {ANIO}', text: 'Los objetivos de {ANIO} se quedan en el aire. Llega una carta con membrete y sin besos.' },
    { title: 'La junta toma nota', text: '{PUESTO}.º en {ANIO}, por debajo de lo pedido. Te mueven la plaza de aparcamiento.' },
  ],
  despido: [
    { title: 'Despedido', text: 'Tras {TEMPORADAS}, la directiva de {EQUIPO} prescinde de ti. Puedes quedarte la taza.' },
    { title: 'Fin de la aventura', text: '{TEMPORADAS} al frente de {EQUIPO} y una carta para despedirse. La tarjeta de acceso ya no abre.' },
    { title: 'Te enseñan la puerta', text: 'La directiva de {EQUIPO} da las gracias por {TEMPORADAS}. La puerta, por cierto, es esa.' },
  ],
  decision: [
    { title: '{DECISION}', text: 'Lo decides tú: «{OPCION}». En la sede asienten, que es gratis.' },
    { title: '{DECISION}', text: 'Eliges «{OPCION}» y el resto del muro finge que lo veía venir.' },
    { title: '{DECISION}', text: 'Firmado y sellado: «{OPCION}». El acta de la reunión cabe en un pósit.' },
  ],
  riesgo: [
    { title: 'Salió mal', text: '«{DECISION}»: eliges «{OPCION}» y pasa lo que temías. {RIESGO}.' },
    { title: 'La jugada se tuerce', text: '«{OPCION}» parecía buena idea. {RIESGO}, y la junta lo apunta.' },
    { title: 'Lección aprendida', text: '«{DECISION}» acaba regular: {RIESGO}. Nadie dice «te lo dije» en voz alta.' },
  ],
  ventaja: [
    { title: '{VENTAJA}', text: 'Nueva ventaja para la vitrina: {VENTAJA}. El equipo lo celebra con bocadillos.' },
    { title: 'Algo a favor', text: 'Consigues «{VENTAJA}». Por fin una buena noticia que no es el menú del comedor.' },
    { title: 'Carta ganadora', text: '«{VENTAJA}» pasa a la colección de {EQUIPO}. Se nota en el paso por boxes y en el ánimo.' },
  ],
  maldicion: [
    { title: '{VENTAJA}', text: 'Te cae una maldición: {VENTAJA}. Alguien rompió un espejo en el motorhome.' },
    { title: 'Mal fario', text: '«{VENTAJA}» entra en la colección. No era la carta que querías, pero era la que había.' },
    { title: 'El pacto tenía letra pequeña', text: 'Aceptas el trato y llega «{VENTAJA}». El abogado del equipo se va de vacaciones.' },
  ],
  fichaje: [
    { title: 'Fichaje sonado', text: '{ESTRELLA} firma por {DESTINO}. El paddock no habla de otra cosa en todo el invierno.' },
    { title: 'Bombazo en el mercado', text: '{ESTRELLA} se va a {DESTINO}. Las camisetas viejas pasan a valer el doble.' },
    { title: 'El invierno de {ESTRELLA}', text: '{DESTINO} se lleva a {ESTRELLA}. Los periodistas sacan las fotos de la cena de verano.' },
  ],
  seVa: [
    { title: '{PILOTO} se va', text: '{PILOTO} pidió salir y se va a {DESTINO}. En su taquilla solo deja una nota: «suerte».' },
    { title: 'Adiós, {PILOTO}', text: '{PILOTO} cumple su palabra y deja {EQUIPO} rumbo a {DESTINO}. Nadie le pide la llave del garaje.' },
    { title: 'Puerta giratoria', text: 'El ánimo de {PILOTO} no aguantó: se marcha a {DESTINO}. Los mecánicos reparten su silla.' },
  ],
  rumor: [
    { title: 'El rumor era verdad', text: 'El paddock lo dijo en verano: {ESTRELLA} acaba en {DESTINO}. Ahora todos lo sabían.' },
    { title: 'Ya se decía', text: '{ESTRELLA} a {DESTINO}, como contaban los rumores. El mecánico del asiento tenía razón.' },
    { title: 'Humo con fuego', text: 'Se cumple el rumor: {ESTRELLA} firma por {DESTINO}. Los que dijeron «humo» invitan a cenar.' },
  ],
  agujero: [
    { title: 'Un agujero en el reglamento', text: 'Los ingenieros de {EQUIPO} encuentran «{DECISION}». Nadie en la fábrica sabe nada, oficialmente.' },
    { title: 'Lectura creativa', text: '{EQUIPO} descubre «{DECISION}». El reglamento no lo prohíbe; tampoco lo invita.' },
    { title: 'Eureka en la fábrica', text: '«{DECISION}»: lo que {EQUIPO} ha encontrado entre las líneas del reglamento.' },
  ],
  prohibido: [
    { title: 'Se acabó el truco', text: 'La federación prohíbe «{DECISION}». En {EQUIPO} lo llaman «evolución del reglamento».' },
    { title: 'Prohibido', text: '«{DECISION}» queda fuera de la ley. {EQUIPO} vuelve a la normalidad, a regañadientes.' },
    { title: 'Los comisarios dicen no', text: 'Tras la protesta, «{DECISION}» queda prohibido. El ingeniero responsable pide unas vacaciones.' },
  ],
  sancion: [
    { title: 'Multa y bronca', text: 'La federación prohíbe «{DECISION}» y multa a {EQUIPO}. La junta no está contenta.' },
    { title: 'Pillados', text: '{EQUIPO}, sancionado por «{DECISION}». El cheque de la multa sale con cara de pocos amigos.' },
    { title: 'Caro el atajo', text: '«{DECISION}» le cuesta a {EQUIPO} una multa y la paciencia de la directiva.' },
  ],
  reglamento: [
    { title: 'La federación cambia las reglas', text: 'Para {ANIO}: «{DECISION}». En {EQUIPO} se encierran a releer el reglamento.' },
    { title: 'Votación en la federación', text: 'Los equipos votan y sale «{DECISION}» para {ANIO}. Don Fermín Banderín lo llama consenso.' },
    { title: 'Reglas nuevas para {ANIO}', text: '«{DECISION}». {EQUIPO} jura que lo vio venir.' },
  ],
  desbloqueo: [
    { title: 'Se empieza con «{VENTAJA}»', text: 'Lo aprendido en otras partidas llega a {EQUIPO}: «{VENTAJA}» desde el primer día. Nadie pregunta de dónde sale.' },
    { title: 'Un as en la manga', text: '{EQUIPO} arranca con «{VENTAJA}». La directiva cree que fue idea suya.' },
    { title: 'Herencia de otra vida', text: '«{VENTAJA}» viene de serie en {EQUIPO}. El becario jura que ya estaba en el inventario.' },
  ],
  reto: [
    { title: 'Reto aceptado: «{VENTAJA}»', text: 'Empiezas con «{VENTAJA}» porque quieres. La junta no entiende nada, pero la puntuación sube.' },
    { title: 'Por gusto: «{VENTAJA}»', text: '{EQUIPO} arranca cuesta arriba con «{VENTAJA}». Más mérito, más puntos.' },
    { title: 'Modo difícil', text: '«{VENTAJA}» desde la primera carrera. En la fábrica alguien susurra «masoquista».' },
  ],
  prensa: [
    { title: '«{DECISION}»', text: 'El jefe de {EQUIPO}, en la sala de prensa de {CIRCUITO}. La frase da la vuelta al paddock.' },
    { title: 'Titular en {CIRCUITO}', text: '«{DECISION}», suelta el jefe de {EQUIPO} ante los micrófonos. El jefe de prensa pide una tila.' },
    { title: 'Palabra de jefe', text: '«{DECISION}». Lo dice el jefe de {EQUIPO} y al día siguiente lo repite medio paddock.' },
  ],
};
