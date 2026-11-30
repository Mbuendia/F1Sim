/**
 * [MD19, 29/11/2026] Banco de las ruedas de prensa del Desafío: periodistas de parodia y sus preguntas. Cada pregunta
 * tiene su momento (tras una victoria, un podio, un fin de semana desastroso, la mitad de la temporada o cualquier otro
 * Gran Premio) y tres respuestas: diplomática, picante y de guasa. La picante defiende a un piloto ({PILOTO} o
 * {COMPANERO}) o pica al equipo rival ({RIVAL}): lo dice `spicy`. Huecos: {EQUIPO} tu equipo, {PILOTO} tu mejor piloto
 * del domingo, {COMPANERO} el otro, {RIVAL} el equipo rival, {CIRCUITO} y {PUESTO}. Solo nombres de parodia.
 */
export type PressMoment = 'victoria' | 'podio' | 'desastre' | 'mitad' | 'rutina';
export type PressTone = 'diplomatica' | 'picante' | 'guasa';
export const PRESS_TONES: PressTone[] = ['diplomatica', 'picante', 'guasa'];
export const TONE_LABEL: Record<PressTone, string> = { diplomatica: 'Diplomática', picante: 'Picante', guasa: 'De guasa' };

export interface PressReporter { name: string; outlet: string }
export interface PressQuestion {
  id: string;
  when: PressMoment | 'siempre';
  /** Índice en REPORTERS. */
  reporter: number;
  text: string;
  /** A quién defiende la respuesta picante, o si pica al rival. */
  spicy: 'PILOTO' | 'COMPANERO' | 'RIVAL';
  answers: Record<PressTone, string>;
}

export const REPORTERS: PressReporter[] = [
  { name: 'Lucía Pistón', outlet: 'El Pit Diario' },
  { name: 'Paco Rebote', outlet: 'Radio Rebufo' },
  { name: 'Marta Gravilla', outlet: 'Motor y Bocadillo' },
  { name: 'Hans Kurvenmeister', outlet: 'Boxenfunk' },
  { name: 'Giulia Sorpasso', outlet: 'La Gazzetta del Box' },
  { name: 'Tom Understeer', outlet: 'Pit Wall Post' },
];

const q = (id: string, when: PressQuestion['when'], reporter: number, spicy: PressQuestion['spicy'], text: string, diplomatica: string, picante: string, guasa: string): PressQuestion =>
  ({ id, when, reporter, spicy, text, answers: { diplomatica, picante, guasa } });

export const PRESS_QUESTIONS: PressQuestion[] = [
  // Victoria
  q('v-mejor', 'victoria', 0, 'PILOTO', '{PILOTO} gana en {CIRCUITO}. ¿Es ya el mejor piloto de la parrilla?',
    'Ha hecho una carrera perfecta. El mérito es de todo el equipo.',
    'Sí. Y el que diga lo contrario que se lo explique a la bandera a cuadros.',
    'Es el mejor de nuestro garaje, que ya es mucho: compite con la cafetera.'),
  q('v-legal', 'victoria', 3, 'RIVAL', 'En {RIVAL} dicen que vuestro coche no es legal. ¿Qué les responde?',
    'La federación ha revisado el coche y todo está en orden.',
    'Que lloren menos y trabajen más. Nos vemos en la próxima carrera.',
    'Que les mandamos los planos. Los de la cafetería, que son los que tenemos a mano.'),
  q('v-fiesta', 'victoria', 4, 'PILOTO', '¿Cómo se celebra una victoria en {EQUIPO}?',
    'Con calma y pensando ya en la próxima carrera.',
    'Recordando que {PILOTO} llevaba meses diciendo que esto iba a pasar y nadie le escuchaba.',
    'Con tortilla de patatas. Con cebolla, que hoy todo vale.'),
  q('v-segundo', 'victoria', 1, 'COMPANERO', '{COMPANERO} acabó lejos de {PILOTO}. ¿Hay un primer y un segundo piloto?',
    'Los dos tienen las mismas oportunidades. Hoy le ha tocado a uno.',
    '{COMPANERO} es igual de rápido y lo va a demostrar. Que nadie lo dude.',
    'Hay primer y segundo piloto. Cambian cada domingo, como el menú.'),
  q('v-objetivos', 'victoria', 5, 'RIVAL', '¿Esta victoria cambia los objetivos de la temporada?',
    'Los objetivos los marca la directiva. Seguimos carrera a carrera.',
    'Sí. Desde hoy, {RIVAL} es quien tiene que mirar por el retrovisor.',
    'El objetivo era no perder las llaves del camión. Lo de ganar ha sido un extra.'),
  // Podio
  q('p-ganar', 'podio', 2, 'PILOTO', 'P{PUESTO} para {PILOTO} en {CIRCUITO}. ¿Se puede pensar en ganar?',
    'Hoy toca disfrutar del podio. Ya veremos.',
    '{PILOTO} está para ganar. Solo necesita que el coche esté a su altura.',
    'Pensar es gratis. Ganar cuesta un poco más, pero ya hemos pedido presupuesto.'),
  q('p-ritmo', 'podio', 3, 'RIVAL', '{RIVAL} os ha tenido detrás toda la carrera. ¿Os falta ritmo?',
    'Hemos sacado el máximo del coche. Ellos han hecho un buen trabajo.',
    'Detrás hoy. El domingo que viene, ya veremos quién mira a quién.',
    'No era falta de ritmo: queríamos ver bien su alerón. Muy bonito, por cierto.'),
  q('p-radio', 'podio', 4, 'PILOTO', '¿Qué le ha dicho a {PILOTO} por la radio en la última vuelta?',
    'Que mantuviera la calma y trajera el coche a casa.',
    'Que es el mejor y que no haga caso a quien diga lo contrario.',
    'Que no tocara nada. Lleva tres carreras tocando botones que no son.'),
  q('p-companero', 'podio', 0, 'COMPANERO', 'Media alegría en {EQUIPO}: ¿qué ha fallado con {COMPANERO}?',
    'Analizaremos los datos con calma. Es un trabajo de equipo.',
    'Nada. {COMPANERO} ha hecho su trabajo y el coche no le ha acompañado.',
    'Ha fallado el bocadillo de antes de la carrera. Lo estamos investigando.'),
  q('p-champan', 'podio', 1, 'RIVAL', 'El champán del podio, ¿lo guarda o se lo bebe?',
    'Lo guardamos. Queda mucha temporada por delante.',
    'Lo guardamos para el día que pasemos a {RIVAL} en el campeonato. Será pronto.',
    'Se lo ha bebido la moqueta. Es la que más trabaja en el motorhome.'),
  // Fin de semana desastroso
  q('d-puesto', 'desastre', 3, 'PILOTO', 'Cero puntos en {CIRCUITO}. ¿Peligra su puesto?',
    'Mi puesto lo decide la directiva. Yo me centro en trabajar.',
    'Mi puesto no. Y el de {PILOTO} tampoco: hoy el problema ha sido el coche.',
    'Mi puesto está muy bien, gracias. Tiene vistas al muro y cojín nuevo.'),
  q('d-culpa', 'desastre', 5, 'PILOTO', '¿Tiene {PILOTO} la culpa de este fin de semana?',
    'Aquí se gana y se pierde en equipo. Nadie señala a nadie.',
    'Ni una. {PILOTO} ha sacado más de lo que tenía el coche. Que quede claro.',
    'La culpa es del horóscopo. Mercurio estaba retrógrado en la curva tres.'),
  q('d-risas', 'desastre', 0, 'RIVAL', 'En {RIVAL} se ríen de vuestro ritmo. ¿Algo que decir?',
    'Cada uno se centra en lo suyo. Nosotros vamos a mejorar.',
    'Que se rían ahora. Al final de la temporada, hablamos.',
    'Normal que se rían: nuestro coche es muy gracioso. El suyo solo es aburrido.'),
  q('d-aficion', 'desastre', 2, 'COMPANERO', 'Fin de semana para olvidar. ¿Qué le dice a la afición?',
    'Que gracias por estar ahí. Vamos a darle la vuelta a esto.',
    'Que confíen en {COMPANERO} y en {PILOTO}. Este equipo va a responder.',
    'Que cambien de canal la próxima vez. Ojos que no ven, puntos que no se pierden.'),
  q('d-muro', 'desastre', 4, 'PILOTO', '¿Hay que cambiar algo en el coche o en el muro?',
    'Lo revisaremos todo con calma. No vamos a decidir en caliente.',
    'El muro sigue. Y {PILOTO} también. El que tiene que cambiar es el coche.',
    'Vamos a cambiar la moqueta del muro. Daba mala suerte, eso es evidente.'),
  q('d-mecanicos', 'desastre', 1, 'RIVAL', 'Dicen que {RIVAL} quiere a vuestros mecánicos. ¿Se van a ir?',
    'Nuestra gente está contenta aquí. No me preocupa.',
    'Que lo intenten. Aquí no se va nadie, y menos a un equipo así.',
    'Pueden llevarse al que no limpia la cafetera. Se lo regalamos con lazo.'),
  // Mitad de temporada
  q('m-nota', 'mitad', 5, 'COMPANERO', 'Mitad de temporada. ¿Qué nota le pone a {EQUIPO}?',
    'Un aprobado con margen de mejora. Vamos a por la segunda mitad.',
    'Un notable. Y el que más ha subido es {COMPANERO}, aunque nadie hable de él.',
    'Un siete y medio. El medio es por el café, que ha mejorado mucho.'),
  q('m-clasificacion', 'mitad', 0, 'RIVAL', '¿Le preocupa lo que hace {RIVAL} en la clasificación?',
    'Nos preocupa lo nuestro. Lo de los demás no lo controlamos.',
    'Nada. En la segunda mitad les vamos a pasar por encima.',
    'Me preocupa más el precio del bocadillo del paddock, para ser sincero.'),
  q('m-renovar', 'mitad', 3, 'PILOTO', '¿Renovará a {PILOTO}?',
    'Ya hablaremos en su momento. Ahora toca competir.',
    '{PILOTO} es nuestro presente y nuestro futuro. Punto.',
    'Si nos deja el mando de la tele del motorhome, firmamos mañana.'),
  q('m-mejora', 'mitad', 2, 'RIVAL', '¿Qué mejora traeréis para la segunda mitad?',
    'Seguimos con el plan de desarrollo previsto. Sin sorpresas.',
    'Una que hará que {RIVAL} vuelva a pedir a la federación que revise el coche.',
    'Pegatinas nuevas. Dicen que dan dos décimas por vuelta.'),
  // Cualquier Gran Premio
  q('s-domingo', 'siempre', 1, 'PILOTO', '¿Cómo ve la próxima carrera?',
    'Con ganas. Vamos a intentar sumar lo máximo.',
    'Con {PILOTO} así de fino, vamos a dar guerra.',
    'La veré desde el muro, con unos prismáticos y mucha fe.'),
  q('s-neumaticos', 'siempre', 4, 'RIVAL', '¿Qué opina de los neumáticos de este año?',
    'Son iguales para todos. Hay que saber entenderlos.',
    'A nosotros nos van bien. A {RIVAL}, por lo que se ve, no tanto.',
    'Son redondos y negros. Hasta ahí llego; el resto lo saben los ingenieros.'),
  q('s-rumor', 'siempre', 5, 'PILOTO', 'Se rumorea que {PILOTO} habla con otros equipos. ¿Es verdad?',
    '{PILOTO} tiene contrato con nosotros y está centrado.',
    'Mentira. {PILOTO} está donde quiere estar y le sobran motivos.',
    'Habla con todo el mundo. Ayer habló con el del catering veinte minutos.'),
  q('s-reglamento', 'siempre', 0, 'RIVAL', 'La federación prepara cambios en el reglamento. ¿Le preocupa?',
    'Respetaremos lo que se decida. Nos adaptaremos.',
    'Me preocupa que siempre lleguen justo cuando {RIVAL} va mal.',
    'Mientras no prohíban la siesta, nos adaptamos a todo.'),
  q('s-pareja', 'siempre', 3, 'COMPANERO', '¿Qué tal se llevan {PILOTO} y {COMPANERO}?',
    'Se respetan y trabajan juntos por el equipo.',
    'Muy bien. Y {COMPANERO} está demostrando que no es el segundo de nadie.',
    'Comparten postre. En este deporte eso es casi un matrimonio.'),
  q('s-merece', 'siempre', 2, 'RIVAL', '¿Está {EQUIPO} donde merece en la clasificación?',
    'Estamos donde nos ha puesto nuestro trabajo. Queremos más.',
    'No. Merecemos estar por delante de {RIVAL} y lo vamos a demostrar.',
    'Merecemos estar en la playa, pero el calendario no nos deja.'),
  q('s-falta', 'siempre', 1, 'PILOTO', '¿Qué le falta al coche?',
    'Un poco de todo. Seguimos trabajando en la fábrica.',
    'Al coche le faltan décimas. A {PILOTO} no le falta nada.',
    'Un portavasos. Lo hemos pedido tres veces y nada.'),
  q('s-estrella', 'siempre', 4, 'PILOTO', '¿Le gustaría tener en su equipo a la estrella de {RIVAL}?',
    'Estamos contentos con nuestros pilotos.',
    'No la cambio por {PILOTO} ni regalada.',
    'Si viene con su coche, la recibimos con los brazos abiertos.'),
  q('s-queja', 'siempre', 5, 'COMPANERO', '{COMPANERO} se ha quejado del coche por la radio. ¿Le molesta?',
    'Los pilotos tienen que contar lo que sienten. Para eso está la radio.',
    'Tiene toda la razón. {COMPANERO} se merece un coche mejor y se lo vamos a dar.',
    'Le hemos bajado el volumen. Ahora parece que canta.'),
  q('s-presupuesto', 'siempre', 0, 'RIVAL', '¿Qué piensa del presupuesto de {RIVAL}?',
    'Cada equipo gestiona lo suyo. Nosotros nos centramos en el nuestro.',
    'Que con todo ese dinero deberían ir más rápido. Lo digo con cariño.',
    'Que con lo que gastan en catering nosotros hacemos un coche nuevo.'),
  q('s-directiva', 'siempre', 3, 'RIVAL', '¿Cómo se lleva con la directiva de {EQUIPO}?',
    'Muy bien. Tenemos los mismos objetivos.',
    'Bien, aunque {RIVAL} con el doble de dinero promete la mitad.',
    'Les mando memes todos los lunes. Aún no contestan.'),
  q('s-lluvia', 'siempre', 2, 'PILOTO', 'Dan lluvia para la próxima carrera. ¿Estáis preparados?',
    'Tenemos planes para todo. Ya veremos qué cae.',
    'Que llueva. Con agua, {PILOTO} es el más rápido de la parrilla.',
    'Hemos traído paraguas para todos. El coche no cabe, pero se intenta.'),
  q('s-reyes', 'siempre', 1, 'COMPANERO', '¿Qué le pide a los Reyes Magos para {EQUIPO}?',
    'Salud para todo el equipo y fiabilidad para el coche.',
    'Un coche a la altura de {COMPANERO} y de {PILOTO}. Se lo han ganado.',
    'Un alerón nuevo y un mecánico que no pierda las tuercas.'),
  q('s-temor', 'siempre', 4, 'RIVAL', '{RIVAL} ha traído una mejora enorme. ¿Les teméis?',
    'Respetamos a todos los rivales. Nos centramos en lo nuestro.',
    'Que traigan lo que quieran. En pista se ve quién tiene razón.',
    'Enorme sí es. Hemos visto el camión y casi no entra por la puerta.'),
];

export function questionById(id: string): PressQuestion | undefined {
  return PRESS_QUESTIONS.find(question => question.id === id);
}
