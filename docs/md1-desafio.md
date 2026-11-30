# MD1 — El modo Desafío y su partida

*Sprint 17 · 26/11/2026*

## Qué hay

- **Menú.** La tarjeta «Desafío» deja de poner «próximamente». Su panel enseña la línea de años 2023 · 2024 · 2025 ·
  2026 · ∞ y, si hay una partida, su temporada, ronda y saldo, con «Continuar el desafío» y «Empezar otro». Sin partida,
  «Empezar el desafío». La mejor partida y los desbloqueos de la maqueta llegan con MD2 (despido) y MD8 (crónica).
- **Pantalla de inicio** (`src/components/ChallengeStartScreen.tsx`), en la sala de juntas de Blender: los diez equipos con
  su coche y sus pilotos de 2023, y un dosier con el equipo elegido (pilotos, motor, puesto del coche, saldo, dificultad),
  la línea de temporadas y la semilla de la partida, que se escribe o sale con el dado (`BRV-7Q2-PALOMA`). El botón es
  «Empezar 2023». La identidad del equipo (MD17) y los objetivos de la directiva (MD2) se suman aquí en sus tareas.
  La imagen de la sala (`public/desafio/juntas.webp`, 25 KB) se baja la primera vez que hace falta, como las otras escenas
  de Blender: no cuenta en la instalación.
- **Siempre en 2023.** Después vienen 2024, 2025 y 2026 con su calendario y, en 2026, los motores nuevos; luego 2027,
  2028… con el calendario de 2026 y el coche que evoluciona cada año (TL2: historia propia desde el primer año).

## La semilla

`src/simulation/Challenge.ts`. El texto se normaliza (mayúsculas, guiones) y se convierte en un número (FNV-1a). De él salen:

- la gestión (ofertas, mercado…): `gestion`;
- la semilla de cada temporada (`temporada-AAAA`): el tiempo de cada ronda y el coche del año siguiente;
- la de cada carrera (`carrera-AAAA-ronda-gp|sprint`) y la de los libres (`libres-AAAA-ronda`).

La misma semilla con los mismos resultados da la misma historia entre carreras. Lo que pasa dentro de una carrera aún
puede variar por el azar sin semilla al preparar la carrera: lo arregla MD27.

## Guardado aparte

En el navegador solo hay una partida activa (las claves de siempre). Al entrar en el Desafío, la carrera profesional se
aparca entera en `f1_parked:career` (la partida guardada más el informe de la ronda, el invierno y el nombre) y se carga la
del Desafío; al volver pasa lo contrario (`f1_parked:desafio`). La clave `f1_challenge` dice que la partida activa es un
Desafío y con qué semilla. Las ranuras y el autoguardado del Desafío viven en su propio espacio (`f1_saves_index:desafio`,
`f1_save:desafio:…`): cada modo solo ve las suyas. Probado en el juego: carrera profesional creada, Desafío empezado, vuelta
a la carrera profesional con sus seis claves idénticas, vuelta al Desafío y recarga de la página.

## Capturas

`docs/md1/`: menú y pantalla de inicio en escritorio (1440 × 900) y en móvil (390 × 844), y el dosier en móvil.
