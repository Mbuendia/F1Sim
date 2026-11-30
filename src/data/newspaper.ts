/**
 * [MD21, 30/11/2026] Banco de «El Pit Diario», el periódico de parodia del Desafío (maqueta docs/design/md-maquetas/
 * periodico-final.webp): para cada momento, varios titulares con su entradilla y la etiqueta de la portada. Huecos:
 * {EQUIPO} tu equipo, {PILOTO} tu piloto, {CIRCUITO}, {PUESTO}, {ANIO}, {POSICION} tu puesto en constructores,
 * {ESTRELLA} y {DESTINO} el fichaje sonado, {DECISION} lo que aprueba la federación. Solo nombres de parodia.
 */
export type NewsKind = 'victoria' | 'podio' | 'temporada' | 'fichaje' | 'votacion' | 'despido';
export const NEWS_KINDS: NewsKind[] = ['victoria', 'podio', 'temporada', 'fichaje', 'votacion', 'despido'];

export interface NewsTemplate { headline: string; standfirst: string }

export const NEWS_MASTHEAD = { name: 'El Pit Diario', motto: 'El periódico que nunca entra en boxes', price: '1,50 € · con la pegatina de regalo' };

export const NEWS_KICKER: Record<NewsKind, string> = {
  victoria: 'Exclusiva · {CIRCUITO}', podio: 'Deportes · {CIRCUITO}', temporada: 'Balance · temporada {ANIO}',
  fichaje: 'Mercado · bombazo', votacion: 'Federación · reglamento {ANIO}', despido: 'Última hora',
};

export const NEWS_BANK: Record<NewsKind, NewsTemplate[]> = {
  victoria: [
    { headline: '¡Pelotazo en {CIRCUITO}!', standfirst: '{EQUIPO} gana con {PILOTO} y el paddock pide explicaciones a la federación. En la fábrica nadie encuentra el himno.' },
    { headline: '{PILOTO} lo borda', standfirst: 'Victoria de {EQUIPO} en {CIRCUITO}. Los rivales revisan la telemetría; los aficionados, el calendario de la próxima.' },
    { headline: 'Champán para {EQUIPO}', standfirst: '{PILOTO} gana en {CIRCUITO} y el muro tarda tres segundos en creérselo. El jefe pide que no le despierten.' },
    { headline: 'Nadie para a {PILOTO}', standfirst: 'Exhibición en {CIRCUITO}: {EQUIPO} gana y el resto de la parrilla mira su coche como quien mira un truco de magia.' },
    { headline: 'Domingo de gloria', standfirst: '{EQUIPO} gana en {CIRCUITO}. El contable ya ha subido el precio de las gorras.' },
  ],
  podio: [
    { headline: 'Al cajón en {CIRCUITO}', standfirst: '{PILOTO} acaba {PUESTO}.º y {EQUIPO} estrena podio este año. El champán del armario por fin sale.' },
    { headline: '{PILOTO} sube al podio', standfirst: '{PUESTO}.º en {CIRCUITO}. En {EQUIPO} hablan de «paso adelante»; en la cafetería, de «ya era hora».' },
    { headline: 'Por fin la foto', standfirst: 'Primer podio del año para {EQUIPO}: {PILOTO}, {PUESTO}.º en {CIRCUITO}, con el trofeo del revés.' },
    { headline: '{EQUIPO} asoma la cabeza', standfirst: '{PILOTO} se cuela en el podio de {CIRCUITO}. Los de arriba ya no miran solo por el retrovisor de los demás.' },
    { headline: 'Un escalón cada vez', standfirst: '{PUESTO}.º para {PILOTO} en {CIRCUITO}. El jefe de {EQUIPO} promete no llorar en la rueda de prensa. Llora.' },
  ],
  temporada: [
    { headline: '{EQUIPO}, {POSICION}.º del mundo', standfirst: 'Se cierra la temporada {ANIO}. Balance, cuentas y una cena de equipo en la que nadie habla de la estrategia de Mónaco.' },
    { headline: 'Así acaba {ANIO}', standfirst: '{EQUIPO} cierra el año {POSICION}.º en constructores. La directiva ya prepara la carta a los Reyes Magos.' },
    { headline: 'Cierre de curso', standfirst: '{POSICION}.º puesto para {EQUIPO} en {ANIO}. Los mecánicos se van de vacaciones; el túnel de viento, no.' },
    { headline: 'La temporada en una línea', standfirst: '{EQUIPO}: {POSICION}.º en {ANIO}. Hubo noches buenas, noches malas y una pizza fría en cada viaje.' },
    { headline: 'Telón en {ANIO}', standfirst: '{EQUIPO} acaba {POSICION}.º. El jefe resume el año con una palabra que no podemos publicar.' },
  ],
  fichaje: [
    { headline: '¡{ESTRELLA} se va a {DESTINO}!', standfirst: 'Bombazo en el mercado: {DESTINO} paga la cláusula y el paddock se queda sin palabras. Bueno, con algunas.' },
    { headline: 'El fichaje del invierno', standfirst: '{ESTRELLA} firma por {DESTINO}. Su antiguo equipo dice que «ya lo sabía»; su agente, que pide un aumento.' },
    { headline: '{DESTINO} rompe la hucha', standfirst: 'Se lleva a {ESTRELLA} pagando la cláusula. En las demás fábricas hacen cuentas y suspiran.' },
    { headline: 'Terremoto en el paddock', standfirst: '{ESTRELLA} cambia de casa: {DESTINO}. Las camisetas viejas ya están rebajadas al 70 %.' },
    { headline: '{ESTRELLA}, de rojo pasión a lo que toque', standfirst: '{DESTINO} se queda con la estrella del mercado. La foto de la firma tiene más flashes que una final.' },
  ],
  votacion: [
    { headline: 'La federación decide', standfirst: 'Para {ANIO}: {DECISION}. Unos aplauden, otros llaman a sus abogados y todos piden la palabra.' },
    { headline: 'Nuevas reglas para {ANIO}', standfirst: '{DECISION}. El presidente lo celebra con un comunicado sobre el comunicado.' },
    { headline: 'Votos, pactos y bocadillos', standfirst: 'La sala de votación sale con {DECISION}. Hubo dinero, miradas y un pupitre que no funcionaba.' },
    { headline: 'El reglamento se mueve', standfirst: 'Lo aprobado para {ANIO}: {DECISION}. Los ingenieros ya están dibujando en servilletas.' },
    { headline: 'Así queda {ANIO}', standfirst: 'La federación vota: {DECISION}. Medio paddock dice que es un escándalo y la otra mitad, que es justicia.' },
  ],
  despido: [
    { headline: '¡Despedido!', standfirst: 'La directiva de {EQUIPO} pierde la paciencia tras {ANIO}. El jefe recoge la taza y la foto con el trofeo de bolos.' },
    { headline: 'Se acabó la aventura', standfirst: '{EQUIPO} cambia de jefe. La carta llegó con sello rojo y sin despedida.' },
    { headline: 'Adiós al muro', standfirst: 'La directiva de {EQUIPO} decide: hasta aquí. El paddock aplaude por educación y por curiosidad.' },
    { headline: 'Fin de ciclo en {EQUIPO}', standfirst: 'Dos temporadas sin cumplir y la junta enseña la puerta. El jefe promete escribir un libro.' },
    { headline: 'Silla vacía', standfirst: 'En {EQUIPO} la silla de la cabecera ya mira a la ventana. Se busca jefe con paciencia y buen café.' },
  ],
};

/** Columna de la sala de prensa cuando no ha habido rueda de prensa: guasa de relleno. */
export const PRESS_FILLER = [
  'El jefe de {EQUIPO} no ha querido hablar con la prensa. Se le vio con gafas de sol en interior y un bocadillo.',
  'En {EQUIPO} prefieren hablar en la pista. La pista, de momento, no ha dicho nada.',
  'El jefe de prensa de {EQUIPO} asegura que «todo está bajo control». Lo dijo dos veces, por si acaso.',
];

/** Pie de la portada cuando no hay rumores: el mercado de siempre. */
export const MARKET_FILLER = [
  'Mercado: Verstoppen «no descarta nada» (lo ha dicho 14 veces).',
  'Mercado: nadie ficha a nadie, pero todos cenan con todos.',
  'Mercado: un agente ha cambiado de móvil. El paddock tiembla.',
];
