/**
 * [MD9, 28/11/2026] Desbloqueos entre partidas del Desafío (maquetas menu-desafio y despido): al acabar una partida, lo
 * conseguido desbloquea algo para las siguientes. Ocho ventajas iniciales (se elige una o ninguna al empezar) y cuatro
 * retos (opcionales, se pueden sumar): empiezas con maldiciones y la puntuación final sube. Las cartas son las de MD5
 * (`src/data/perks.ts`), así que su efecto ya funciona. La «Ingeniera astuta» de la maqueta llega con MD13.
 */
export type UnlockKind = 'ventaja' | 'reto';

/** Lo que hay que conseguir en una partida acabada para desbloquearlo. */
export type UnlockCondition =
  | { kind: 'acabar' }
  | { kind: 'puntos'; min: number }
  | { kind: 'temporadas'; min: number }
  | { kind: 'objetivos'; years: number }
  | { kind: 'podio' }
  | { kind: 'victoria' }
  | { kind: 'campeon' }
  | { kind: 'oPuntos'; min: number; or: 'campeon' };

export interface Unlock {
  id: string;
  kind: UnlockKind;
  name: string;
  /** Ventajas o maldiciones (ids de `PERKS`) con las que empiezas. */
  perks: string[];
  /** Solo los retos: lo que sube la puntuación final (0,15 = +15 %). */
  bonus?: number;
  condition: UnlockCondition;
  /** Cómo se consigue, para enseñarlo mientras está bloqueado. */
  how: string;
  text: string;
}

export const UNLOCKS: Unlock[] = [
  { id: 'contable', kind: 'ventaja', name: 'Contable creativo', perks: ['contable-creativo'], condition: { kind: 'acabar' }, how: 'Acaba una partida', text: 'Empiezas con +0,08 M por ronda. El dinero aparece debajo de las alfombras.' },
  { id: 'patrocinador', kind: 'ventaja', name: 'Patrocinador generoso', perks: ['patrocinador-generoso'], condition: { kind: 'podio' }, how: 'Consigue un podio', text: 'Empiezas con +0,15 M por ronda de un patrocinador que no pregunta.' },
  { id: 'psicologo', kind: 'ventaja', name: 'Psicólogo del equipo', perks: ['psicologo'], condition: { kind: 'temporadas', min: 3 }, how: 'Aguanta 3 temporadas', text: 'El ánimo de tus pilotos no baja de 40 desde el primer día.' },
  { id: 'mecanicos', kind: 'ventaja', name: 'Mecánicos de récord', perks: ['mecanicos-record'], condition: { kind: 'puntos', min: 20000 }, how: 'Llega a 20.000 puntos', text: 'Empiezas con el coche más fiable. Cambios de rueda entrenados en Navidad.' },
  { id: 'amigo', kind: 'ventaja', name: 'Amigo en la directiva', perks: ['amigo-directiva'], condition: { kind: 'objetivos', years: 2 }, how: 'Cumple los objetivos de 2 años', text: 'Confianza de la junta +1 por Gran Premio. Comparte palco con el presidente.' },
  { id: 'motor', kind: 'ventaja', name: 'Motor mimado', perks: ['motor-mimado'], condition: { kind: 'victoria' }, how: 'Gana una carrera', text: 'Empiezas con un motor arropado con manta térmica: fiabilidad ▲▲.' },
  { id: 'tunel', kind: 'ventaja', name: 'Túnel de noche', perks: ['tunel-nocturno'], condition: { kind: 'puntos', min: 40000 }, how: 'Llega a 40.000 puntos', text: 'Horas de túnel a las tres de la mañana desde la primera carrera: ritmo ▲.' },
  { id: 'genio', kind: 'ventaja', name: 'Genio de la aerodinámica', perks: ['genio-aero'], condition: { kind: 'oPuntos', min: 100000, or: 'campeon' }, how: 'Llega a 100.000 puntos o sé campeón de constructores', text: 'Dibuja alerones en servilletas y todos funcionan: ritmo ▲▲▲ desde 2023.' },
  { id: 'reto-directiva', kind: 'reto', name: 'Directiva impaciente', perks: ['directiva-impaciente'], bonus: 0.15, condition: { kind: 'puntos', min: 30000 }, how: 'Llega a 30.000 puntos', text: 'Confianza de la junta −1 por Gran Premio desde el primer lunes.' },
  { id: 'reto-gafe', kind: 'reto', name: 'Gafe', perks: ['gafe'], bonus: 0.15, condition: { kind: 'temporadas', min: 5 }, how: 'Aguanta 5 temporadas', text: 'Empiezas con el espejo roto: más averías.' },
  { id: 'reto-sobrepeso', kind: 'reto', name: 'Coche con sobrepeso', perks: ['coche-pesado'], bonus: 0.2, condition: { kind: 'puntos', min: 60000 }, how: 'Llega a 60.000 puntos', text: 'Seis kilos de más que nadie encuentra: ritmo ▼.' },
  { id: 'reto-todo', kind: 'reto', name: 'Todo en contra', perks: ['vestuario-toxico', 'multa-recurrente', 'mojado-maldito'], bonus: 0.5, condition: { kind: 'campeon' }, how: 'Sé campeón de constructores', text: 'Vestuario tóxico, multa recurrente y alergia a la lluvia. A la vez.' },
];
