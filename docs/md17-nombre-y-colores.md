# MD17 — Nombre y colores

*Sprint 17 · 29/11/2026*

## Decisión

El 29/11/2026 el usuario aprueba el alcance y el contrato de la opción A («Sí, adelante»). Solo es del Desafío: la
carrera profesional sigue con su livery de TL5 y sin cambiar de nombre. El editor completo de la livery es MD18.

## Qué hay

- **El paso «Identidad»** (`src/components/ChallengeStartScreen.tsx`): al pulsar «Firmar · Empezar 2023» en la pantalla
  de inicio del Desafío. A la izquierda se ve tu coche en 3D con tus colores y tu nombre. A la derecha están el nombre
  largo (hasta 28 letras), el corto (hasta 12) y los tres colores (principal, secundario y acento). «Volver al contrato»
  vuelve a la elección de equipo.
- **Saltar:** «Saltar · seguir como …» empieza la partida con el equipo original, igual que antes de MD17. Si no se
  cambia nada, «Empezar con este nombre» hace lo mismo.
- **Las normas** (`src/data/teamIdentity.ts`):
  - el nombre largo y el corto no pueden quedar vacíos ni pasar de su largo;
  - no pueden ser el nombre de otro equipo, de ningún año, sin mirar mayúsculas ni acentos;
  - no pueden llevar equipos ni marcas reales como palabras («Ferrari Lince» no vale; «Haasta» o «Red Bulla» sí,
    porque la palabra es otra);
  - los tres colores tienen que distinguirse entre sí, con la misma regla que el editor de la livery.
  
  Los nombres que tu equipo ya tiene en el juego valen tal cual. Si algo falla, sale un aviso en rojo y no se puede
  empezar.
- **Dónde se guarda:** en la partida del Desafío (`identity`) y en la fuerza del año de tu equipo: nombre, nombre corto,
  colores y una livery de partida con la plantilla «Flecha» y tus tres colores. Cada año nuevo la fuerza del año
  conserva tu identidad, así que el cambio de nombre de cada año ya no toca a tu equipo. Las partidas de antes cargan
  sin identidad.
- **Dónde sale:**
  - la sede (nombre corto arriba y el color de acento de la aplicación, sacado de tus colores);
  - las clasificaciones;
  - la carrera: el nombre y el color en la tabla, y el coche 3D con tus colores;
  - la simulación rápida;
  - la presentación de la temporada (sin decir que tu equipo ha cambiado de nombre);
  - el informe de cada ronda y el del invierno;
  - Rebufo, la prensa y la crónica;
  - el editor de la livery, que empieza con tus colores;
  - el menú y las partidas guardadas, con tu nombre corto y tu color;
  - la pantalla del despido.
- **Lo que no cambia:**
  - siguen siendo diez equipos;
  - los rivales y la fuerza de tu coche son los mismos con o sin identidad;
  - los patrocinadores del año siguen en el coche;
  - la carrera libre y el multijugador no se tocan.

## Lo que dicen los tests (test MD17)

- **Las normas:** valen los nombres propios y las parodias. Se rechazan:
  - los vacíos y los largos;
  - los de otro equipo («McPapaya», «mcpapaya racing»);
  - las marcas reales («Scuderia Ferrari», «Haas», «Lince Petronas»);
  - los colores casi iguales.
- **Guardar y saltar:** se guarda limpia y se carga igual. Saltar el paso deja la partida idéntica a la de antes de
  MD17, y una identidad que no cumple las normas no entra.
- **Nombre y colores en el juego:** la carrera, la clasificación, la crónica, la presentación, el invierno y el menú
  dicen tu nombre y nunca el original. El coche lleva tus tres colores.
- **Con los años:** de 2024 a 2032 tu equipo sigue con tu nombre y tus colores, mientras los rivales cambian de nombre
  como siempre.

## Probado en el juego

Empecé un Desafío nuevo con el MonyGramo Haasta Luego en 2023:

- **En el paso «Identidad»**, «Ferrari Lince» saca el aviso «No se pueden usar nombres de equipos ni marcas reales».
  «Escudería Lince» y «Lince», en verde, amarillo y blanco, valen, y el coche 3D se repinta con esos colores.
- **Con «Empezar con este nombre»** sale el editor de la livery, «Tu livery · Escudería Lince», ya con tus colores.
- **La presentación de 2023** enseña «Escudería Lince · Tu equipo» con el coche verde y amarillo.
- **La pretemporada y la sede** dicen «Lince» arriba, con el acento verde.
- **En el móvil** no hay desplazamiento horizontal.

## Capturas

`docs/md17/` contiene:

- el paso «Identidad» en escritorio (`identidad-escritorio.png`) y en el móvil (`identidad-movil.png` e
  `identidad-movil-abajo.png`);
- la presentación (`presentacion-escritorio.png`);
- la sede en escritorio (`sede-escritorio.png`) y en el móvil (`sede-movil.png`).
