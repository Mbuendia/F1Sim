/**
 * [MD13, 28/11/2026] Catálogo de agujeros del reglamento del Desafío: ideas de parodia que el reglamento de cada año no
 * prohíbe del todo. Cada una da ritmo a tu coche mientras la explotas (`pace`, como las ventajas de MD5) y tiene su
 * riesgo de protesta por Gran Premio (`risk`), que sube con cada ronda que la usas. Solo nombres de parodia.
 */
export interface Loophole {
  id: string;
  name: string;
  /** Lo que encuentran tus ingenieros. */
  text: string;
  /** Ritmo de tu coche mientras lo explotas (como las ventajas de ritmo de MD5). */
  pace: number;
  /** Probabilidad de protesta en el primer Gran Premio que lo usas. */
  risk: number;
}

export const LOOPHOLES: Loophole[] = [
  { id: 'fondo-flexible', name: 'El fondo plano que se dobla', text: 'El fondo pasa la prueba de carga parado y se dobla a 300 km/h. El reglamento solo habla de parado.', pace: 0.004, risk: 0.16 },
  { id: 'bateria-creativa', name: 'La batería que cuenta mal los julios', text: 'El sensor de energía redondea hacia abajo. Siempre hacia abajo.', pace: 0.003, risk: 0.12 },
  { id: 'aleron-respira', name: 'El alerón que respira', text: 'Una ranura que se cierra sola en las rectas. Nadie dijo que las ranuras no pudieran cerrarse.', pace: 0.0035, risk: 0.14 },
  { id: 'suspension-magica', name: 'La suspensión que se acuerda', text: 'La suspensión baja el coche en las curvas rápidas sin que nadie la toque. Dicen que es memoria mecánica.', pace: 0.003, risk: 0.11 },
  { id: 'llantas-ventilador', name: 'Las llantas ventilador', text: 'Los tapacubos mueven aire hacia donde conviene. Técnicamente, son decoración.', pace: 0.0025, risk: 0.09 },
  { id: 'combustible-frio', name: 'El combustible del congelador', text: 'Más denso, más frío, más dentro del depósito. El termómetro de la federación está en el aparcamiento.', pace: 0.002, risk: 0.07 },
  { id: 'espejo-aero', name: 'Los retrovisores con alas', text: 'Los soportes de los espejos son, en realidad, pequeños alerones. Siguen reflejando, más o menos.', pace: 0.002, risk: 0.06 },
  { id: 'peso-movil', name: 'El lastre que viaja', text: 'El lastre cambia de sitio según la curva. Pesa lo mismo; solo está en otro sitio.', pace: 0.003, risk: 0.13 },
  { id: 'freno-calefactor', name: 'Los frenos que calientan las ruedas', text: 'El calor de los frenos va derecho a los neumáticos. El reglamento prohíbe calentadores, no frenos con buena intención.', pace: 0.0025, risk: 0.08 },
  { id: 'escape-soplado', name: 'El escape que sopla de lado', text: 'Los gases salen justo donde el difusor los quiere. Pura casualidad de fontanería.', pace: 0.0035, risk: 0.15 },
];

export function loopholeById(id: string): Loophole | undefined {
  return LOOPHOLES.find(loophole => loophole.id === id);
}
