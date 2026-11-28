# MD14 — El coche de cada año

*Sprint 17 · 28/11/2026*

## Decisión

El 28/11/2026 el usuario aprueba el alcance y el contrato («Sí, adelante»). MD14 se apoya en lo que ya había:

- el coche anual de TL2: herencia, desarrollo heredado, azar y pelotazo;
- el cambio grande votado de MD12, que acerca a los coches.

Añade tres cosas: la herencia pesa menos con el reglamento de 2026, todos los coches ganan algo de agarre cada año y un
reglamento nuevo los frena. De 2023 a 2026 los tiempos por vuelta no cambian, porque es lo ya calibrado. Vale en el
Desafío y en la carrera profesional.

## Qué hay

- **La herencia** (`evolveForm`, `src/data/seasons.ts`):
  - En un año normal, el coche nuevo conserva el 85 % de su ventaja o desventaja frente a la media de la parrilla.
  - Al pasar de 2025 a 2026 conserva solo el 60 %: la parrilla se aprieta y el orden se mezcla más.
  - Siguen el desarrollo heredado, el azar y el pelotazo: un equipo del 5.º puesto para abajo tiene un 7 % de ganar de
    golpe bastante ritmo.
  - Con un cambio grande votado (MD12), las distancias entre coches se reducen a la mitad.
- **El agarre de cada año** (`src/simulation/CarYear.ts`):
  - Desde 2027, todos los coches ganan cada año +0,007 de agarre, unas 2,5 décimas por vuelta.
  - El techo es +0,04, en torno a 1,5 segundos.
  - Un cambio grande votado anula lo que se ganaba ese año y frena los coches alrededor de un segundo frente al año
    anterior. Después lo van recuperando.
  - El agarre se guarda en la temporada (`era`) y solo lo usa la carrera (`raceSeasonForm`). La simulación rápida compara
    coches entre sí, así que no le afecta. La carrera libre y el multijugador siguen igual.
- **Cuántas décimas son:** se mide con el modelo de vuelta de la propia carrera. En Barcelona, el McPapaya pasa de
  75,84 s a 75,14 s con +0,02 de agarre, unos 35 s por unidad. El juego usa 36.
- **La presentación de la temporada** añade una línea bajo el reglamento, por ejemplo «Coches unas 3 décimas más rápidos
  por vuelta que el año pasado» o «El reglamento nuevo frena los coches: un segundo más lentos por vuelta que el año
  pasado».

## Lo que dicen 300 partidas (test MD14)

- **El mejor coche de 2025 (el McPapaya) en un año normal:** sigue entre los 3 primeros el 99 % de las veces y es primero
  el 83 %.
- **Con el reglamento de 2026:** las distancias se aprietan (de 0,0039 a 0,0028 de media) y el McPapaya solo repite
  primero 189 veces de 300, frente a 250 en un año normal.
- **El pelotazo:** un equipo del 5.º puesto para abajo entra entre los 3 primeros el 4,3 % de los años.

## Probado en el juego

Partí de la partida del Desafío de MD12, con el Haasta Luego al empezar 2027. Esa partida es de antes de MD14, así que 2027 todavía no lleva agarre. Jugué las 24 rondas de 2027 en rápido y pasé el invierno.

- **La junta:** el jugador automático nunca monta mejoras y suspende siempre el objetivo «mejoras». En dos intentos la junta lo despidió al cerrar 2027, por llevar dos temporadas seguidas suspendidas. Solo para esta prueba marqué 2026 como cumplida en la partida guardada, y así el juego llegó al invierno. MD14 no cambia nada de 2027: la fuerza de ese año ya venía guardada.
- **Al llegar 2028:** la temporada guarda el agarre del año (+0,007, «cambio» +0,007). La presentación muestra, bajo «Reglamento FAI 2028», la línea «Coches unas 3 décimas más rápidos por vuelta que el año pasado».
- **En el móvil** no hay desplazamiento horizontal.

## Capturas

`docs/md14/`: la presentación de la temporada con la línea de los tiempos por vuelta, en escritorio y en móvil.
