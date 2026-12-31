# AV9 · Texturas: medidas, decisiones y contrato de tests

Propuesta del 27/12/2026, aprobada ese día («Sí, adelante») con las seis decisiones recomendadas y el contrato de 8 tests. Hecha en el juego el 31/12/2026 y dada por buena por el usuario en su iPhone 17 Pro el 31/12/2026 («Se ven bien»): el resultado está en [Cómo quedó](#cómo-quedó-31122026).

- Muestra: [index.html](index.html) (un solo archivo de 3,3 MB, se abre sin conexión). Son fotos de la escena 3D del juego, con la misma cámara antes y después: diez sitios en ordenador y seis en móvil.
- Capturas de la muestra, hoy a la izquierda y nuevas a la derecha: [frenada](capturas/frenada.jpg), [hierba](capturas/hierba.jpg), [garaje](capturas/garaje.jpg), [frenada en móvil](capturas/movil-frenada.jpg), [podio en móvil](capturas/podio-movil.jpg). La página, en [ordenador](capturas/pagina-escritorio.jpg) y en [móvil](capturas/pagina-movil.jpg).

## Qué se ve hoy

| Superficie | Hoy | Con AV9 |
|---|---|---|
| Asfalto | Grano fino, todo del mismo tono | Piedras de tonos distintos de cerca, y bolitas de goma a los lados de la trazada |
| Trazada | Una mancha oscura y suave | Franja engomada con vetas, que tapa y alisa la piedra |
| Frenadas | Vetas largas y seguidas | Marcas sueltas del ancho de una rueda, por pares o de una sola, sobre otras ya gastadas |
| Hierba y tierra | Rayas onduladas de cerca; casi sin tierra | Briznas y matas, alguna calva y el borde de la pista pelado |
| Hormigón | Manchas y juntas | Además, poros, grietas finas y chorretones |
| Boxes y garajes | Colores lisos en paredes, pilares y suelo | Resina con juntas y roces, paredes de panel, pilares de hormigón, pintura gastada en los cajones |
| Podio | Colores lisos | Suelo de chapa antideslizante, metal cepillado, lona en el cartel y monos con menos brillo |

**Dónde se nota y dónde no.** Se nota de cerca: hierba, garajes, asfalto a ras de suelo. En el plano lejano de la tele el cambio es pequeño, y en el podio, discreto.

## Medidas

| | Hoy | Con AV9 |
|---|---|---|
| Imágenes que descargar | 0 | 0 |
| Código comprimido | — | +6,5 KB, fuera del paquete principal, que no cambia |
| Memoria gráfica de estas texturas, móvil | 2 MB | 4 MB |
| Memoria gráfica de estas texturas, ordenador | 2 MB | 15 MB, con el doble de detalle |
| Peor momento en Mónaco, imitando un iPhone 17 Pro (aviso a 1.500 MB) | 873 MB | 964 MB |
| Dibujar un fotograma en ordenador (1920 × 1080, calidad alta) | 6–8,4 ms | 7–8,7 ms (de +0,3 a +1,3) |
| Dibujar un fotograma con tamaño y calidad de móvil, en este ordenador | 2,5–7,3 ms | 3,2–8 ms (de cerca, de +0,2 a +0,9; en el plano de la tele, de −0,1 a +1,5) |

- **La memoria del iPhone** es una sola pasada de cada versión. La diferencia de 91 MB no viene de las texturas: en ese momento ocupaban 239 MB con las nuevas y 240 con las de hoy. Viene de la memoria del programa, que sube y baja sola entre pasadas.
- **El tiempo de dibujo** se ha medido con una RTX 4060, en cuatro sitios de Monza y alternando las dos versiones. Varía casi 1 ms de una pasada a otra, así que vale como orden de magnitud: alrededor de un 10 % más en ordenador, donde hay 16,7 ms para ir a 60 imágenes por segundo, y hasta un 27 % más con tamaño de móvil. En un teléfono de verdad está sin medir, y es lo que más hay que vigilar.
- **La carga.** Hoy el juego se para algo más de medio segundo mientras calcula sus texturas. Las nuevas tardan 0,7 s con el tamaño de móvil y 2,7 s con el de ordenador (en este ordenador), así que se calcularían aparte, mientras se monta el circuito, sin parar la pantalla.
- La muestra las pinta con la tarjeta gráfica. El cálculo aparte está escrito y da los mismos valores medios, pero todavía no está conectado a la escena.

## Material Maker o por código

| | Por código, como el resto del juego | Material Maker |
|---|---|---|
| Descarga | +6,5 KB | 1,8 MB con el detalle de la muestra; 4,6 MB con el doble |
| Copia para jugar sin red | No la toca | Crece lo mismo, y cada cambio pide un nombre de archivo nuevo |
| Memoria gráfica | 4 MB en móvil y 15 en ordenador | La misma, con el mismo tamaño y empaquetado |
| Retocarlas | Lo hago yo en el código | Las puedes retocar tú, con una vista previa |
| Instalar | Nada | Un programa de 105 MB, solo en tu ordenador |
| Comprobarlas con tests | Sí, enteras | Solo el tamaño y el peso |
| Licencia | — | MIT |

El peso de Material Maker sale de guardar como imágenes estas mismas once texturas. El programa no se ha probado, porque hay que instalarlo.

**Conclusión:** por código. Se consigue lo que pide AV9 sin descargar imágenes, y el resultado se puede comprobar. Material Maker compensa si quieres diseñar tú las texturas a mano.

**Si prefieres probar Material Maker**, los pasos son tuyos:

1. Descarga la versión 1.8 para Windows (105 MB) de su [página oficial de GitHub](https://github.com/RodZill4/material-maker/releases) o de [itch.io](https://rodzilla.itch.io/material-maker).
2. Descomprime el archivo en una carpeta fuera del proyecto y abre `material_maker.exe`. Necesita una tarjeta gráfica con Vulkan, y la tuya lo tiene.
3. Dime dónde lo has dejado. Desde ahí puedo preparar los materiales y sacar las imágenes por [línea de comandos](https://rodzill4.github.io/material-maker/doc/command_line.html).

## Decisiones

La primera opción es la recomendada.

1. **Con qué se hacen.** Por código. Alternativa: Material Maker, con los pasos de arriba.
2. **Qué superficies.** Todas las de la muestra: pista, hierba y tierra, hormigón, boxes, garajes y podio. Alternativa: solo pista y entorno, y dejar boxes y podio como están.
3. **Cuánto detalle.** El doble que hoy en ordenador con calidad alta; el mismo que hoy en calidad media, que es la del móvil; y en calidad baja, todo como hoy. Alternativa: el cuádruple en ordenador, que ocupa unos 61 MB y apenas se vería a la distancia de las cámaras.
4. **Las frenadas.** Marcas sueltas, solo donde el juego calcula que se frena o se acelera, y siempre las mismas en cada circuito. Alternativa: dejar las vetas seguidas de hoy.
5. **La tierra.** Borde pelado y pocas calvas, más en los circuitos secos. Alternativa: hierba entera, sin tierra.
6. **Si un móvil de verdad va justo.** Se quita primero el detalle del suelo de cerca, solo en móvil. En ordenador no se baja nada. Alternativa: en móvil, solo hierba y garajes.

**Un riesgo que debes conocer.** Estas texturas se ven en los 23 circuitos y la muestra enseña tres. Al hacerlo, revisaría los 23 a ojo por tandas, sobre todo los de arena, los nocturnos y los urbanos, porque cada uno tiene sus tonos.

## Contrato de tests (8 tests)

Van en un módulo nuevo, `texturas-av9`.

1. **Las texturas.** Son once y las calcula el juego, sin imágenes nuevas en `public/`. Encajan al repetirse, sin costura: el salto en el borde no pasa del doble del salto normal entre puntos vecinos. Salen siempre iguales.
2. **Tamaño y memoria.** 512 puntos de lado en calidad alta, 256 en media y ninguna en baja. Como mucho, 16 MB en alta y 4,2 en media. Hay una sola copia, que se comparte entre circuitos, y la del programa se suelta después de subirla a la tarjeta.
3. **No paran la pantalla.** Se calculan fuera del hilo del juego. Si el navegador no puede, se hacen a trozos de 50 ms como mucho. La carrera empieza con ellas puestas.
4. **Cada superficie, la suya.** En los 23 circuitos, el asfalto, la hierba, la grava, la arena, el hormigón, los garajes y los cajones usan su textura. El podio también. En calidad baja, el suelo se dibuja con el mismo programa que hoy.
5. **Las frenadas.** En los 23 circuitos, las marcas están donde el juego calcula que se frena o se acelera, nunca en mitad de una recta. Quedan dentro de la pista, miden de 5 a 55 m de largo y de 15 a 50 cm de ancho, y son las mismas en cada carrera.
6. **Lluvia, noche y calidad.** Mojar la pista o hacerse de noche no prepara materiales nuevos, tampoco en garajes y cajones. Bajar la calidad en plena carrera no vuelve a calcular las texturas. Al cerrar la carrera o el podio no queda nada suelto en memoria.
7. **Lo demás no cambia.** Los coches, las liveries y los pianos usan los mismos materiales que hoy. El tono de cada circuito lo sigue poniendo su ficha: de media, la textura no aclara ni oscurece más de un 15 %. El motor de carrera no se toca.
8. **Peso.** El paquete principal sigue en 85 KB como mucho y los modelos en 3.686 KB. El código nuevo no pasa de 12 KB comprimidos ni trae librerías. El mundo sigue dentro de sus límites de dibujo (MC7).

Aparte de la suite, al acabar se mide y se anota: `npm run iphone:memoria` en Mónaco, por debajo de 1.500 MB, el tiempo por fotograma y el tamaño de la instalación.

Por lo leído hoy, ningún test acordado necesita cambiar.

## Cómo quedó (31/12/2026)

Las once texturas están en el juego, en los 23 circuitos, los garajes, los cajones y el podio. [Nueve sitios con el resultado](capturas/circuitos-final.jpg).

**Lo que cambia respecto a la muestra**

- **El asfalto es algo menos claro.** El de la muestra subía entre un 25 y un 36 % el tono del circuito, y el contrato permite un 15 %. Ahora sube un 9 % como mucho.
- **El suelo de los garajes** pasa de casi blanco a gris, como en la muestra.
- **Lusail.** El césped artificial salía con ondas de arena. Ahora tiene su propia textura, de hebra corta.
- **Barcelona y Zandvoort** se quedaban sin marcas en las salidas de curva. Ya las tienen.

**Medidas**

| | Antes | Con AV9 |
|---|---|---|
| Imágenes que descargar | 0 | 0 |
| Código de todo el juego, comprimido | 7.108,6 KB | 7.119,2 KB |
| Paquete principal (límite, 85 KB) | 85,0 KB | 85,0 KB |
| Peor momento en Mónaco, imitando un iPhone 17 Pro (aviso a 1.500 MB) | 873 MB | 946 MB |
| Dibujar un fotograma en ordenador (1920 × 1080, calidad alta) | 3,7–5,7 ms | 3,9–5,9 ms (de +0,04 a +0,20) |
| Dibujar un fotograma con tamaño y calidad de móvil, en este ordenador | 1,1–4,8 ms | 1,2–5,0 ms (de −0,03 a +0,21) |
| Cargar Monza en el banco de pruebas, calidad alta | 9,2 s | 10,7 s |
| Cargar Monza en el banco de pruebas, calidad de móvil | 8,8 s | 9,5 s |

- La memoria y la carga son una sola pasada de cada versión. La memoria del programa sube y baja sola unos 90 MB entre pasadas.
- El tiempo de dibujo se ha medido con una RTX 4060, en cuatro sitios de Monza y alternando las dos versiones. Las cifras son más bajas que las de la propuesta en las dos versiones, porque se midieron otro día: compara solo dentro de cada tabla.
- En el juego compilado, las texturas se calculan aparte y tardan 1,8 s, mientras se monta el circuito.

**Tests**

- El contrato va en dos módulos en vez de uno, para que quepa en los dos minutos del lanzador: `texturas-av9` (28 comprobaciones) y `texturas-circuitos-av9` (10, con los 23 circuitos). Las dos, sin fallos.
- Los módulos vecinos pasan: podio, calidad, memoria, carga, previa, suelo y choques.
- **`mundo-mc1`** no cabía en el límite de tiempo del lanzador, y en `main` ya le pasaba. Desde el 31/12/2026 va repartido en siete módulos, que sí caben.
- **`budget-pf8` y `offline-of1`** fallan solo donde compilan el juego: en la carpeta principal falta instalar `react-colorful`. El peso se ha medido aparte.

## Fuera de esta tarea

- **Las líneas pintadas de los cajones** siguen con el borde borroso de cerca, y el nombre del equipo se ve algo deformado. Es el dibujo de cada cajón, no la textura del suelo.
- **Pianos y escapatorias:** no los elegiste para AV9.

- **Vistos al revisar, ya estaban antes:** en Monza, la cámara de tele enseña una fachada durante la vuelta de formación; en Interlagos asoma una franja de hierba a la entrada de un garaje.

## Sin comprobar

- **Cifras en un teléfono de verdad.** El usuario la ha probado en el suyo, pero allí no se han medido ni la fluidez ni la memoria.
- **La lluvia, a ojo,** en todos los circuitos. Se ha mirado en Monza; en el resto lo cubren los tests.

Fuentes: [versiones de Material Maker](https://github.com/RodZill4/material-maker/releases) · [descarga en itch.io](https://rodzilla.itch.io/material-maker) · [línea de comandos](https://rodzill4.github.io/material-maker/doc/command_line.html) · [exportación en Material Maker 1.5, Digital Production](https://digitalproduction.com/2026/01/26/material-maker-1-5-adds-dds-fbx-cli-10-new-nodes.md) · [bolitas de goma, F1-Fansite](https://www.f1-fansite.com/glossary/marbles/) · [trazada engomada, F1 Oversteer](https://www.f1oversteer.com/news/what-the-racing-line-is-in-f1-and-why-drivers-try-to-avoid-it-in-the-wet/)
