# MD11 — El reglamento como datos

*Sprint 17 · 28/11/2026*

## Decisión

El 28/11/2026 el usuario elige la **opción A**: un reglamento por año que el motor de carrera lee de verdad, solo con lo
que el motor ya sabe hacer. Los formatos nuevos (parrilla invertida, clasificación a una vuelta, repostaje) serán tareas
propias, y los cambios por votación llegan con MD12.

## Qué hay

- **Un reglamento por año** (`src/rules/regulations.ts`): el de parodia de la FAI de 2023, 2024, 2025 y 2026. Antes de
  2023 se usa el de 2023 y de 2027 en adelante el de 2026, hasta las votaciones de MD12. Cada uno reúne:
  - su perfil de reglas del motor (`temporada-2023` … `temporada-2026` en `src/rules/ruleSets.ts`), con unidad, origen y
    fuente en cada valor; van aparte de los dos perfiles de base de R01, que no cambian;
  - los puntos de la carrera y del sprint, el punto de la vuelta rápida, los coches de cada parte de la clasificación
    (20, 15 y 10), el nombre de la ayuda para adelantar y lo que cambia respecto al año anterior.
- **Lo que cambia según el año:**

  | | 2023 | 2024 | 2025 | 2026 en adelante |
  |---|---|---|---|---|
  | Punto por la vuelta rápida | Sí | Sí | No | No |
  | Mónaco | Una parada | Una parada | Dos paradas (tres juegos) | Dos paradas |
  | Ayuda para adelantar | DRS | DRS | DRS | Modo adelantamiento (a menos de 1 s) |
  | MGU-K | 120 kW | 120 kW | 120 kW | 350 kW |
  | Recuperación por vuelta | 2 MJ | 2 MJ | 2 MJ | 8,5 MJ |
  | MGU-H | Sí | Sí | Sí | No |

  Los puntos (25-18-15-12-10-8-6-4-2-1 y 8 a 1 en el sprint) son los mismos todos los años, pero ya se leen del
  reglamento.
- **Qué reglamento usa cada carrera:** en la carrera profesional y en el Desafío, el del año de la temporada (también
  las rondas rápidas del Desafío); la carrera libre sigue con el perfil de siempre. Una carrera guardada conserva el
  suyo al cargarla.
- **Dónde se ve:** «Reglas: FAI 2026» en la tarjeta de la siguiente carrera del inicio; la línea «Reglamento FAI 2026»
  con lo que cambia bajo el título de la presentación de la temporada; y en 2026, «Adelantamiento activo» (y «ADEL» en
  la tabla y en el chasis) donde antes ponía «DRS abierto».

## Probado en el juego

Una partida del Desafío en Chrome sin ventana con el Haasta Luego y el código de MD11, jugando rondas rápidas con
sus dilemas, eventos e inviernos: 2023, 2024 y 2025 sin despido hasta la presentación de 2026. Desde ese punto
(guardado) se repitió el tramo final para las capturas:

- **Presentación de 2026:** «Reglamento FAI 2026» con sus tres cambios bajo el título.
- **Inicio:** la tarjeta de la siguiente carrera (Albert Park) dice «Reglas: FAI 2026».
- **Carrera:** tras la vuelta de formación y la salida, en la vuelta 3 Kevin Magnífico lleva
  «Adelantamiento activo» (a 0,24 s del de delante, 3 usos) y la tabla marca «ADEL».
- Sin desplazamiento horizontal en el móvil.

En el test, tres vueltas en Barcelona con el mismo coche: 76,28 s de media con el reglamento de 2025 y 76,79 s con el de
2026 (+0,7 %), con la batería siempre entre 0 y 4 MJ.

**Para decidir:** con 350 kW, el modo normal gasta la batería mucho antes. En la carrera de 2026 los coches se quedan sin
energía hacia la tercera vuelta («Batería agotada: sin despliegue ERS») y la estratega propone el modo ahorro. Es
coherente con el reglamento de 2026, que gira alrededor de la gestión de la energía, pero se nota más que antes. Si se
quiere suavizar, se puede bajar lo que despliega el modo normal en 2026 (es un ajuste del juego).

## Capturas

`docs/md11/`: el inicio con las reglas del año, la presentación de 2026 con lo que cambia y la carrera de 2026 con el
modo adelantamiento, en escritorio y en móvil.
