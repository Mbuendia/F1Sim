/**
 * [MD5, 27/11/2026] Ventajas y maldiciones del Desafío y eventos de temporada que las reparten. Cada ventaja tiene su
 * rareza y efectos reales: ritmo y fiabilidad (cambian el coche de tu equipo para el motor de carrera y la simulación
 * rápida), dinero por ronda (libro de cuentas), confianza de la junta y ánimo de los pilotos por Gran Premio, un suelo
 * de ánimo y la lluvia (solo en la simulación rápida). Cada evento tiene su escena y un montón de cartas: se ofrecen
 * tres; una carta da una o varias ventajas (un pacto: ventaja y maldición) y, a veces, dinero en el momento.
 * Las cifras son diseño del juego; el dinero va en miles. Solo nombres de parodia.
 */
export type Rarity = 'comun' | 'poco-comun' | 'rara' | 'legendaria' | 'maldicion';

export type PerkEffect =
  /** Cambio del rendimiento del coche (carPerformance; la parrilla va de 0,986 a 0,999). */
  | { kind: 'ritmo'; value: number }
  /** Cambio de la fiabilidad del coche (de 0 a 1). */
  | { kind: 'fiabilidad'; value: number }
  /** Dinero en cada ronda disputada (miles). */
  | { kind: 'dinero'; perRound: number }
  /** Confianza de la junta en cada Gran Premio. */
  | { kind: 'junta'; perRound: number }
  /** Ánimo de los dos pilotos en cada Gran Premio. */
  | { kind: 'animo'; perRound: number }
  /** El ánimo de tus pilotos no baja de aquí. */
  | { kind: 'animoSuelo'; floor: number }
  /** Ritmo extra (o menos) en carreras con lluvia, en la simulación rápida. */
  | { kind: 'lluvia'; value: number };

export interface Perk { id: string; name: string; rarity: Rarity; text: string; effects: PerkEffect[]; /** Lo que hace, en líneas cortas. */ lines: string[] }

export const RARITY_LABEL: Record<Rarity, string> = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', legendaria: 'Legendaria', maldicion: 'Maldición' };

export const PERKS: Perk[] = [
  { id: 'mecanicos-record', name: 'Mecánicos de récord', rarity: 'comun', text: 'Entrenan cambios de rueda hasta en la cena de Navidad. El coche lo agradece.', effects: [{ kind: 'fiabilidad', value: 0.006 }], lines: ['Fiabilidad del coche ▲'] },
  { id: 'especialistas-mojado', name: 'Especialistas en mojado', rarity: 'comun', text: 'Un ingeniero que se crió en Galicia y lee las nubes como un libro.', effects: [{ kind: 'lluvia', value: 0.15 }], lines: ['Más ritmo con lluvia (simulación rápida)'] },
  { id: 'radar-meteo', name: 'Radar meteorológico', rarity: 'comun', text: 'El meteorólogo ya acierta «al minuto». A veces.', effects: [{ kind: 'lluvia', value: 0.1 }], lines: ['Algo más de ritmo con lluvia (simulación rápida)'] },
  { id: 'contable-creativo', name: 'Contable creativo', rarity: 'comun', text: 'Encuentra dinero debajo de las alfombras del motorhome.', effects: [{ kind: 'dinero', perRound: 80 }], lines: ['+0,08 M por ronda'] },
  { id: 'patrocinador-generoso', name: 'Patrocinador generoso', rarity: 'poco-comun', text: 'Paga a tiempo y no pregunta por los resultados. Un unicornio.', effects: [{ kind: 'dinero', perRound: 150 }], lines: ['+0,15 M por ronda'] },
  { id: 'psicologo', name: 'Psicólogo del equipo', rarity: 'poco-comun', text: 'Sesiones de respiración antes de cada salida. Hasta el jefe de mecánicos va.', effects: [{ kind: 'animoSuelo', floor: 40 }], lines: ['El ánimo de tus pilotos no baja de 40'] },
  { id: 'tunel-nocturno', name: 'Túnel de noche', rarity: 'poco-comun', text: 'Horas de túnel baratas a las tres de la mañana. El café corre a cuenta del equipo.', effects: [{ kind: 'ritmo', value: 0.001 }], lines: ['Ritmo del coche ▲'] },
  { id: 'vestuario-unido', name: 'Vestuario unido', rarity: 'poco-comun', text: 'Barbacoa los jueves. Los pilotos hasta se pasan la sal.', effects: [{ kind: 'animo', perRound: 2 }], lines: ['Ánimo de los pilotos +2 por Gran Premio'] },
  { id: 'difusor-creativo', name: 'Difusor «interpretativo»', rarity: 'rara', text: 'El reglamento dice una cosa y el difusor entiende otra. De momento nadie protesta.', effects: [{ kind: 'ritmo', value: 0.002 }], lines: ['Ritmo del coche ▲▲'] },
  { id: 'motor-mimado', name: 'Motor mimado', rarity: 'rara', text: 'Lo arropan con una manta térmica y le hablan bajito.', effects: [{ kind: 'fiabilidad', value: 0.012 }], lines: ['Fiabilidad del coche ▲▲'] },
  { id: 'amigo-directiva', name: 'Amigo en la directiva', rarity: 'rara', text: 'Comparte palco con el presidente y te defiende en cada reunión.', effects: [{ kind: 'junta', perRound: 1 }], lines: ['Confianza de la junta +1 por Gran Premio'] },
  { id: 'genio-aero', name: 'Genio de la aerodinámica', rarity: 'legendaria', text: 'Dibuja alerones en servilletas y todos funcionan.', effects: [{ kind: 'ritmo', value: 0.003 }], lines: ['Ritmo del coche ▲▲▲'] },
  { id: 'mecenas', name: 'Mecenas', rarity: 'legendaria', text: 'Un magnate de las tostadas que quiere ver su nombre en un podio. Paga lo que haga falta.', effects: [{ kind: 'dinero', perRound: 300 }], lines: ['+0,3 M por ronda'] },
  { id: 'gafe', name: 'Gafe', rarity: 'maldicion', text: 'Alguien rompió un espejo en el garaje. Nadie confiesa.', effects: [{ kind: 'fiabilidad', value: -0.015 }], lines: ['Fiabilidad del coche ▼▼: más averías'] },
  { id: 'multa-recurrente', name: 'Multa recurrente', rarity: 'maldicion', text: 'El abogado del equipo firma recursos con la otra mano mientras come.', effects: [{ kind: 'dinero', perRound: -120 }], lines: ['−0,12 M por ronda'] },
  { id: 'directiva-impaciente', name: 'Directiva impaciente', rarity: 'maldicion', text: 'Llaman los lunes a las siete de la mañana. Todos los lunes.', effects: [{ kind: 'junta', perRound: -1 }], lines: ['Confianza de la junta −1 por Gran Premio'] },
  { id: 'vestuario-toxico', name: 'Vestuario tóxico', rarity: 'maldicion', text: 'Los pilotos se siguen en redes solo para dejarse comentarios.', effects: [{ kind: 'animo', perRound: -3 }], lines: ['Ánimo de los pilotos −3 por Gran Premio'] },
  { id: 'coche-pesado', name: 'Coche con sobrepeso', rarity: 'maldicion', text: 'Seis kilos de más que nadie encuentra. Se sospecha del cableado. Y de los bocadillos.', effects: [{ kind: 'ritmo', value: -0.0015 }], lines: ['Ritmo del coche ▼'] },
  { id: 'mojado-maldito', name: 'Alergia a la lluvia', rarity: 'maldicion', text: 'Cuando llueve, el coche se comporta como un gato en la bañera.', effects: [{ kind: 'lluvia', value: -0.15 }], lines: ['Menos ritmo con lluvia (simulación rápida)'] },
  { id: 'prensa-en-contra', name: 'Prensa en contra', rarity: 'maldicion', text: 'Cada titular empieza por «Polémica en…». Los pilotos lo leen todo.', effects: [{ kind: 'animo', perRound: -2 }], lines: ['Ánimo de los pilotos −2 por Gran Premio'] },
];

export type EventScene = 'juntas' | 'pista' | 'prensa' | 'tunel';
export interface EventCard { label: string; text: string; perks: string[]; money?: number }
export interface SeasonEvent { id: string; scene: EventScene; kicker: string; title: string; text: string; cards: EventCard[] }

export const SEASON_EVENTS: SeasonEvent[] = [
  {
    id: 'mecenas', scene: 'juntas', kicker: 'Patrocinio · llega en helicóptero', title: 'Un patrocinador millonario llama a la puerta',
    text: 'Un magnate de las tostadas quiere entrar en el equipo. Trae un cheque, un abogado y una lista de condiciones escrita en una servilleta.',
    cards: [
      { label: 'Firmar con sus condiciones', text: 'Dinero sin fin, pero quiere opinar de todo, también de tus pilotos.', perks: ['mecenas', 'vestuario-toxico'] },
      { label: 'Un contrato normal', text: 'Menos dinero, menos líos.', perks: ['patrocinador-generoso'] },
      { label: 'Que te preste a su contable', text: 'Discreto y eficaz.', perks: ['contable-creativo'] },
      { label: 'Cobrar por adelantado', text: 'Un pago ahora y cada uno por su lado.', perks: [], money: 2500 },
    ],
  },
  {
    id: 'lluvias', scene: 'pista', kicker: 'Meteorología · el año del agua', title: 'Viene una temporada de lluvias',
    text: 'Los modelos del tiempo coinciden por primera vez en la historia: va a llover en medio calendario.',
    cards: [
      { label: 'Fichar a un especialista', text: 'Lee las nubes como un libro.', perks: ['especialistas-mojado'] },
      { label: 'Comprar un radar', text: 'Más barato y casi igual de útil.', perks: ['radar-meteo'] },
      { label: 'Vender el material de lluvia', text: 'Dinero ahora; ya se secará la pista.', perks: ['mojado-maldito'], money: 3000 },
      { label: 'Reforzar el motor contra el agua', text: 'Fiable, pero el coche no sabe nadar.', perks: ['motor-mimado', 'mojado-maldito'] },
    ],
  },
  {
    id: 'escandalo', scene: 'prensa', kicker: 'Prensa · portada del lunes', title: 'Escándalo en el equipo',
    text: 'Una foto de tus mecánicos «tomando prestadas» piezas del vecino de box da la vuelta al paddock.',
    cards: [
      { label: 'Contratar a un psicólogo', text: 'Que el equipo respire hondo.', perks: ['psicologo'] },
      { label: 'Vender la exclusiva', text: 'Si van a hablar de ti, que paguen.', perks: ['prensa-en-contra'], money: 3000 },
      { label: 'Barbacoa de equipo', text: 'Lo que pasa en el box se queda en el box.', perks: ['vestuario-unido'] },
      { label: 'Llamar a tu amigo del consejo', text: 'Un favor ahora, otro después.', perks: ['amigo-directiva', 'multa-recurrente'] },
    ],
  },
  {
    id: 'ingeniero', scene: 'tunel', kicker: 'Mercado · todo el paddock lo quiere', title: 'El ingeniero estrella está libre',
    text: 'Dibuja alerones en servilletas y todos funcionan. Su agente pide una cifra que hace llorar al director financiero.',
    cards: [
      { label: 'Ficharlo a cualquier precio', text: 'El coche vuela; las cuentas, no tanto.', perks: ['genio-aero', 'multa-recurrente'] },
      { label: 'Contratar a su discípulo', text: 'Aprendió de él a interpretar el reglamento.', perks: ['difusor-creativo', 'directiva-impaciente'] },
      { label: 'Más horas de túnel', text: 'Sin estrellas, pero a las tres de la mañana.', perks: ['tunel-nocturno'] },
      { label: 'Vender su ficha a otro equipo', text: 'Tenías su teléfono. Ahora tienes su comisión.', perks: [], money: 2000 },
    ],
  },
  {
    id: 'fabrica', scene: 'tunel', kicker: 'Fábrica · obras en el túnel', title: 'La fábrica se queda pequeña',
    text: 'El túnel de viento hace un ruido raro y el simulador se reinicia si alguien abre el microondas.',
    cards: [
      { label: 'Reformar el túnel', text: 'Más horas útiles para el coche.', perks: ['tunel-nocturno'] },
      { label: 'Mimar el motor', text: 'Banco de pruebas nuevo para la unidad de potencia.', perks: ['motor-mimado'] },
      { label: 'Formar a los mecánicos', text: 'Menos piezas rotas en pista.', perks: ['mecanicos-record'] },
      { label: 'Vender el simulador', text: 'Dinero fresco; el coche engordará algo.', perks: ['coche-pesado'], money: 3000 },
    ],
  },
  {
    id: 'consejo', scene: 'juntas', kicker: 'Directiva · cambio de presidente', title: 'Nuevo presidente en el consejo',
    text: 'El nuevo presidente llega con prisas, una camisa de cuadros y un plan a cinco semanas vista.',
    cards: [
      { label: 'Ganártelo en el palco', text: 'Comparte con él el mejor jamón del paddock.', perks: ['amigo-directiva'] },
      { label: 'Pedirle más presupuesto', text: 'Lo da, pero lo vigila todo.', perks: ['mecenas', 'directiva-impaciente'] },
      { label: 'Ofrecerle tu contable', text: 'Le encantan las hojas de cálculo.', perks: ['contable-creativo'] },
      { label: 'Pasar desapercibido', text: 'Un cheque de bienvenida y a seguir.', perks: [], money: 1500 },
    ],
  },
  {
    id: 'mecanicos', scene: 'pista', kicker: 'Personal · renovación del equipo de boxes', title: 'Se renueva el equipo de mecánicos',
    text: 'La mitad de los mecánicos se jubila a la vez. Hay currículos de sobra y uno escrito en una servilleta.',
    cards: [
      { label: 'Fichar a los mejores', text: 'Caros y rápidos.', perks: ['mecanicos-record'] },
      { label: 'Mecánicos baratos', text: 'Te ahorras un dinero. Algo romperán.', perks: ['gafe'], money: 2500 },
      { label: 'Montar un equipo de amigos', text: 'Se nota en el ambiente del box.', perks: ['vestuario-unido'] },
    ],
  },
  {
    id: 'rueda-prensa', scene: 'prensa', kicker: 'Prensa · pregunta incómoda', title: 'La rueda de prensa se calienta',
    text: 'Un periodista pregunta si es verdad que tus pilotos no se hablan. La sala se queda en silencio.',
    cards: [
      { label: 'Defender a tus pilotos a muerte', text: 'Ellos te adoran; la prensa, no.', perks: ['vestuario-unido', 'prensa-en-contra'] },
      { label: 'Llevar al psicólogo a la sala', text: 'Respiración guiada en directo.', perks: ['psicologo'] },
      { label: 'Llamar a tu amigo del consejo', text: 'Que salga él a dar la cara.', perks: ['amigo-directiva'] },
      { label: 'Cobrar por la entrevista', text: 'Exclusiva pagada y cada uno a lo suyo.', perks: [], money: 1500 },
    ],
  },
  {
    id: 'motorista', scene: 'tunel', kicker: 'Unidad de potencia · oferta del proveedor', title: 'El motorista ofrece un motor experimental',
    text: 'Promete diez caballos más «casi seguro». El «casi» lo dice muy bajito.',
    cards: [
      { label: 'Montar el experimental', text: 'Corre más… cuando no se rompe.', perks: ['genio-aero', 'gafe'] },
      { label: 'Pedir el de siempre, mejorado', text: 'Sin sorpresas.', perks: ['motor-mimado'] },
      { label: 'Aceptar dinero por probarlo', text: 'Te pagan por llevar un motor más pesado.', perks: ['coche-pesado', 'mecenas'] },
    ],
  },
];
