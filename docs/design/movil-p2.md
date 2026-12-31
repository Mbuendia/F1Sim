# Móvil, Prioridad 2: usabilidad

Estado: aprobada por el usuario el 27/12/2026 («Sí, apruébala»: prueba, decisiones y un cambio en cada una de las tres pruebas acordadas) y hecha el mismo día (`tests/modules/movil-p2.mjs`, 29 comprobaciones). Sin guardar en la rama.

## Causas, vistas a 402 px en el juego publicado

| Punto | Causa |
|---|---|
| Nombre | Es el nombre de la partida («Mi carrera»). La etiqueta existe, pero en el móvil está oculta (`display: none`); solo sale en «Cargar» |
| Modos bajo el pliegue | El panel grande ocupa casi toda la pantalla: con 874 px de alto, «Carrera libre» y «Multijugador» empiezan en 839 y «Desafío» en 933 |
| Equipo elegido | Está en la tercera fila: empieza en 697 px y lo tapa el pie |
| Girar el coche | Se puede, pero nada lo dice |
| Filas cortadas | Plantillas: se ven 348 px de 948, sin aviso. Igual en las pestañas de la ficha del piloto |
| Iconos | En el móvil solo tienen `title`, que con el dedo no sale |
| Ajustes | Los títulos de los selectores solo los lee el lector de pantalla. La radio va primero (se decidió así en UX2, 24/10/2026) |
| Sonido y música | Sonido apagado (0) y música baja (1) por defecto: la música no se oye, pero sale elegida |
| Selector de color | El mando sobresale 7 px del borde con blanco, negro o rojo. **El cuadro negro no se reproduce**: con blanco, negro, rojo y verde sale el degradado. Ese degradado lo pone la librería al cargar; si no llega, el cuadro se queda sin él |
| Miniaturas de casco | **No se reproduce**: los ocho diseños salen distintos, también con el equipo blanco |
| Barra bajo el casco | Es la sombra (`.vitrina::after`) |
| Coche gris | A propósito desde UX10: gris con la pieza en color. No usa tu livery |
| Firmar y fichar | Un toque y ya está hecho |
| Atrás | El juego no apunta nada en el historial |
| Carrera libre | El tiempo solo se elige con el modo desarrollador (decisión del 24/10/2026). Las vueltas las admite el motor (15 vueltas: 29,6 kg de gasolina en vez de 107,6). **No hay dificultad en el motor**. 23 tarjetas de 301 px: 7.230 px de lista |
| Vuelta de formación | 67 s a ×1. El motor puede correrla de golpe y la parrilla sale idéntica |
| Simular hasta el final | Ya existe para simular el Gran Premio entero (`AutoRace.ts`); falta poder pedirlo a mitad |

## Decisiones aprobadas

1. **Nombre:** «Tu nombre como jefe de equipo», obligatorio. Sale en gestión, muro y resultados, y da nombre a la partida. Las partidas de antes siguen igual, sin nombre.
2. **Atrás:** vuelve a la pantalla anterior; en gestión, a Inicio; en carrera, pregunta antes de salir.
3. **Carrera libre:** tiempo («según el circuito» o elegido) y vueltas (completa, media o un cuarto). Sin dificultad: en su lugar, la del equipo que eliges.
4. **Simular hasta el final:** «Estratega» lleva tus dos coches y al acabar sale el resultado. Pregunta antes. No está en salas con invitados.
5. **Sonido:** los valores no cambian. Con el sonido apagado, la música sale desactivada y dice por qué.
6. **Confirmación** también al fichar personal de fábrica, que tiene el mismo problema.
7. **Color y cascos:** el degradado pasa a estar en el juego y los mandos quedan dentro. Lo de los cascos blancos necesita una captura y el modelo del móvil.
8. De paso, el error de consola de `PlanCar3D.tsx`.

## Pruebas acordadas que se han cambiado (una comprobación de cada una)

- `settings-ux2`: pedía la radio con IA la primera; ahora, la última.
- `dev-mode-ux3`: pedía que en carrera libre el tiempo elegido no valiera sin el modo desarrollador; ahora pide que «según el circuito» lo sortee.
- `career-menu-t419`: pedía el texto «Nombre de la partida»; ahora, «Tu nombre como jefe de equipo».

La huella del motor no cambia: nada de esto toca `src/simulation/race/` ni `RaceSimulation.ts`.

Guiones: `scratch/movil/h1-carrera.mjs`, `h2-menu.mjs`, `h4-blanco.mjs`, `p2-posible.mjs`.

## Qué se ha hecho

| Punto | Arreglo | Comprobado a 402 px |
|---|---|---|
| Nombre | `src/utils/principal.ts`: obligatorio, 24 letras como mucho. Va en `management.principal`; la partida se llama «Ana · Aston Papá» | Vacío: «Escribe tu nombre para empezar». Sale en gestión, en la pestaña «Muro» del móvil, en el detalle del coche y en el informe |
| Menú | Botón «Hay más modos debajo», que baja y desaparece | Sí |
| Equipo elegido | La lista se coloca en él al abrir | Entero, encima del pie |
| Filas | `ScrollRow`: flecha en el lado por el que sigue (plantillas y pestañas de la ficha) | Plantillas |
| Girar | «Arrastra para girar» hasta que se arrastra | Sí |
| Iconos | Nombre debajo de cada uno, a 14 px, solo en el móvil | Los ocho |
| Ajustes | Sonido, Gráficos, Antes y después de la carrera, Controles, Datos y Radio con IA; un título por selector. La música se apaga con el sonido y dice por qué | Sí |
| Color | `ColorPicker`: degradado propio y mandos dentro | Sí. El cuadro negro sigue sin reproducirse |
| Cascos | Sin la sombra. Las miniaturas blancas siguen sin reproducirse | Sí |
| Coche | `PartViewer` con tu livery; la pieza late en azul | Desarrollo |
| Firmar y fichar | `ConfirmDialog` en patrocinio, reserva y personal | Los tres |
| Atrás | `useBackButton` y `useBackStep`: una sola entrada en el historial. Primero cierra lo abierto por encima; en carrera pregunta (MJ9) | Menú, ajustes, salas, carrera libre, gestión, avisos, carrera, podio e informe |
| Carrera libre | `circuitMatches`, `freeLaps`, `applyFreeLaps` y el tiempo para todos. En una sala, el tiempo sigue como estaba | Fila de 109 px (antes, 301) |
| Formación | Orden `skipFormation` del motor: la recorre entera de golpe. No con invitados. En el móvil, «Saltar» va en el aviso de arriba, además del botón del panel | Tocado: pasa a la parrilla |
| Simular | En el menú de carrera: la carrera pasa a la pestaña, corre con `AutoRace` y el motor arranca otra vez con ella terminada | 15 vueltas, 18 s; 58 vueltas, 50 s |
| `PlanCar3D` | Se suelta la tarjeta cuando acaba de compilar | Sin errores al salir a los 0 y 400 ms |

**Visto de paso y arreglado:** con la carrera terminada, «Salir» volvía a la gestión sin anotar el resultado. Ahora, igual que «atrás», hace lo mismo que el botón del podio.

Guiones: `scratch/movil/w1-carrera.mjs`, `w2-libre.mjs`, `w3-ajustes.mjs`, `w4-temporada.mjs`, `w5-gp.mjs`, `w6-seguir.mjs`, `w7-memoria.mjs`, `w8-escritorio.mjs` (con `LOCAL=1`).

**Batería completa (27/12/2026):** 357 módulos, 10.250 bien y 8 fallos. Cuatro eran de estilo (colores, letra y redondeo escritos a mano, y el aviso de formación 10 px más estrecho) y están corregidos. Los otros cuatro (`race-split-pf5`, `track-temp-vs3`, `plan-md24` y `mundo-mc1`) los cortó el límite de tiempo: sin límite pasan enteros (22, 24, 6 y 20). Después de los últimos retoques se repitieron los 110 módulos que leen esos archivos: todos bien, con `plan-md24` otra vez fuera de tiempo y bien sin límite. Las huellas del motor no cambian.

**Memoria de iPhone** (`npm run iphone:memoria`, Mónaco): 894 MB en el peor momento; el aviso salta a 1.500.
