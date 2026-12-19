# Personajes y cosas de la previa (GP5)

Scripts de Blender 5.2 que hacen los modelos de `public/previa/`. Necesitan la carpeta de Rocketbox (Microsoft, licencia
MIT) con los personajes en `.fbx` y sus animaciones en `anim/`.

1. `blender -b -P mono.py -- <rocketbox> <estudios> bajado` y `... puesto`: el piloto con el mono (bajado con el
   chaleco de refrigeración, o puesto), en `piloto-bajado.blend` y `piloto-puesto.blend`.
2. `blender -b -P persona.py -- <rocketbox> <estudios> <modo>`: los estudios de la gente de la parrilla (mecánico,
   ingeniero, entrevistadores rubia y canoso, cámara) y de la entrevista, en render.
3. `blender -b -P exportar.py -- <rocketbox> <estudios> <personaje> <salida>`: cada personaje listo para el juego
   (piloto, piloto-chaleco, mecanico, ingeniero, rubia, canoso, camara).
4. `blender -b -P cosas.py -- <salida>`: `parrilla.glb`, las cosas de la casilla y de los boxes.
5. `node scripts/build-previa.mjs <salida>`: poda las animaciones, comprime las mallas y deja el paquete en
   `public/previa/`.

`manos.py` y `rb_anim.py` son ayudas que importan los demás (cómo cogen las cosas las manos y cómo se pasan las
animaciones de Rocketbox a cada personaje).
