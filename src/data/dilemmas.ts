/**
 * [MD4, 27/11/2026] Banco de dilemas entre carreras del Desafío. Cada uno tiene su condición (lo que tiene que haber
 * pasado para que salga), su texto con el humor de la casa y dos o tres salidas con sus efectos. En los textos,
 * {A} y {B} son tus dos pilotos, {RIVAL} el equipo de un puesto por encima en la parrilla y {RESERVA} tu piloto reserva.
 * El dinero va en miles (1.500 = 1,5 M). Solo nombres de parodia.
 */
export type DilemmaEffect =
  | { kind: 'dinero'; amount: number }
  | { kind: 'junta'; delta: number }
  | { kind: 'animo'; who: 'A' | 'B' | 'ambos'; delta: number }
  /** Carreras que se adelanta (negativo) o se retrasa (positivo) el primer proyecto de desarrollo en marcha. */
  | { kind: 'desarrollo'; races: number }
  /** Con esa probabilidad (de la semilla) pasa además lo de `then`. */
  | { kind: 'riesgo'; chance: number; label: string; then: DilemmaEffect[] };

export interface DilemmaOption { id: string; label: string; text: string; effects: DilemmaEffect[] }

export type DilemmaCondition = 'siempre' | 'malaCarrera' | 'podio' | 'puntos' | 'proyecto' | 'pocoDinero' | 'reserva' | 'juntaBaja' | 'animoBajo';

export interface Dilemma {
  id: string;
  /** Dónde pasa (para la cabecera). */
  place: string;
  kicker: string;
  title: string;
  text: string;
  when: DilemmaCondition;
  /** Lo que dicen tus pilotos, si salen en el dilema. */
  voices?: { A: string; B: string };
  options: DilemmaOption[];
}

export const DILEMMAS: Dilemma[] = [
  {
    id: 'pelea', place: 'Garaje', kicker: 'Última vuelta · los dos lejos de los puntos', title: 'Tus pilotos no se hablan', when: 'malaCarrera',
    text: 'Una carrera para olvidar y un toque entre compañeros que nadie quiere explicar. La prensa ya tiene titular para el lunes. Los dos esperan en el garaje a que digas algo.',
    voices: { A: 'Yo iba por dentro. Si no sabe frenar, que se compre una bici.', B: 'Me ha echado él. Y lo sabe todo el paddock.' },
    options: [
      { id: 'culpa', label: 'Culpa a {A}', text: 'Lo dices delante de todo el equipo. {A} no lo olvida.', effects: [{ kind: 'animo', who: 'B', delta: 15 }, { kind: 'animo', who: 'A', delta: -25 }] },
      { id: 'ordenes', label: 'Órdenes de equipo', text: 'Quien vaya delante en la vuelta 1 manda. Sin excepciones.', effects: [{ kind: 'junta', delta: 3 }, { kind: 'animo', who: 'ambos', delta: -5 }] },
      { id: 'libertad', label: 'Que se peleen', text: '«Esto es carreras.» Libertad total. La prensa estará encantada.', effects: [{ kind: 'animo', who: 'ambos', delta: 8 }, { kind: 'riesgo', chance: 0.4, label: 'Riesgo de otro toque', then: [{ kind: 'junta', delta: -4 }] }] },
    ],
  },
  {
    id: 'colonia', place: 'Despacho', kicker: 'Patrocinio · oferta caducada a medianoche', title: 'Una colonia de ajo quiere tu alerón', when: 'siempre',
    text: '«Aroma Gladiador», la colonia con notas de ajo confitado, ofrece un buen pellizco por poner su logo en el alerón trasero. El departamento de marketing ha olido la muestra y pide la baja.',
    options: [
      { id: 'aceptar', label: 'Aceptar el dinero', text: 'El alerón huele raro, pero las cuentas no.', effects: [{ kind: 'dinero', amount: 1500 }, { kind: 'animo', who: 'ambos', delta: -5 }] },
      { id: 'negociar', label: 'Pedir el doble', text: 'O cuela o se van con otro equipo.', effects: [{ kind: 'riesgo', chance: 0.5, label: 'Pueden irse', then: [{ kind: 'junta', delta: -2 }] }, { kind: 'dinero', amount: 1200 }] },
      { id: 'rechazar', label: 'Rechazarlo con elegancia', text: 'La imagen del equipo no tiene precio. Bueno, sí, pero no ese.', effects: [{ kind: 'animo', who: 'ambos', delta: 3 }] },
    ],
  },
  {
    id: 'ingeniero', place: 'Cafetería del paddock', kicker: 'Mercado · discreción absoluta', title: 'Un ingeniero de {RIVAL} quiere cambiar de aires', when: 'siempre',
    text: 'Te lo cruzas en la cola del café con gafas de sol en interior. Dice que conoce el fondo plano de {RIVAL} «como la palma de su mano» y que su contrato tiene una cláusula de salida baratita.',
    options: [
      { id: 'fichar', label: 'Ficharlo', text: 'Paga la cláusula y que empiece el lunes.', effects: [{ kind: 'dinero', amount: -1200 }, { kind: 'desarrollo', races: -2 }] },
      { id: 'escuchar', label: 'Invitarle al café y escuchar', text: 'Gratis, pero solo te cuenta lo que ya sale en la tele.', effects: [{ kind: 'desarrollo', races: -1 }, { kind: 'riesgo', chance: 0.3, label: 'Puede enterarse la federación', then: [{ kind: 'junta', delta: -3 }] }] },
      { id: 'no', label: 'No, gracias', text: 'Las cosas de {RIVAL}, en {RIVAL}.', effects: [{ kind: 'junta', delta: 1 }] },
    ],
  },
  {
    id: 'mejora', place: 'Fábrica', kicker: 'Desarrollo · la pieza no ha pasado el túnel', title: 'La mejora puede llegar antes… o romperse', when: 'proyecto',
    text: 'El jefe de aerodinámica jura que la pieza nueva funciona «casi seguro» y que puede adelantarla dos carreras si se salta la última prueba en el túnel.',
    options: [
      { id: 'adelantar', label: 'Adelantarla', text: 'Dos carreras antes. Si falla, vuelta al túnel.', effects: [{ kind: 'desarrollo', races: -2 }, { kind: 'riesgo', chance: 0.35, label: 'Riesgo de que falle', then: [{ kind: 'desarrollo', races: 4 }, { kind: 'junta', delta: -2 }] }] },
      { id: 'normal', label: 'Seguir el plan', text: 'Las cosas de palacio van despacio, y las del túnel también.', effects: [{ kind: 'junta', delta: 1 }] },
    ],
  },
  {
    id: 'recortes', place: 'Sala de juntas', kicker: 'Finanzas · la cuenta está en rojo', title: 'La directiva quiere recortes ya', when: 'pocoDinero',
    text: 'El director financiero llega con una presentación de 84 diapositivas. La última solo dice «AHORRAD» en letras de 300 puntos.',
    options: [
      { id: 'viajes', label: 'Viajar en turista', text: 'Pilotos incluidos. El de 1,93 m no está contento.', effects: [{ kind: 'dinero', amount: 800 }, { kind: 'animo', who: 'ambos', delta: -10 }] },
      { id: 'simulador', label: 'Alquilar el simulador', text: 'Por las noches lo usa un equipo de karts. Menos horas para los tuyos.', effects: [{ kind: 'dinero', amount: 1500 }, { kind: 'desarrollo', races: 1 }] },
      { id: 'negarse', label: 'Negarte', text: '«Esto es un equipo de carreras, no una gestoría.»', effects: [{ kind: 'junta', delta: -5 }, { kind: 'animo', who: 'ambos', delta: 5 }] },
    ],
  },
  {
    id: 'reserva', place: 'Motorhome', kicker: 'Cantera · llama a tu puerta', title: '{RESERVA} pide una oportunidad', when: 'reserva',
    text: '{RESERVA} lleva media temporada en el simulador y dice que está «más preparado que nunca». Quiere los primeros libres del próximo fin de semana. Tus titulares lo han oído.',
    options: [
      { id: 'darla', label: 'Darle los libres', text: '{A} se queda una sesión en el banquillo y no le hace gracia.', effects: [{ kind: 'animo', who: 'A', delta: -10 }, { kind: 'junta', delta: 2 }] },
      { id: 'prometer', label: 'Prometérselo para más adelante', text: 'Más adelante es un concepto muy amplio.', effects: [{ kind: 'animo', who: 'ambos', delta: 2 }] },
      { id: 'no', label: 'Que siga en el simulador', text: 'Los titulares respiran tranquilos.', effects: [{ kind: 'animo', who: 'ambos', delta: 5 }, { kind: 'junta', delta: -1 }] },
    ],
  },
  {
    id: 'protagonismo', place: 'Garaje', kicker: 'Pilotos · alguien está de morros', title: 'Uno de tus pilotos se siente el segundo', when: 'animoBajo',
    text: 'Ha dejado de saludar a los mecánicos y publica fotos de atardeceres con frases sobre la lealtad. Todo el equipo sabe lo que significa.',
    voices: { A: 'Yo solo digo que la estrategia buena siempre es para el otro.', B: 'A mí no me mires, yo solo conduzco.' },
    options: [
      { id: 'preferente', label: 'Estrategia preferente para {A}', text: '{B} se entera en el briefing.', effects: [{ kind: 'animo', who: 'A', delta: 18 }, { kind: 'animo', who: 'B', delta: -12 }] },
      { id: 'charla', label: 'Una charla a solas', text: 'Café, palmadita y «tú eres importante para el proyecto».', effects: [{ kind: 'animo', who: 'A', delta: 8 }] },
      { id: 'ignorar', label: 'Ignorarlo', text: 'Ya se le pasará. O no.', effects: [{ kind: 'animo', who: 'A', delta: -10 }, { kind: 'junta', delta: 1 }] },
    ],
  },
  {
    id: 'fiesta', place: 'Yate de un patrocinador', kicker: 'Patrocinio · dress code «náutico elegante»', title: 'Fiesta en el yate de Tostadas Panpín', when: 'puntos',
    text: 'El patrocinador está contento con los puntos y monta una fiesta en su yate. Quiere a los pilotos, al director y «a ese mecánico tan majo de las ruedas».',
    options: [
      { id: 'ir', label: 'Ir todos', text: 'Buenas fotos, buen ambiente y algún que otro riesgo.', effects: [{ kind: 'dinero', amount: 600 }, { kind: 'animo', who: 'ambos', delta: 8 }, { kind: 'riesgo', chance: 0.25, label: 'Riesgo de foto comprometida', then: [{ kind: 'junta', delta: -4 }] }] },
      { id: 'pilotos', label: 'Que vayan solo los pilotos', text: 'Tú te quedas repasando telemetría.', effects: [{ kind: 'animo', who: 'ambos', delta: 5 }, { kind: 'dinero', amount: 300 }] },
      { id: 'no', label: 'No ir', text: 'El patrocinador lo apunta en su libreta.', effects: [{ kind: 'junta', delta: 1 }, { kind: 'dinero', amount: -200 }] },
    ],
  },
  {
    id: 'mecanicos', place: 'Fábrica', kicker: 'Personal · tercera noche seguida', title: 'Los mecánicos piden horas extra pagadas', when: 'siempre',
    text: 'La pizza fría ya no basta. El jefe de mecánicos te enseña una hoja de cálculo con las horas y un dibujo bastante logrado de ti con orejas de burro.',
    options: [
      { id: 'pagar', label: 'Pagar las horas', text: 'El taller vuela.', effects: [{ kind: 'dinero', amount: -700 }, { kind: 'desarrollo', races: -1 }] },
      { id: 'pizza', label: 'Más pizza', text: 'Esta vez con postre.', effects: [{ kind: 'dinero', amount: -50 }, { kind: 'riesgo', chance: 0.4, label: 'Riesgo de huelga de brazos caídos', then: [{ kind: 'desarrollo', races: 2 }] }] },
    ],
  },
  {
    id: 'podio', place: 'Paddock', kicker: 'Celebración · champán en la moqueta', title: 'Podio: ¿cómo se celebra?', when: 'podio',
    text: 'Hay champán hasta en el ordenador de telemetría. Los pilotos miran hacia tu despacho esperando un gesto.',
    options: [
      { id: 'prima', label: 'Prima para los pilotos', text: 'Generoso, y se nota.', effects: [{ kind: 'dinero', amount: -500 }, { kind: 'animo', who: 'ambos', delta: 12 }] },
      { id: 'cena', label: 'Cena para todo el equipo', text: 'Mecánicos incluidos. El restaurante cierra para vosotros.', effects: [{ kind: 'dinero', amount: -300 }, { kind: 'animo', who: 'ambos', delta: 6 }, { kind: 'junta', delta: 2 }] },
      { id: 'trabajo', label: '«El lunes, a trabajar»', text: 'Frío como el túnel de viento.', effects: [{ kind: 'junta', delta: 2 }, { kind: 'animo', who: 'ambos', delta: -4 }] },
    ],
  },
  {
    id: 'visita', place: 'Sala de juntas', kicker: 'Directiva · visita sorpresa', title: 'La directiva viene a ver «cómo va todo»', when: 'juntaBaja',
    text: 'Tres señores con traje y una señora con carpeta se sientan en el garaje. Nadie sabe quién les ha dado acreditaciones de pit lane.',
    options: [
      { id: 'diapositivas', label: 'Presentación con gráficos', text: 'Todos los gráficos suben si se miran de lado.', effects: [{ kind: 'junta', delta: 5 }, { kind: 'dinero', amount: -300 }] },
      { id: 'sinceridad', label: 'Sinceridad total', text: '«El coche es lento y lo sabemos.»', effects: [{ kind: 'junta', delta: 2 }, { kind: 'animo', who: 'ambos', delta: 4 }] },
      { id: 'promesas', label: 'Prometer un podio', text: 'Pronto. Muy pronto. En algún momento.', effects: [{ kind: 'junta', delta: 8 }, { kind: 'riesgo', chance: 0.5, label: 'Riesgo de que se lo crean', then: [{ kind: 'junta', delta: -10 }] }] },
    ],
  },
  {
    id: 'streamer', place: 'Garaje', kicker: 'Redes · dos millones de seguidores', title: 'Un streamer quiere grabar en tu garaje', when: 'siempre',
    text: '«ElPiloto_Del_Sofá» quiere hacer un directo de doce horas desde tu box. Promete no tocar nada. Ya ha tocado tres cosas.',
    options: [
      { id: 'si', label: 'Dejarle grabar', text: 'Buena publicidad, si no enfoca donde no debe.', effects: [{ kind: 'dinero', amount: 400 }, { kind: 'riesgo', chance: 0.3, label: 'Riesgo de que se vea el fondo plano', then: [{ kind: 'desarrollo', races: 1 }] }] },
      { id: 'no', label: 'Mandarle a la grada', text: 'Hace un directo criticando al equipo. Lo ven doce personas.', effects: [{ kind: 'animo', who: 'ambos', delta: 1 }] },
    ],
  },
  {
    id: 'meteo', place: 'Muro', kicker: 'Fábrica · presupuesto de la estación meteorológica', title: 'El meteorólogo pide un radar nuevo', when: 'siempre',
    text: 'Asegura que con un radar de última generación acertará la lluvia «al minuto». Con el actual acierta «al día, más o menos».',
    options: [
      { id: 'comprar', label: 'Comprar el radar', text: 'Caro, pero los pilotos lo agradecen.', effects: [{ kind: 'dinero', amount: -600 }, { kind: 'animo', who: 'ambos', delta: 4 }, { kind: 'junta', delta: 1 }] },
      { id: 'ventana', label: '«Mira por la ventana»', text: 'Gratis y con un 50 % de acierto.', effects: [{ kind: 'animo', who: 'ambos', delta: -3 }] },
    ],
  },
];
