# MD4 — Decisiones entre carreras

*Sprint 17 · 27/11/2026*

## Qué hay

- **Banco de 13 dilemas** (`src/data/dilemmas.ts`), con humor de la casa y nombres de parodia: tus pilotos se pelean,
  una colonia de ajo quiere tu alerón, un ingeniero rival quiere cambiar de aires, la mejora arriesgada, la directiva
  pide recortes, el reserva pide una oportunidad, un piloto se siente el segundo, la fiesta en el yate, horas extra de
  los mecánicos, cómo celebrar un podio, la visita de la directiva, el streamer en el garaje y el radar del
  meteorólogo. Cada uno tiene 2 o 3 salidas con su texto y sus efectos, y su condición (mala carrera de los dos, podio,
  puntos, proyecto en marcha, poco dinero, reserva fichado, junta baja, ánimo bajo o siempre).
- **Cuándo salen** (`src/simulation/Dilemmas.ts`): tras cada Gran Premio del Desafío que no cierra la temporada, con la
  semilla de esa ronda (`dilema-AAAA-ronda`) y entre los que cumplen su condición y no han salido esa temporada; la
  probabilidad sube con las rondas sin dilema (5 % + 20 % por ronda), así que salen de media uno cada dos o tres rondas:
  entre 6 y 9 por temporada en 200 semillas. Los que dependen de lo que ha pasado pesan más.
- **Efectos**: dinero (apunte «Decisión: …» en el libro, concepto nuevo «Decisiones»), confianza de la junta (movimiento
  con su motivo), desarrollo (adelanta o retrasa el primer proyecto en marcha) y **ánimo de cada piloto**, nuevo: de 0 a
  100, empieza en 70. Algunos efectos son riesgos que salen o no con la semilla de la decisión.
- **Ánimo**: se nota en la simulación rápida (±0,12 de ritmo por cada 30 de ánimo; con 100 frente a 5, unas cuatro
  posiciones de media). Por debajo de 20 el piloto **pide salir**: queda marcado para la silly season (MD6). En el motor
  de carrera todavía no cuenta.
- **Pantalla** (`src/components/ChallengeDecisionScreen.tsx`, maqueta `decision`): el garaje de Blender
  (`public/desafio/garaje.webp`, se baja la primera vez), el dilema, lo que dicen tus pilotos con su ánimo si salen en
  él, y las salidas con a quién contentan (▲) y a quién no (▼), el dinero y los riesgos. Al elegir se ve qué ha pasado y
  se vuelve a la sede. Sale tras el informe de la ronda y hay que decidir antes de la ronda siguiente.
- **Se guarda en la partida**: el ánimo, las decisiones tomadas (para la crónica de MD8) y el dilema pendiente
  (`career.challenge.morale`, `decisions`, `pending`).

Fuera de MD4: afición y red social, la escena 3D en tiempo real (MD20) y el ánimo en el motor de carrera.

## Probado en el juego

Desafío nuevo con rondas simuladas: tras la ronda 1, «Una colonia de ajo quiere tu alerón»; aceptar suma 1,5 M al libro
(«Decisión: Una colonia de ajo quiere tu alerón») y baja el ánimo de los dos pilotos a 65. En móvil, tras la ronda 2,
«Fiesta en el yate de Tostadas Panpín». La pelea entre pilotos se probó metiendo el dilema a mano (con nombres de
prueba) para ver las dos versiones y el aviso «Pide salir».

## Capturas

`docs/md4/`: decisión en escritorio y en móvil, el resultado de una decisión y la pelea entre pilotos.
