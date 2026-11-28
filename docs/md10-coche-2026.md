# MD10 — El coche de 2026 con su forma

*Sprint 17 · 28/11/2026*

## Decisión

La tarjeta pedía que desde 2026 el coche tuviera la forma del reglamento de 2026, también en la carrera profesional y
en TL4 y TL6. Eso ya lo dejó hecho **TL7** (18/11/2026). El 28/11/2026 el usuario elige **«Comprobar y cerrar»**: no se
hace un modelo nuevo, se comprueba que el de TL7 sirve en el Desafío.

## Qué hay (de TL7 y TL4)

- **El coche de 2026:** `public/epoca/f1-car-2026.glb` y su versión lejana `f1-car-2026-lod.glb`. Es la obra «F1 2026
  concept (polygon model)» de Qvist_designs (CC BY 4.0, acreditada en `public/models/ATTRIBUTION.md`), sin marcas, más
  ligera, con zonas de pintura, superficies de rótulos y ruedas que giran. Se baja la primera vez que hace falta.
- **De 2026 en adelante, sin fin:** `carModelFiles` da el de 2026 para 2026, 2027, 2033 o el año que sea; en 2025 sigue el
  de 2025. Lo mismo las piezas de mejora (`mejoras/f1-car-mejoras-2026.glb`, TL4).
- **El Desafío** corre sobre el modo de la carrera profesional: el coche de la carrera, de la presentación, de la sede y
  de los retratos es el del año de la temporada.
- **Liveries proyectadas de 2026** para los diez equipos (`src/data/liveryArt.ts`); de 2027 en adelante se usan las de
  2026.
- El coche de la portada no cambia.

## Probado en el juego

Tres partidas del Desafío en Chrome sin ventana con el Haasta Luego, jugando rondas rápidas con sus dilemas, eventos e
inviernos: las tres aguantaron 2023, 2024 y 2025 sin despido y llegaron a 2026.

- **Presentación de 2026:** el coche de 2026 en el plató, con «Coche nuevo por el reglamento de este año».
- **Retratos:** la livery de 2025 sobre el coche de 2025 junto a la de 2026 sobre el de 2026; las dos formas se distinguen.
- **Carrera:** con la partida guardada en 2026, el Gran Premio en 3D con la cámara de persecución detrás del coche de
  2026. El navegador solo bajó los archivos de 2026 (`f1-car-2026.glb`, `f1-car-2026-lod.glb` y
  `f1-car-mejoras-2026.glb`), además del coche de siempre del menú.
- Sin desplazamiento horizontal en el móvil.

**Arreglado durante la prueba (con permiso del usuario, 28/11/2026):** en la presentación, los pilotos de la cantera que
subían al equipo salían con su código interno («joven-0-13») y el dorsal 0, porque la presentación solo buscaba los
nombres en la parrilla real. Ahora recibe los pilotos de la partida (`drivers: roster`, los mismos que usa la
carrera). En la captura de escritorio sale Jaxon Maddox, de la cantera, con su nombre y su dorsal 59. Lo comprueba el
caso 5 del test.

## Capturas

`docs/md10/`: la presentación de 2026, los retratos (la livery de 2025 frente a la de 2026) y el Gran Premio con el
coche de 2026, en escritorio y en móvil.
