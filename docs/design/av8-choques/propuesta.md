# AV8 · Choques con trozos: medidas, decisiones y contrato de tests

Propuesta del 26/12/2026, aprobada ese día («Si») con las siete decisiones recomendadas y el contrato de tests.

- Maqueta: [index.html](index.html) (un solo archivo de 12,3 MB, se abre sin conexión). Usa los circuitos y los coches 3D del juego.
- Capturas: [golpe contra el muro](capturas/muro-golpe.jpg), [coche parado](capturas/muro-parado.jpg), [grava](capturas/grava.jpg), [salida de pista](capturas/salida.jpg), [toque](capturas/toque.jpg), [como hoy](capturas/hoy.jpg), [página en ordenador](capturas/pagina-escritorio.jpg) y [en móvil](capturas/pagina-movil.jpg).

## Qué se ve hoy

| Momento | Hoy | Con AV8 |
|---|---|---|
| Accidente | El coche frena rodando por el borde, se para y se queda ahí toda la carrera (corregido el 26/12/2026: la primera versión decía que desaparecía). No toca nada | Se va contra el muro, los neumáticos o la grava que hay pintados en ese punto, pierde el alerón y suelta trozos |
| Salida de pista | Rueda despacio por el borde, sin salirse | Se sale por la escapatoria, con humo, polvo o piedras según el suelo, y vuelve |
| Toque en la salida | No se ve nada | Saltan placas del alerón y los dos siguen |
| Cámara | No reacciona al accidente | Una toma de televisión desde el otro lado de la pista |

El juego calcula cerca de un accidente por carrera de media (0,98; de 0,12 en Hungaroring a 3,29 en Yeda) y alrededor de un toque en la primera curva. Casi siempre pasan fuera de cámara: sin una toma propia, casi no se verían.

## Medidas

| | Cálculo propio | Rapier | Preparado en Blender con Physika |
|---|---|---|---|
| Peso añadido, comprimido | 8,3 KB (cálculo y dibujo) | de 520 a 735 KB, según cómo se empaquete, más el dibujo | unos 20 KB por accidente (estimado) |
| Calcular un choque de 36–48 trozos | 48–60 ms | 75–81 ms, y 18 ms de arranque | nada: ya viene hecho |
| Se adapta al muro, la grava y la cuesta de cada sitio | Sí | Sí | No: siempre es la misma caída |
| Dónde acaban los trozos | — | A 1 o 2 m del cálculo propio en Bakú; hasta 6 m en Monza | — |
| Trozos que atraviesan el suelo | 0 | 0 | — |
| Los trozos chocan entre sí | No | Sí, si se quiere (98–181 ms) | Sí |
| Licencia | — | Apache 2.0 | MIT o Apache; el complemento, GPL |

- Las dos columnas de cálculo mueven los mismos trozos con las mismas velocidades (Bakú y Monza, mediana de 7 repeticiones en un solo proceso, `scratch/av8/compara.mjs`).
- Rapier pesa entre seis y nueve veces el paquete principal entero (85 KB). Se cargaría aparte, solo en la carrera. Se ha medido la versión 0.12, que ya estaba en la carpeta de módulos; la actual es la 0.21.
- La maqueta va a 60 fotogramas por segundo con el choque y sin él, en este ordenador (RTX 4060) y en calidad alta.
- Physika no se ha probado: hay que instalarlo. Sus cifras salen de su documentación y de una cuenta.

**Conclusión:** Rapier no compensa. A simple vista se ve igual (la maqueta deja cambiar de uno a otro) y pesa entre 60 y 90 veces más. Lo único que da de más es que los trozos choquen entre sí, y eso no se aprecia en un accidente de tres segundos.

## Decisiones

La primera opción es la recomendada.

1. **Con qué se calcula.** Cálculo propio, sin librería. Alternativas: Rapier, o choques preparados en Blender.
2. **Qué hace el coche.** Se dibuja yéndose de verdad al muro o a la grava de ese punto. El motor y el mapa siguen igual, así que en el mapa el punto se para en el borde, como hoy. Alternativa: el coche hace lo de hoy y solo se añaden trozos.
3. **Qué se rompe.** Se suelta el alerón delantero, saltan placas de carbono y la rueda golpeada se dobla sin salir volando, porque en un Fórmula 1 van atadas. Alternativa: solo placas.
4. **Qué momentos.** Accidentes, salidas de pista y toques de la primera curva. Las averías siguen como hoy. Alternativa: solo accidentes.
5. **Toma de televisión.** Unos 5 s para cada accidente, a ×1 y ×2 y con la cámara de televisión, con «Saltar» y «Toma de los accidentes: Sí / No» en Ajustes. Los avisos de abandono y el dado salen al acabar. Las salidas y los toques no cortan la cámara: se ven si ya estás mirando. Alternativas: solo los accidentes de tus coches, o sin toma.
6. **Cuánto se queda.** El coche y los trozos siguen ahí hasta que se retira la bandera de ese accidente. Alternativa: se quedan toda la carrera, como hoy el coche (corregido el 26/12/2026: aquí decía que hoy desaparece a los 15–25 s, y no es así).
7. **Sonido.** Golpe, arrastre y grava hechos por el juego, como los fuegos, y con el ajuste de sonido de siempre. Alternativa: sin sonido.

**Un riesgo que debes conocer.** La carrera no se para durante la toma. El dado saldría hasta 5 s más tarde, y su premio vale para la siguiente parada. Para no perderlo, si el coche premiado entra en boxes durante la toma, esta se corta y sale el dado. El muro y las órdenes funcionan todo el tiempo.

## Ampliación del 26/12/2026: que no sean siempre iguales

El usuario pasa un vídeo de ejemplo («para que veas cómo se deforma el coche en choques») y pide más referencias, para que las salidas dependan de las condiciones y de la curva. Aprobado ese día («Sí, los seis»), con el octavo test y el límite de peso de los choques en 24 KB en vez de 15.

Lo que enseña el vídeo (animación, un coche con neumáticos de seco en mojado): se cruza durante un segundo, toca primero con la trasera, eso le mete el morro en los neumáticos, la barrera cede medio metro y el morro se queda dentro. El alerón se parte en dos y cae allí mismo, la rueda del golpe se va hacia atrás, y quedan un panel del fondo y muchos trocitos a pocos metros.

| Tipo | Cuándo | Qué hace | Casos reales |
| --- | --- | --- | --- |
| Recto | Frenada fuerte | Bloquea, sigue recto y da de morro | Hamilton en Imola 2021, Bottas en México 2026 |
| Cruzado | Curva media, o frenada con agua | Se cruza, toca con la trasera y clava el morro | El vídeo; Sainz en Interlagos 2024 |
| Trompo | Curva rápida | Gira y da de espaldas o de lado | Hartley en Barcelona 2018, Ralf Schumacher en Montreal 1999 |
| Latigazo | Salida de curva, o recta en seco | Pisa el piano o la hierba y cruza la pista hasta el muro de dentro | Russell en Singapur 2026, Bearman en Japón 2026 |
| Aquaplaning | Recta con agua | Da varias vueltas casi sin frenar | Albon en Interlagos 2024 |
| Roce | Urbano | Roza el muro de dentro, rompe la dirección y sigue recto hasta el de fuera | Stroll en Yeda |

- **Cómo acaba:** lo que ya decide la carrera (contra el muro, atrapado en la grava, en la hierba o en la escapatoria), si ese suelo está pintado allí.
- **Qué se deforma:** la chapa se abolla donde da, según la fuerza; la célula del piloto, no. Los neumáticos y los bloques TecPro golpeados se hunden; el hormigón y el guardarraíl, no. Al retirarse el coche, todo vuelve a su sitio.
- **Salidas sin abandono:** recto en la frenada, dos ruedas por fuera al acelerar y culebreo con agua.

Fuentes: [Wall of Champions, Formula1.com](https://www.formula1.com/en/latest/article/watch-11-infamous-crashes-at-canadas-wall-of-champions.mhn0IfGSTw6loqIMWyv1s) · [accidentes de 2026, RacingNews365](https://racingnews365.com/the-five-hardest-crashes-of-2026-including-verstappen) · [Hartley, DailyMGP](https://dailymgp.com/hartley-2cm-error-caused-probably-my-biggest-crash/) · [Stroll en Yeda, Formula1.com](https://www.formula1.com/en/latest/article/watch-stroll-crashes-out-of-the-saudi-arabian-grand-prix-after-clipping-wall.7ukadZwv3LOCLucxJ5XQPA) · [Hamilton en Imola, PlanetF1](https://www.planetf1.com/news/lewis-hamilton-martin-brundle-imola) · [Albon en Interlagos, RacingNews365](https://racingnews365.com/albon-out-of-brazilian-gp-after-massive-qualifying-crash) · [Russell en Singapur, Autosport](https://www.autosport.com/f1/news/f1-singapore-gp-verstappen-wins-wet-sprint-after-russell-crash/10863787/) · [barreras TecPro, RaceFans](https://www.racefans.net/2020/09/30/f1-drivers-impressed-by-tecpro-but-concerned-over-fire-in-huge-f2-crash/)

## Contrato de tests (8 tests)

Van en cuatro módulos, por lo que tarda levantar los 23 circuitos: `choques-av8` (1, 4, 5, 6 y 7), `choques-sitios-av8` (2), `choques-trozos-av8` (3) y `choques-variedad-av8` (8).

Desde el 31/12/2026, el 2 y el 3 van en tres partes, cada una con un tercio de los circuitos, para caber en el límite del lanzador: `choques-sitios-av8`, `-2-` y `-3-`, y `choques-trozos-av8`, `-2-` y `-3-`. Se comprueba lo mismo; los mínimos de todo el conjunto (277 accidentes, 160 con golpe y 3.000 trozos) se reparten en proporción.

1. **La carrera no cambia.** Con la misma semilla, una carrera con choques dibujados y otra sin ellos dan el mismo resultado, los mismos tiempos y las mismas banderas. El cálculo no usa el azar del motor ni escribe en él. Las partidas guardadas y las salas no cambian.
2. **Se va a lo que hay de verdad.** En los 23 circuitos, y en puntos de toda la vuelta, el coche choca con la barrera pintada o frena en la grava, la hierba o el asfalto pintados. Nunca atraviesa una barrera ni se hunde, y acaba parado fuera de la trazada: ningún coche lo atraviesa.
3. **Los trozos.** Salen del golpe y del lado de la pista, no atraviesan el suelo ni el muro, y acaban quietos a menos de 60 m. El alerón que se suelta es el del coche y deja de verse en él. La rueda doblada no se separa. Mismo accidente, misma imagen.
4. **Qué momentos.** Accidente, salida y toque tienen cada uno lo suyo; una avería no suelta trozos. En la salida y el toque, el coche vuelve a su sitio sin saltos.
5. **La toma.** Sale una vez por accidente, solo a ×1 y ×2 y con la cámara de televisión, y dura 6 s como mucho. «Saltar» se ve desde el principio, mide 44 px o más y funciona con Escape. Los avisos y el dado esperan; si el coche premiado entra en boxes, la toma se corta. El muro sigue usable. Si hay dos accidentes a la vez, sale uno. No sale en la última vuelta del líder, para no pisar la llegada, ni con el ajuste apagado.
6. **Equipos modestos, movimiento reducido y sonido.** En calidad baja hay menos trozos y nada de polvo. Con «reducir movimiento» no hay toma: el coche aparece ya parado. En 2D todo sigue como hoy. Sin sonido no se crea audio. Al cambiar de circuito o de calidad no queda nada suelto en memoria.
7. **Peso y fluidez.** Va en su propio trozo, sin librerías nuevas y con 24 KB comprimidos como mucho (15 hasta la ampliación). El paquete principal sigue en 85 KB como mucho y los modelos no cambian. El cálculo se reparte y no para la imagen más de 50 ms. La instalación se mide y se anota.

Por lo leído hoy, ningún test acordado necesita cambiar. `fuegos-av6` comprueba cómo esperan los avisos al dado y a los fuegos, y esa parte se amplía sin tocarla.
8. **Variedad y deformación.** El tipo de accidente sale de la curva, del agua y de si es urbano; los seis aparecen y ninguno pasa de la mitad. En el mismo sitio no sale siempre igual. Atrapado en la grava acaba en la grava, si la hay. La chapa se abolla solo cerca del golpe y nunca la célula del piloto; los neumáticos golpeados se hunden; al acabar, coche y barrera vuelven a estar enteros. Las salidas sin abandono tienen al menos tres formas.

## Cómo quedó (26/12/2026)

- **En el juego.** Visto en Mónaco en ordenador, y en Mónaco y Spa imitando un móvil, con una copia de prueba que provoca accidentes a hora fija.
- **La toma empieza en la pérdida de control.** Mientras se calcula el choque (de 0,1 a 1 s), la carrera ya corre y se perdía el golpe. Ahora la toma cuenta el accidente desde el principio, a velocidad real.
- **La cámara se queda del lado de la pista,** nunca detrás de una valla, y al final abre el plano hasta los trozos que quedan a menos de 17 m.
- **Memoria en el móvil.** Cada golpe guardaba una copia entera de la carrocería: en Mónaco, imitando un iPhone, el choque añadía unos 150 MB. Ahora hay una sola copia y se anotan los vértices que mueve cada golpe: añade unos 50 MB y se ve igual. Junto con el arreglo de memoria del iPhone (PR 59), Mónaco con un choque llega a 772 MB; iOS cierra la página hacia los 2.048.
- **Una toma por accidente, también con el aviso abierto** (27/12/2026). Con el coche ya retirado y su aviso de abandono en pantalla, la toma se volvía a pedir cada 2,5 s: el siguiente accidente se quedaba sin la suya y el aviso parpadeaba. Arreglado, con su comprobación en `choques-av8`.
- **Ningún muro parte el coche** (27/12/2026). Un muro mide 30 cm de grueso: su punta podía acabar clavada en el coche (hasta 1,2 m en Mónaco), porque solo se miraban las esquinas del coche. Ahora esos recorridos se descartan. Lo comprueba `choques-sitios-av8` en los 23 circuitos y en los tres peores casos de Mónaco. El código de los choques pesa 23,9 KB de los 24.
- **Las salas.** Al que entra en una sala no le llega nada nuevo: ve los accidentes, pero no las salidas de pista ni los toques.

## Sin comprobar

- **Un teléfono de verdad,** con choques.
- **El sonido,** de oído. Los tests comprueban cuándo suena y que se suelta, no cómo suena.
- **Todos los circuitos, a ojo.** El cálculo se comprueba en los 23; con la vista, en los de arriba y en los de la maqueta.
