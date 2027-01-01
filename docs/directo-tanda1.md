# Sprint 22, tanda 1: la grúa, las marcas, la cámara y los botones (DC1 a DC4)

Contrato aprobado el 01/01/2027 («Sí, apruébalas»). Pruebas: `grua-dc1`, `grua-sc-dc1` y `directo-dc2`.

## DC1 · La grúa retira el coche y el Safety Car se va

- Un coche parado en pista (choque, avería o trompo calado) lo recoge la grúa en 25 s. Las fases van en `src/simulation/Recovery.ts`
  (llega a los 9 s, engancha a los 13, levanta a los 18 y se lo lleva a los 25) y se leen de `retireTimer`, que ya viajaba en el
  estado público y en la partida guardada: los invitados y una partida cargada ven lo mismo, sin datos nuevos.
- El Safety Car ya no tiene un mínimo de vueltas por superficie ni por ciudad. Se va cuando el coche no está y la fila está formada, con
  una vuelta entera al frente desde el último incidente (`RUNOFF.SC_MIN_LAPS`). Medido de media: Mónaco 2,6 vueltas (antes 13,9), Bakú
  2,8 (antes más de 13,4) y Barcelona 2,6 (antes 3,9).
- En 3D usa la grúa que ya estaba modelada (`grua.glb`), partida al cargarla en chasis, torre, pluma y tramo que sale:
  - `cranePlan.ts`: dónde se pone y cómo se mueve (sin three, se prueba solo).
  - `craneModel.ts`: la malla y las eslingas.
  - `craneLayer.ts`: espera a que el coche pare del todo, reparte la búsqueda del sitio en 2 ms por fotograma y levanta el coche.
- El sitio se busca detrás de la barrera, a menos de 26 m y sin pisar edificios, gradas ni agua. Hay hueco en 24 de 24 puntos de
  prueba en 20 circuitos; en Mónaco en 21, en Marina Bay en 23 y en Bakú en 23. Donde no cabe, el coche se retira igual y a la misma
  hora, pero sin grúa a la vista.
- Los coches averiados se quedaban en la pista toda la carrera; ahora también se retiran. Si seguías a ese coche, la cámara pasa al líder.
- Si sigues al coche parado (desde detrás, a bordo o en la tele), la cámara normal no enseñaba la grúa. `rescueView` busca un plano con los
  dos a la vez, sin nada en medio; la imagen sube un 22 % del alto (`RESCUE_LIFT`) para que el cartel del Safety Car no los tape. Desde
  cerca se abre en 1,4 s; desde más de 40 m, o con «reducir movimiento», corta. Espera a que el coche lleve 0,9 s quieto, porque entre el
  golpe y el rebote se para un instante, y se reencuadra si aún se mueve más de 1 m. Comprobación añadida en `grua-dc1` (DC1.4).

- En boxes no hay grúa: un coche averiado en el pit lane lo meten los mecánicos en el garaje y el cajón queda libre a los 20 s, como
  antes (`removalSec`). Lo avisó `double-stack` (Q11).
- El tope del Safety Car (3 vueltas más de las previstas) sigue valiendo si un incidente se queda atascado, pero nunca con un coche
  esperando a la grúa. Lo avisó `safety-car` (C1).

## DC2 · Tu coche y el piloto elegido

- «Tuyo» desaparece de los marcadores. En su lugar, un casco con el color de tu equipo (`OwnTag`), que un lector de pantalla lee «Tu
  piloto». La telemetría sigue diciendo «Tu piloto» o «Rival».
- El piloto elegido lleva un borde rojo en la torre, en su ficha del muro y en su etiqueta de la pista (`data-chosen`).

## DC3 · La cámara va con quien eliges

- `cameraOnSelect` (`src/scene3d/cameras.ts`): desde la vista general o la libre pasa a persecución; en los demás modos se queda el que
  tengas. Al quitar la selección vuelve a la vista general. El botón «Seguir» sobra y se ha quitado.
- En el móvil, al elegir en «Tiempos» se pasa a «Pista» para verlo (antes a «Detalle», donde no hay cámara). En el muro no se cambia de
  pestaña, porque se están dando órdenes.

## DC4 · Los botones, siempre a la vista

- `StickyFoot.module.css`: un pie fijo abajo, por encima de la barra del iPhone. Lo usan el periódico (con su propia regla), el contrato y
  la identidad del Desafío, los eventos, la pretemporada, la prensa, los dilemas, el podio, el plan y la radio de salida.
- Medido en 320 × 640, 402 × 874, 874 × 402 y 1440 × 900: antes el botón principal quedaba fuera en diez pantallas (hasta 1.900 px más
  abajo); ahora se ve siempre. En prensa y dilemas las opciones se siguen leyendo desplazando la página, como es normal en una lista.
- Trampa: dentro de algo con `transform`, un pie `fixed` se coloca respecto a ese elemento. Por eso el contrato aparece sin moverse en una
  columna.
