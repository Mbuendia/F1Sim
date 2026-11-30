# MD18 — Editor de liveries

*Sprint 17 · 29/11/2026*

## Decisión

El 29/11/2026 el usuario elige la opción A, ampliada: «El A pero usando blender para que el resultado sea más fino y
profesional». El mismo editor sirve en el Desafío y en la carrera profesional, así que cumple también lo que quedaba de
TL5.

Ese mismo día, al ver la cubierta del halo, el usuario quita las piezas estéticas: «No quiero que añadas nada en blender
en 3D queda horrible y según la normativa no es modificable las liverys no modifican la estructura del coche». La livery
es solo pintura: colores, dibujos y acabados. Blender se usa para los materiales y el estudio, no para añadir nada al
coche.

## Qué hay

- **El editor** (`src/components/LiveryEditor.tsx`): el de TL5 (plantilla, tres colores, dorsal y patrocinadores) con
  una parte nueva, «Zonas». Se abre al empezar la partida y desde el invierno, que es la pretemporada en los dos modos.
- **El coche en el estudio:** el coche 3D gira solo y se arrastra con el ratón o con el dedo. Lo rodea un estudio hecho en
  Blender: el fondo, las luces y el entorno que dan los reflejos. Con «Saltar» todo queda como estaba.
- **Las zonas** (`src/data/liveryZones.ts`): morro, pontones, tapa motor y alerones. Son partes del dibujo que se proyecta
  sobre el coche, no trozos del modelo, así que los bordes salen rectos. Cada zona elige tres cosas:
  - **color:** el de la plantilla o uno de tus tres;
  - **dibujo:** liso, rayas, degradado, fibra o geométrico, recortado a su zona;
  - **acabado:** brillo, mate, cromado o carbono visto.

  Los alerones son piezas aparte del modelo, así que solo cambian de color y de acabado.
- **Los acabados** (`src/renderer/liveryPaint.ts`): un segundo dibujo, proyectado igual que la livery, le dice a cada
  zona cuánto brilla, si es metálica y si enseña la fibra de carbono. Lo que no se toca se queda como el material del
  modelo. El cromado y el brillo reflejan el estudio hecho en Blender. El carbono visto es la sarga 2x2 del coche de
  fibra de carbono que usamos en los renders. Estos materiales solo se ponen en tu coche: los rivales se ven igual. Los
  archivos (`public/estetica/`) se bajan la primera vez que hacen falta.
- **Lo que no cambia:**
  - la forma del coche: la livery no añade ni cambia piezas;
  - el rendimiento: una carrera con la misma semilla da exactamente lo mismo.

## Lo que dicen los tests (test MD18)

- **Lo guardado:** una livery con zonas se guarda y se lee. Se descartan:
  - un color o un acabado que no existe;
  - una zona inventada;
  - un dibujo en los alerones.

  Las liveries de TL5 se ven igual que antes.
- **Los dibujos:** los cuatro dibujos, en el morro, los pontones y la tapa motor, van recortados a su zona y salen igual
  cada vez.
- **Los acabados:** el cromado es metálico y pulido, el carbono enseña la fibra, el brillo se queda como el material del
  modelo y el mate de los alerones es rugoso.
- **El rendimiento:** la fuerza de los diez coches es la misma con cualquier livery. Una carrera sprint en Monza con la
  misma semilla da el mismo orden y los mismos tiempos con zonas que sin ellas.
- **Sin piezas añadidas:** no hay piezas en la livery, ni en el editor, ni al vestir el coche, ni archivos de piezas.

## Probado en el juego

Empecé un Desafío nuevo con el Vowlliams en 2023 y en el editor elegí esto:

- **Morro:** acento con dibujo geométrico.
- **Pontones:** rayas y cromado.
- **Tapa motor:** principal con carbono visto.
- **Alerones:** mate.

El coche se repinta en el estudio mientras gira. Con «Guardar livery» siguen la presentación, la pretemporada y la carta
de evento, y en el Gran Premio, con la cámara de persecución sobre Albonjour, el coche sale con la tapa motor de carbono
y las rayas en los pontones. En el móvil no hay desplazamiento horizontal y el coche entra entero en su caja.

## Capturas

`docs/md18/` contiene:

- el editor en escritorio (`editor-escritorio.png`) y en el móvil (`editor-movil.png`);
- los acabados vistos desde cuatro lados mientras el coche gira (`acabados-escritorio.png`);
- el coche en carrera (`carrera-escritorio.png`).
