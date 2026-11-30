# MD5 — Eventos de temporada y ventajas

*Sprint 17 · 27/11/2026*

## Qué hay

- **20 ventajas y maldiciones** (`src/data/perks.ts`) con rareza (común, poco común, rara, legendaria y maldición) y
  efectos reales:
  - **ritmo y fiabilidad**: cambian el coche de tu equipo (solo el tuyo) que reciben el **motor de carrera**
    (`simulation.setTeamForm`) y la **simulación rápida** (`perkForm`);
  - **dinero por ronda** (apunte «Ventajas del equipo» o «Maldiciones del equipo» en el libro, concepto nuevo
    «Ventajas y maldiciones»), **confianza de la junta** y **ánimo de los pilotos** en cada Gran Premio;
  - **suelo de ánimo** (el psicólogo: no baja de 40);
  - **lluvia**: ritmo extra o menos con lluvia, solo en la simulación rápida (en el motor, la lluvia depende de los
    pilotos).
- **9 eventos de temporada** con su escena de Blender según el tipo (sala de juntas, pista, sala de prensa o túnel):
  patrocinador millonario, temporada de lluvias, escándalo, ingeniero estrella, fábrica pequeña, nuevo presidente,
  renovación de mecánicos, rueda de prensa caliente y motor experimental. Cada uno tiene 3 o 4 cartas: ventajas,
  maldiciones, **pactos** (ventaja con maldición) o dinero en el momento.
- **Dos eventos por temporada** (`src/simulation/Perks.ts`, `queueSeasonEvent`): al empezar el año (en 2023 nada más
  firmar, tras la librea y la presentación; luego, al cerrar cada temporada) y a mitad (tras el Gran Premio de la mitad
  del calendario). La semilla (`evento-AAAA-inicio|mitad`) elige el evento y tres cartas, sin repetir el evento de la
  otra mitad del año y sin ofrecer nada que ya tengas; si faltan cartas, «Cobrar y seguir» (1 M).
- **Pantallas**: el evento (`ChallengeEventScreen`), con las tres cartas, sus medallones de rareza y «Quedarte con…»,
  y la **colección** (`ChallengeCollectionScreen`, maqueta `ventajas`) sobre la vitrina: las 20, las tuyas encendidas,
  filtros Todas, Ventajas y Maldiciones, y la ficha con lo que hace y de qué evento y año salió. Se abre desde el evento
  y desde el panel de la directiva en la sede. Las imágenes van en `public/desafio/` y se bajan la primera vez.
- **Se guarda en la partida**: `career.challenge.perks`, `events` y el evento pendiente (`event`). El evento va antes
  que un dilema de MD4 si coinciden.

Fuera de MD5: las votaciones (MD12), las ventajas bloqueadas por logros entre partidas (MD9) y las escenas 3D en tiempo
real (MD20).

## Probado en el juego

Desafío nuevo: al entrar, «Viene una temporada de lluvias»; elegido «Reforzar el motor contra el agua» (Motor mimado y
Alergia a la lluvia). Simuladas once rondas (con tres dilemas por el camino), a mitad «Un patrocinador millonario llama a
la puerta»; elegido «Que te preste a su contable». La colección enseña 3 de 20 con su origen.

## Capturas

`docs/md5/`: evento en escritorio (con una carta elegida) y en móvil, y la colección en escritorio y en móvil.
