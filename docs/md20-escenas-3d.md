# MD20 — Escenas 3D de los eventos

*Sprint 17 · 30/11/2026*

## Decisión

El 30/11/2026 el usuario elige la opción A («Sí, adelante»):

- **En 3D en tiempo real:** las salas de los momentos grandes del Desafío.
- **Con imagen con capas:** el resto de pantallas.
- **En móviles flojos:** el mismo encuadre con capas.

La presentación del coche (TL6) sigue como estaba.

## Qué hay

- **Las salas, hechas en Blender:**
  - `scripts/blender/md20-escenas.py` parte de las salas de `md-maquetas.py`, las que ya daban las imágenes del Desafío;
  - de cada sala saca dos cosas:
    - el `.glb` para el juego (`public/desafio/escenas/`);
    - las dos capas del respaldo (`public/desafio/capas/`): el fondo, y el primer plano recortado.

  Las dos salen de la misma cámara de Blender, así que el respaldo tiene el mismo encuadre que el 3D.
- **Cinco escenas en 3D en tiempo real:**

  | Escena | Pantallas |
  |---|---|
  | Sala de juntas | Eventos de directiva y patrocinio |
  | Túnel de viento | Eventos de fábrica, ingeniero y motor |
  | Paddock | Eventos de pista y mecánicos; la silly season del invierno |
  | Sala de prensa | El evento del escándalo y las ruedas de prensa de MD19 |
  | Federación | La votación del invierno, con la luz de cada pupitre según la postura de su equipo |

  Pesan entre 39 y 254 KB cada una, comprimidas como el resto de modelos del juego.
- **Tu coche** sale en el túnel y en el paddock: es el modelo de siempre con tu livery, puesto donde estaba en Blender. No se añade ni se cambia ninguna pieza.
- **La entrada:** cada escena entra con el corte en diagonal del menú y con la cámara acercándose. Llega en 4,5 segundos al encuadre de Blender y ahí se queda quieta, sin seguir gastando batería.
- **Los títulos:** la votación y la silly season llevan la escena arriba, con el título en las letras del menú.
- **Con imagen con capas:** el garaje (dilemas), la vitrina, el despido, la pantalla de inicio, la pretemporada y la crónica.
  - El primer plano se mueve un poco más que el fondo con el ratón o al girar el móvil, y eso da profundidad.
  - Estas capas también se ven mientras carga el 3D.
- **El respaldo:** con la calidad baja (la que se recomienda en los móviles flojos) o sin 3D, cada escena se ve con sus capas.
- **Con «reducir movimiento»:** todo sale quieto, en el encuadre final.
- **Lo que no cambia:**
  - la instalación: los modelos y las capas están en `desafio/` y se bajan la primera vez que hacen falta;
  - la carrera, que no usa nada de esto.

  Al salir de una escena se libera todo, también el contexto 3D.

## Lo que dicen los tests (test MD20)

- **Cada pantalla tiene su escena:**
  - los cuatro tipos de evento, la rueda de prensa, la votación y la silly season tienen escena 3D;
  - las nueve pantallas del Desafío con fondo, y los dos pasos del invierno, llevan su escena;
  - ningún fondo se queda solo con la imagen plana de antes.
- **Los modelos:**
  - cada `.glb` va comprimido, pesa 300 KB como mucho, tiene 40.000 triángulos como mucho y lleva su cámara;
  - cada capa pesa 120 KB como mucho;
  - todo está en `desafio/`;
  - solo hay nombres de parodia.
- **La cámara:** en las cinco escenas se acerca y acaba exactamente en el encuadre de Blender. Con «reducir movimiento», sale ya en ese encuadre.
- **El respaldo:**
  - sale con calidad baja y cuando no hay 3D;
  - lleva las dos capas y el mismo encuadre;
  - el degradado oscuro de cada pantalla sigue dejando el texto legible.
- **La memoria y la carrera:**
  - al salir se libera todo y solo se dibuja durante la entrada;
  - la carrera no usa la escena;
  - TL6, MD4, MD5, MD12 y MD19 siguen pasando.

## Probado en el juego

Empecé un Desafío nuevo con el Red Bull de 2023 como «Escudería Lince».

- **Los eventos de inicio:**
  - en una partida salió el ingeniero estrella, en el túnel de viento en 3D, con el coche en verde y amarillo de Escudería Lince;
  - en otra salió el escándalo, en la sala de prensa en 3D.

  En el móvil la escena ocupa la parte de arriba y no hay desplazamiento horizontal.
- **El respaldo:** con la calidad en «Baja», el mismo evento sale con las dos capas y el mismo encuadre, sin 3D.
- **La rueda de prensa:** tras ganar en Arabia Saudí salió en la sala 3D.

La votación y la silly season las probé en el invierno de 2026 (ver las capturas).

## Capturas

`docs/md20/` contiene:

- el evento en escritorio (`evento-escritorio.png`) y en el móvil (`evento-movil.png`);
- el respaldo con capas en escritorio (`respaldo-escritorio.png`) y en el móvil (`respaldo-movil.png`);
- la rueda de prensa (`prensa-escritorio.png`);
- la votación (`votacion-escritorio.png`) y la silly season (`silly-escritorio.png`).
