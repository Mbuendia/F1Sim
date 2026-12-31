# El mundo de cada circuito (propuesta, 24/12/2026)

La opción 2 de la muestra, en los 23 circuitos y dentro del juego. Lo común es la calidad (luz, materiales, sombras, público, vallas); lo que se ve es distinto en cada uno. No cambian los menús, los coches, las liveries ni la carrera.

## Qué tendrá de especial cada circuito

«Mapa» quiere decir que el sitio está en los datos de OpenStreetMap que ya tenemos. «Foto» quiere decir que hay que comprobar su forma con fotos públicas antes de hacerlo.

| Circuito | Lo que lo hace único | Boxes | Suelo, plantas y luz | Coche tapado en TV, hoy |
|---|---|---|---|---|
| Mónaco | Casino, puerto con yates, horquilla, túnel, Piscina (mapa) | Garajes mirando al puerto, espalda a la recta | Piedra clara, pinos y palmeras contados, sol de costa | 71,9 % |
| Singapur | Marina Bay Sands, noria, Esplanade, ayuntamiento antiguo (mapa) | Bajos, con luz blanca de focos | Ciudad de noche, reflejos en la bahía, aire húmedo | 30,0 % |
| Bakú | Torre de la Doncella y muralla, Casa de Gobierno, Flame Towers, paseo del Caspio (mapa) | Montados en la avenida, de quita y pon | Piedra arenisca, adoquín en la ciudad vieja, viento y sol bajo | 53,3 % |
| Yeda | Mezquita flotante, paseo marítimo, mar Rojo (mapa pobre: foto) | Largo, blanco, junto al mar | Noche, palmeras iluminadas, muros con luces de colores | 34,3 % |
| Las Vegas | La Esfera, hoteles del Strip, torre Eiffel, fuentes (mapa) | Edificio con la cubierta de pantallas | Noche de neón, asfalto con reflejos de color | 23,2 % |
| Melbourne | Lago de Albert Park, perfil de la ciudad, centro acuático (mapa) | Bajos, entre árboles | Parque con hojas de otoño, luz de media tarde | 21,6 % |
| Zandvoort | Dunas, playa y mar del Norte, dos curvas peraltadas (mapa) | Pequeños, encajados tras la duna | Arena y hierba seca, cielo lechoso, público naranja | 16,9 % |
| México | Foro Sol, Palacio de los Deportes, metro elevado (mapa) | Largos, con el podio en el estadio | Árboles verdes de la Ciudad Deportiva (la jacaranda florece en marzo y se corre a finales de octubre), papel picado y cempasúchil del Día de Muertos, luz de altura con bruma de ciudad | 13,5 % |
| Austin | Torre de observación, subida a la curva 1, franjas de estrellas (mapa y foto) | Piedra caliza y chapa | Hierba amarilla, encinas, cielo muy ancho | 13,0 % |
| Montreal | Biosfera, canal olímpico, casino, puente y ciudad al fondo (mapa) | Acristalados, junto al canal | Isla con arces, río a los dos lados | 12,4 % |
| Barcelona | Tribuna principal, naves del Vallès, Montseny al fondo (mapa y foto) | Clásicos, con la torre de control | Pinos, tierra rojiza, sol fuerte | 12,4 % |
| Yas Marina | Hotel sobre la pista, puerto deportivo, túnel de boxes, Ferrari World (mapa y foto) | Curvos, con toldos | Atardecer que acaba en noche, arena clara | 11,7 % |
| Monza | Peralte antiguo, Lesmo, Ascari, tribunas viejas (mapa) | Con el podio volado sobre la recta | Bosque cerrado de robles, sombras largas en la pista | 10,7 % |
| Suzuka | Noria, montaña rusa, cruce en ocho (mapa) | Blancos, con torre | Cerezos en flor, colinas, casas de tejado japonés | 7,9 % |
| Miami | Estadio, puerto de pega con barcos, autopista elevada (mapa y foto) | Pegados al estadio | Palmeras, escapatorias turquesa y rosa, nubes de tormenta | 7,7 % |
| Interlagos | S de Senna, lago, barrios de casas de ladrillo, torres (mapa) | Estrechos, pegados a la subida | Verde intenso, tierra roja, cielo cambiante | 7,0 % |
| Spa | Raidillon, La Source y su hotel, boxes de resistencia, Kemmel (mapa) | Los de la F1 y, abajo, los antiguos | Abetos altos, niebla en el valle, asfalto oscuro | 6,3 % |
| Hungaroring | Valle con forma de cuenco, tribunas en ladera (mapa y foto) | Los nuevos, acristalados (foto) | Hierba quemada de verano, acacias, calor en el aire | 5,9 % |
| Bahréin | Torre de Sakhir, tribunas con toldos de jaima (mapa) | Con cubiertas de lona | Desierto de roca y arena, palmeras regadas, focos | 5,2 % |
| Shanghái | Alas sobre la recta, tribunas de hoja de loto, pabellones en el lago (mapa) | Bajo las alas | Marisma, canales, cielo blanquecino | 5,1 % |
| Silverstone | El ala, Copse, Stowe, hotel sobre la recta, antiguo aeródromo (mapa) | El ala, con su cubierta afilada | Llanura de hierba, nubes rápidas, pistas de avión viejas | 4,7 % |
| Lusail | Cubierta geométrica nueva, perfil de la ciudad (mapa pobre: foto) | Con esa cubierta | Desierto llano, césped artificial junto a la pista, focos | 3,3 % |
| Spielberg | El toro, montañas de Estiria, tribuna Steiermark (mapa) | Modernos, de madera y acero | Prados segados a franjas, abetos, sombras de nube | 1,4 % |

## Fallos de hoy que se arreglan de paso

- **Cámaras de televisión:** 20 de los 23 circuitos tapan el coche más del 5 % de la vuelta.
- **Boxes de Mónaco:** el edificio está en el lado contrario y un guardarraíl cruza el carril.
- **Algo cruza el carril de boxes** también en Singapur (a 645 m), Hungaroring (la pasarela, a 735 m) y Yas Marina (a 678 y 711 m; falta ver si es el propio túnel).
- **Todos los edificios de boxes son el mismo**, menos el de Shanghái, y el horizonte está vacío en casi todos.
- **Lluvia:** los materiales mojados se preparan al empezar a llover y paran la imagen. Se preparan antes.

## Contrato de pruebas

En `tests/modules/mundo-mc1.mjs`, escrito y en rojo porque el mundo nuevo aún no está en el juego:

1. **Carácter propio:** ningún edificio de boxes repetido, dos circuitos comparten como mucho la mitad de los rasgos, y al menos tres sitios reconocibles con fuente pública.
2. **Nada estorba:** nada sobre la pista ni los boxes. En ciudad, sin tierra ni césped junto a la pista, salvo jardines de verdad.
3. **Televisión:** el coche, tapado como mucho el 5 % de la vuelta en cada circuito.
4. **Boxes:** carril libre de punta a punta, garajes mirando al carril, y entrada y salida señaladas y a la vista.
5. **Paradas:** sitio libre en cada cajón. Las pruebas de paradas que ya existen siguen en verde sin tocarlas.
6. **Lluvia:** mojar la pista no prepara materiales nuevos.
7. **Coste:** límites por nivel de calidad, y cada circuito descarga solo lo suyo.

## Dos cosas acordadas antes que chocan

- **`monaco-detail-cr4`, prueba CR4-D.6:** exige el edificio de boxes de Mónaco más allá del carril, en el lado del puerto. Con los garajes mirando al puerto queda entre la recta y el carril.
- **`presupuesto.json`, 250 llamadas de dibujo por circuito:** la muestra gasta 763 en Mónaco y 679 en Singapur. Juntando piezas se puede bajar mucho, pero no hasta 250 en calidad alta. Se propone 450 en alta, y dejar 250 en media y baja.

## Tanda 1 (24/12/2026): base común, Mónaco y Marina Bay

- Todo vive en `src/scene3d/world/` y solo se enciende en los circuitos de `WORLD_IDS` (`data.ts`); los otros 21 se ven como antes.
- Cámaras de televisión buscadas para cada circuito (`tvCameras.json`) y dos dentro del túnel de Mónaco. El coche queda tapado el 0 % de la vuelta en Mónaco y el 0,2 % en Marina Bay. Ninguna copa se planta entre una cámara y su tramo (se mide la copa dibujada, no la del tronco).
- Pasos bajo la pista: rampas con pretil y escaleras con marquesina (`underpasses.ts`). En el campo se quedaron los montículos con su boca hasta la tanda 3, que los cambió por lo mismo.
- De noche, los focos dan 3,4 veces lo de antes en la pista, y también en los cajones pintados y en los mecánicos. El programa de los mecánicos se prepara al entrar el primer coche en boxes: sin eso, tirón de 0,4 s.
- Fluidez en carrera (RTX 4060, calidad alta, 1600 × 900): 57 fps, igual que antes. Memoria tras limpiar: 207–231 MB (antes 70–73). La carga tarda unos 5 s más.
- `mundo-mc1`: 16 bien y 4 en rojo, solo por los 21 circuitos que faltan.

## Tanda 2 (24/12/2026): Bakú, Yeda, Las Vegas, Melbourne y Zandvoort

La tanda 1 quedó aprobada el 24/12/2026. En esta, cada circuito tiene su archivo en `src/scene3d/world/`:

- **Bakú** (`baku.ts`): muralla de la Ciudad Vieja pegada a la pista, Torre de la Doncella, Torres de Fuego (de noche, con llamas), Casa del Gobierno detrás de boxes, Museo de la Alfombra, hotel de la media luna, torre de televisión y paseo marítimo con parterres.
- **Yeda** (`jeddah.ts`): mezquita sobre el agua, fuente del rey Fahd, laguna con yates, jaimas del paseo y palmeras datileras.
- **Las Vegas** (`lasVegas.ts`): torre Eiffel, fuentes, noria, campanile, arco, monorraíl, pirámide con su haz de luz, pantallas y rótulos con palabras genéricas (ninguna marca), y la sierra al fondo. La Esfera es la que ya tenía el juego.
- **Melbourne** (`melbourne.ts`): lago con veleros, embarcaderos y cisnes negros, el centro al fondo, el Santuario del Recuerdo y árboles de otoño (la carrera es en marzo).
- **Zandvoort** (`zandvoort.ts`): dunas con barrón, playa con sus pabellones, parque eólico en el mar, gradas naranjas, torre de agua, iglesia y pueblo.

Decisiones comunes:

- Mar hasta el horizonte, llanura y sierras lejanas (`coast.ts`); barrios de relleno donde el mapa no trae casas (`districts.ts`); guardarraíl de tres ondas en los circuitos de parque (`fences.ts`).
- El carril de boxes lleva siempre su asfalto: el pavimento de la calle ya no lo pisa.
- Cámaras de televisión buscadas para cada uno (`tvCameras.json`). La medida de antes solo contaba edificios; ahora se pinta el coche de un color plano en cada punto de la vuelta y se cuentan sus píxeles (`scratch/aaa/t-mira.js`), así que también cuentan pretiles, vallas, cuestas y gradas. Con esa medida, el coche quedaba tapado el 4,8 % de la vuelta en Mónaco, el 4 % en Marina Bay y el 3,8 % en Zandvoort. Cada cámara lleva ahora sus tramos ciegos (`tvBlind.json`, se generan con `t-ciegas.js`) y la realización corta a otra que sí lo ve: 0,6 % en Mónaco, 1 % en Marina Bay y 0 % en los otros cinco. Una cámara nueva en Las Vegas y dos en Marina Bay, donde no llegaba ninguna. Si cambian el mundo o las cámaras de un circuito, hay que volver a medir.
- La medida de las cámaras cuenta también lo que estorba delante (`ojo.js`, «estorbo»): si lo que hay entre la cámara y un tercio del camino al coche llena más del 28 % de la imagen o del 10 % del centro, el plano cuenta como malo aunque el coche se vea. `tvBlind.json` guarda [de, a, coste en metros]: 400 si está tapado (o la cámara queda a más de 330 m y no se ha medido) y 150 si el plano es feo. Medido a siete ritmos (`t-ritmos.js`), el coche queda tapado: Mónaco y Marina Bay 0,8 %, Yeda 0,4 %, Bakú y Melbourne 0,2 %, Las Vegas y Zandvoort 0 %. Cámaras: Marina Bay 32, Yeda y Las Vegas 30, Melbourne 26, Bakú 25, Zandvoort 20, Mónaco 17.
- El realizador de esta tanda cortaba siempre a la cámara más cercana que viera el coche. Cambió en la tanda 3: ver «La televisión, como en la televisión».
- La tele gira al paso de la carrera (`director3d.ts`): el juego corre a 2,2 s de carrera por segundo en ×1, 5 en ×2, 10 en ×4 y 20 en ×8, y con el reloj de quien mira el coche que pasaba cerca se salía del cuadro. Vale para los 23 circuitos.
- Ni postes de farola a menos de 18 m de una cámara de televisión (su luz se queda) ni puestos de comisarios a menos de 28 (`clearOfTv`, en `replaced.ts`): solo en los circuitos con su mundo. La escalera de un paso subterráneo que queda a menos de 28 m de una cámara va sin marquesina (`underpasses.ts`).
- Los árboles a más de 110 m de la pista van en su versión simple y en grupos grandes; en media y baja, todos.
- Los cuerpos sólidos que se apuntan son los que están a menos de 240 m de la pista o de boxes: más lejos no pueden pisarla ni taparla (el plano más largo de cámara mide 259 m).
- Todo lo que sale después de cargar se prepara durante la carga, también para el reflejo del suelo mojado y para las sombras: coches de cerca y ligeros con sus pegatinas, mecánicos y coche de seguridad (`worldLook.compile`, `shades`). Sin eso la imagen se paraba 1–2 s en la salida y 0,9 s al salir el coche de seguridad. Peor caso medido en carrera, con la tarjeta en frío y bajando de calidad: 0,14 s.
- La colocación de piezas (`kitPlacement.ts`) tarda menos de la mitad (130 → 51 s para los 23 circuitos en las tres calidades) y da exactamente el mismo resultado.

Prueba `mundo-mc1`: los siete circuitos hechos cumplen todo; en rojo siguen solo los 16 que faltan. Pasada entera supera los 2 minutos que da el corredor a un módulo suelto, así que se ha corrido por bloques, sin cambiarla (`scratch/aaa/mc1-reloj.mjs`).


## Tanda 3 (25/12/2026): México, Austin, Montreal, Barcelona y Yas Marina

La tanda 2 quedó aprobada el 25/12/2026. Cada circuito, en su archivo de `src/scene3d/world/`:

- **México** (`mexico.ts`): cúpula de cobre del Palacio de los Deportes, estadio de béisbol con su cubierta en tridente (el circuito lo cruza), metro naranja por su viaducto, papel picado y cempasúchil del Día de Muertos, y los dos volcanes nevados al sureste.
- **Austin** (`austin.ts`): torre de 77 m con sus tubos rojos sobre el escenario, lomas de hierba seca con encinas, campas de camionetas y tiendas, banderas y el centro de la ciudad a lo lejos.
- **Montreal** (`montreal.ts`): la isla en el San Lorenzo, la Biosfera, el casino, el canal olímpico con sus boyas, el puente Jacques-Cartier, Habitat 67, el Mont Royal con su cruz y el Muro de los Campeones.
- **Barcelona** (`barcelona.ts`): torre de control, azotea nueva del paddock, pinares sobre lomas rojizas, polígonos y las sierras reales (Montserrat, Montseny y Tibidabo).
- **Yas Marina** (`yasMarina.ts`): el hotel a caballo de la pista, el puerto deportivo lleno, el techo rojo del parque, la moneda de Aldar en la otra orilla y el desierto al anochecer.

### La televisión, como en la televisión (los 23 circuitos)

Se cortaba siempre a la cámara más cercana: de 12 a 29 cortes por vuelta. Ahora `tvPlan.ts` escribe el guion de la vuelta entera, y el realizador (`TvDirector`, en `cameras.ts`) lo sigue:

- Un plano dura entre cuatro y siete segundos de quien mira; ninguno, menos de 3 (`TV_MIN_REAL_SEC`), salvo que la cámara pierda el coche.
- Al final de las rectas la cámara ve venir el coche de cara, con teleobjetivo, hasta a 520 m (`TV_FRONT_M`). De lado, hasta 300 (`TV_LOST_M`).
- Donde ninguna fija aguanta, sigue el helicóptero, que nunca gira con el coche. Cuesta 2,4 veces lo que una fija: con 1,6 se llevaba hasta el 48 % de la vuelta. Con el juego acelerado casi todo es suyo.
- `tvCameras.json` guarda también qué tramos enseña cada cámara, y ningún árbol, edificio ni grada se planta en medio (`tvSight`, `sightTest`).
- `tvBlind.json` guarda lo que cada cámara no ve, medido pintando el coche en cada punto. El estorbo cuenta solo los 40 m más cercanos y no la parte de abajo del cuadro: antes contaba el propio suelo en los planos largos.

### Las siete mejoras de la captura

| Mejora | Antes | Ahora | Calidades |
| --- | --- | --- | --- |
| Normal map | solo en fachadas | suelo, hormigón y chapa (`surfaceMaps.ts`: seis relieves hechos por código, sin descargar nada) | alta y media |
| Roughness map | solo en fachadas | en la misma textura que el relieve | alta y media |
| Soft shadows | filtro corto, borde duro | 12 muestras y penumbra que se abre con la distancia (`softShadows.ts`) | donde ya había sombras |
| Ambient occlusion | no había | alcance de 3 m, a media resolución (`finish.ts`) | alta |
| Volumetric light | no había | haces de farola de noche y calima hacia el sol de día | alta |
| Emissive bloom | solo de noche | de noche y en los brillos fuertes de día | alta |
| ACES tone mapping | solo en el podio | en los 23 circuitos (`develop.ts`), con la luz media que ya estaba aprobada | todas |

- `Finish` sustituye al `EffectComposer`: una sola pasada final con todo.
- El cielo y la niebla se pintan ya revelados; `undevelop` los devuelve a luz de escena para que ACES no los cambie de color.
- La oclusión a media resolución dejaba rayas oscuras en el asfalto: se corrigió leyendo a medio píxel (`aqui`).

### Corregido al mirar la tanda 3

- El suelo de los cajones se manchaba con rectángulos y parecía tarima: ahora son rodadas finas y manchas redondas. Entre tramo y tramo quedaba un corte de hasta un metro (`pitSide.ts`).
- Las paredes de los garajes y sus pilares estaban en el mismo plano y salían dientes de sierra; delante de los garajes había hierba y ahora hay solera (`bigParts.ts`).
- En Austin la ladera asomaba dentro de los garajes: la planta del edificio se le da al terreno como algo pintado encima y la malla se baja (`pitFloor.ts`).
- Los montículos verdes de los pasos subterráneos ya no salen en ningún circuito con su mundo: rampas y escaleras (`underpasses.ts`), nunca en boxes, en la grava ni en pendiente.
- Las matas parecían flotar y cruzaban vallas: panza en el suelo y distancia mínima a barreras y carteles (`valla`, en `surroundings.ts`).
- México pasaba del límite de triángulos: lo bajo y lejano va sin pretil ni casetas en la azotea, y en calidad baja se quitan unas dos de cada tres casas de relleno a más de 260 m.
- El estadio de México salía vacío: el mundo propio no recogía el público del estadio del juego (`stadiumSeats`, en `construct.ts`). La pintura azul de sus escapatorias, tan viva, parecía agua: ahora es azul apagado, solo en los circuitos con su mundo.
- De noche, en las rectas largas se sumaban los haces de decenas de farolas y quedaba un velo gris (visto en el vídeo de Yas Marina): los haces lejanos se apagan y la suma tiene tope (`finish.ts`).
- Los postes de farola a menos de 34 m de una cámara de televisión no se dibujan (antes 18 m), ni las torres de focos que quedan entre la cámara y la pista a menos de 85 m (`replaced.ts`). La luz de todas sigue en el suelo: `NightLights` recibe aparte las que alumbran. Con la cámara pegada a una farola, su haz no se pinta: se estaba dentro y todo el cuadro quedaba gris.

### Medido al cerrar la tanda 3 (25/12/2026)

- Contrato: MC2 2/0, MC3 2/0, MC7 3/0. En MC1 y MC4–MC6 quedan 3 rojos, solo por los 11 circuitos que faltan.
- Tiempo por cuadro, 1920×1080, calidad alta (RTX 4060): Mónaco 6,6 ms, México 6,7, Yas Marina 8,5; el acabado (oclusión, haces, brillo y ACES) cuesta entre 0,2 y 1,3 ms.
- México: 3,27 / 1,18 / 0,48 millones de triángulos (alta, media, baja).
- Vídeos del juego a ×1 (42 s) en México, Austin, Montreal, Barcelona, Yas Marina y Las Vegas: ningún tirón de más de 0,12 s.

## Tanda 4 (25/12/2026): Monza, Suzuka, Miami, Interlagos y Spa

La tanda 3 quedó aprobada el 25/12/2026. Cada circuito, en su archivo de `src/scene3d/world/`:

- **Monza** (`monza.ts`, `monzaOval.ts`): los dos peraltes del óvalo viejo y su paso sobre la pista, el podio colgado sobre la recta, las cocheras viejas, el Lambro y el bosque del parque real.
- **Suzuka** (`suzuka.ts`): la noria, la montaña rusa por su trazado de OpenStreetMap, la torre de control del oeste, las cubiertas continuas de la gran grada, los nobori y los montes de Suzuka.
- **Miami** (`miami.ts`): el estadio con su cubierta cuadrada y sus cuatro agujas, el puerto de mentira con yates sobre vinilo, el club de playa, las pistas de tenis, los viaductos de la autopista y los aparcamientos llenos.
- **Interlagos** (`interlagos.ts`): la torre de control que se abre hacia arriba, los depósitos de agua pintados, las carpas blancas de boxes, la grada cubierta, el barrio de ladrillo y São Paulo al fondo.
- **Spa** (`spa.ts`): el Raidillon con su grada cubierta, las casas de entramado, la vieja aduana, el arroyo y el bosque de abetos por las cuestas.

Piezas nuevas que comparten: cubiertas continuas de grada (`canopies.ts`) y suelo pintado de calles y aparcamientos (`paved.ts`).

### Corregido al mirar la tanda 4

- La llanura lejana estaba a cota cero y tapaba las hondonadas de los circuitos con relieve (Suzuka baja a −22 m): ahora va por debajo del terreno, y las siluetas del horizonte bajan su pie con ella.
- Edificios de boxes que seguían mucho más allá de los garajes: se recortan (`SHORT_PITS`, en `construct.ts`). En México, además, tapaba el cartel de entrada: era un rojo de MC4 que la lista cortada de la tanda 3 no dejó ver.
- Desde 60 m antes de la entrada a boxes ningún árbol tapa el carril ni su cartel (`mouthSight`), en todos los circuitos con su mundo.
- El cruce de Suzuka: las caras del tablero miraban hacia abajo y la calzada salía negra y a rayas. Ahora lleva el mismo asfalto que el resto, con trazada y charcos. El mapa traía la propia pista como un puente de calle, y sus farolas atravesaban la calzada: fuera (`replaced.ts`).
- Rizos en la hierba donde se juntan las franjas de siega de dos tramos de pista (`groundShader.ts`).
- Miami se pasaba de triángulos (4,01 / 1,69 M): a más de 330 m la palmera es una pieza de siete hojas y, a más de 95 m, los coches aparcados llevan ruedas sencillas.
- Suzuka: la cámara del puente sube a 25 m para ver detrás de la cresta, y la de Spoon se acerca para no pasar de 250 m.

Vistos solo en el vídeo a velocidad normal:

- Interlagos: el relieve cae 12 m en vertical entre la zona de boxes y la pista de abajo, y salía como césped segado en una pared. En los circuitos con relieve, un talud de más de 60° se pinta como muro de contención de paneles con hiedra (`groundShader.ts`), y ninguna planta se siembra en él.
- Hojas: a contraluz el brillo rasante dejaba las copas blancas, como nevadas (Spa). Ahora casi no lo tienen (`materialPlanta`), en todos los circuitos.
- Matas redondas sueltas: fuera del césped segado de los parques y del asfalto del recinto de Miami.
- Banderas y carteles: a 13 m o más de cualquier cámara de televisión, y en los circuitos con relieve su altura se mide desde el suelo.

### Medido al cerrar la tanda 4 (25/12/2026)

- Contrato: MC2 2/0, MC3 2/0, MC7 3/0. En MC1 y MC4–MC6, 10 en verde y 3 rojos, solo por los seis circuitos que faltan.
- Paradas: el coche queda a 0,01–0,02 m de su cajón en los cinco.
- Televisión a siete ritmos, coche tapado: Monza, Interlagos y Suzuka 0,2 %, Miami 0,4 %, Spa 0,7 %.
- Tiempo por cuadro, 1920×1080, calidad alta (RTX 4060): entre 5,6 y 6,8 ms.
- Triángulos (alta / media / baja, millones): Miami 2,68 / 1,02 / 0,43; los otros cuatro, como mucho 1,52 / 0,82 / 0,36.
- Vídeos del juego a ×1 (42 s) en los cinco: sin tirones, salvo uno aislado de 0,19 s en Interlagos que no se repitió ni en otra grabación ni en una doble parada vigilada. Tras los últimos cambios, MC2–MC5 en los cinco y Mónaco: 9/0.

## Tanda 5 (25/12/2026): Hungaroring, Baréin, Shanghái, Silverstone, Lusail y Spielberg

Aprobada el 25/12/2026, el mismo día que la tanda 4. Con estos seis, los 23 circuitos tienen su mundo. Cada uno, en su archivo de `src/scene3d/world/`:

- **Hungaroring** (`hungaroring.ts`): el valle en cuenco con el público sentado en la hierba, la gran grada nueva de techo blanco, los boxes acristalados, las lomas de girasol, maíz y rastrojo, y arriba Mogyoród con su iglesia.
- **Baréin** (`bahrain.ts`): la torre de Sakhir, las cubiertas de jaima con sus torres de viento y arcos iluminados en seis gradas, los pozos de petróleo con su antorcha, los campamentos de invierno, el monte Dukhan y Manama al fondo.
- **Shanghái** (`shanghai.ts`): las dos alas sobre la recta entre torres de cristal, las gradas de hoja de loto, los pabellones sobre el lago, los arrozales y la colza entre canales, las torres de Jiading y el cielo blanquecino (`veil`).
- **Silverstone** (`silverstone.ts`): el ala con su cubierta plegada de plata y la aleta (`pitRoofs.ts`, estilo `cinta`), el hotel que mira a la recta, el club de pilotos, las pistas de avión viejas, el pueblo de piedra y ladrillo y los campos con setos.
- **Lusail** (`lusail.ts`): la cubierta plegada con los pliegues iluminados, el pabellón de terrazas de la curva 1, el césped artificial junto a la pista (`turf`), la torre de comunicaciones, las torres curvas de la plaza, Katara y el estadio dorado en el horizonte.
- **Spielberg** (`spielberg.ts`): el ala de acero plegado sobre la recta, el toro, la capilla de Schönberg, los prados segados a franjas con balas y vacas, los abetos y los Alpes.

Piezas nuevas que comparten: campos, pacas, vacas y público en las laderas (`countryside.ts`) y las farolas de paddock que dan luz de verdad en el suelo (`extras.ts`).

Suzuka, de propina: las casas europeas que rodeaban el circuito son ahora casas japonesas (`minka.ts`).

### Corregido al mirar la tanda 5

- El público de las laderas se sienta siempre detrás de una valla de verdad (guardarraíl, neumáticos, valla alta u hormigón), contando desde cualquier tramo de pista y desde el pit lane: en Hungaroring había gente junto a la salida de boxes sin nada delante, porque los pianos y los carteles contaban como valla. Se mide con `scratch/aaa/n-gente.mjs`.
- El asfalto de Baréin y Lusail salía casi blanco bajo los focos y el mojado apenas se notaba: ahora es más oscuro.
- Spielberg: las cubiertas de la recta tomaban el giro y el fondo de un tramo de esquina y volaban sobre la pista (lo vio MC2). Cada techo sigue ahora a su tramo recto, y las piezas de esquina quedan al aire.
- Cámaras con un techo o un muro pegado que llenaba la imagen: nueva medida (`scratch/aaa/n-canto.mjs`, en los 23) y nuevos sitios para la de la recta en Hungaroring, Spielberg, Shanghái y Barcelona, y otra más en Spielberg.
- Nocturnas (Baréin, Lusail y Yas Marina): mientras una cámara está en antena se esconden los mástiles de focos que cruzan su imagen (`crossesTv`, en `replaced.ts`, y `onAir`, en `nightLights.ts`); al cambiar de cámara vuelven, y su luz en el suelo no cambia nunca. Quitarlos del todo dejaba esos circuitos con la mitad de los mástiles.
- Árboles en primer plano: cada cámara de los seis (y la de Barcelona que se movió) guarda ahora los tramos que de verdad enseña a ×1 y a ×2 (`scratch/aaa/n-tramos.mjs`), y ahí no crece nada delante.
- Tampoco, en estos seis, una copa a menos de 45 m puede ocupar más de un 15 % del ancho de la imagen (`fillsShot`, en `construct.ts`; se mide con `scratch/aaa/n-arbol.mjs`). Llenaban un 45 % en Hungaroring, un 74 % en Shanghái y un 50 % en Spielberg; queda una del 28 % en Spielberg, que no tapa el coche.
- Silverstone: una grada tapaba al líder unos 0,4 segundos en la segunda cámara. Subida a 27 m casi en el mismo sitio, nada lo tapa (`scratch/aaa/n-cero.mjs` busca sitios así, `n-quetapa.mjs` dice qué se pone delante).
- Troncos finos que se colaban entre dos puntos de la pista y cruzaban el coche (siete en Baréin, uno en Lusail y uno en Hungaroring): la regla cubre ahora el hueco (`thin`, en `sightTest`; se mide con `scratch/aaa/n-troncos.mjs`).
- La cámara de la recta de Lusail tenía el techo de boxes en la imagen: movida. La sexta de Shanghái enseñaba el coche a través de una reja el 38 % de su plano: movida y más alta, 0 % (`scratch/aaa/n-rejas.mjs`).
- Shanghái: fuera las matas redondas sueltas sobre el césped segado. Spielberg: fuera los pinos de copa redonda y los bancales de maíz, que no son de allí; quedan abetos, frondosos y prados.
- Baréin y Lusail son desierto: se quedan un tercio de las palmeras (`kept`).
- Los campos, los pozos y los campamentos no aparecían si se pedían a más de 100 m de la pista (`clearance` no mide más allá).

### Las cámaras de los 23, a velocidad normal

Medido en los 23 al ritmo del botón ×1 del juego (2,2 segundos de carrera por segundo real): entre 6 y 11 planos por vuelta, de 3,8 a 6,3 segundos de media, y ninguno de menos de 3 segundos, salvo el del túnel de Mónaco (1,8 s, lo que se tarda en cruzarlo). Antes de la tanda 3 eran de 12 a 29 planos.

Coche tapado, a siete ritmos: menos del 1,5 % en 21 circuitos; Marina Bay 3,2 % en trozos de décimas, y Mónaco 4,5 %, casi todo al ver entrar el coche en el túnel. El límite acordado es el 5 %.

### Medido al cerrar la tanda 5 (25/12/2026)

- Contrato completo en los 23 circuitos: MC1, MC4, MC5 y MC6 13/0; MC2 y MC3 4/0; MC7 3/0. MC2, MC3 y MC7 se pasaron repartidos en tres grupos de circuitos, con Mónaco en cada uno.
- `mundo-mc1` entero no cabía en los 120 segundos que el corredor da a cada módulo. Resuelto el 31/12/2026 con el sí del usuario, sin subir el límite ni cambiar ninguna comprobación: `mundo-mc1` lleva MC1, MC6 y las descargas de MC7, y `mundo-circuitos-1-mc1` a `mundo-circuitos-6-mc1`, el resto, con uno de cada seis circuitos cada uno. Lo común está en `tests/support/mundo.mjs`.
- Pruebas vecinas: las 13 en verde.
- Paradas: el coche queda a 0,00–0,01 m de su cajón en los seis, con los diez equipos en su sitio.
- Televisión a siete ritmos, coche tapado: Shanghái y Spielberg 0,0 %, Baréin 0,4 %, Silverstone 0,0 %, Hungaroring 0,9 %, Lusail 1,1 %.
- Tras los últimos retoques de cámaras, árboles, mástiles y público se repitió el contrato en los seis (y en Yas Marina y Barcelona, MC2 a MC5): todo en verde. Los otros quince no han cambiado desde la pasada completa.
- Coste por fotograma en calidad alta: Baréin 4,9 ms, Spielberg 5,1, Lusail 5,2, Shanghái 5,7, Hungaroring 8,9 y Silverstone 9,0 (a 60 por segundo caben 16,7).
- Vídeos a ×1 de los seis, sin tirones.
- Triángulos (alta / media / baja, millones): Baréin 2,20 / 0,90 / 0,37; Lusail 1,99 / 0,85 / 0,32; los otros cuatro, como mucho 1,95 / 0,90 / 0,47.
- Paquete principal: 84,7 KB (límite, 85).

## Tras publicar (25/12/2026): el nombre del coche en la televisión

- En el juego publicado, la tele a ×2 enseñaba casi todo desde el helicóptero, a 166 m (a ×1, a 95), y los nombres solo se pintaban hasta 140 m: costaba encontrar el coche. A ×1 pasaba lo mismo con las cámaras fijas lejanas.
- El coche que sigue la tele (el elegido o, si no hay ninguno, el primero) lleva ahora su nombre a cualquier distancia (`tvCarId` en `director3d.ts`). De los demás, solo los que están a menos de 140 m, como antes, para no llenar la pantalla.
- No cambia ni la altura del helicóptero ni los cortes. Prueba «Nombre en la televisión» en `carga-y-tele`: Mónaco, Spa y Marina Bay a ×1, ×2, ×4 y ×8.
- Queda escrito y sin tocar: cuando falta un archivo de `/assets/`, Firebase contesta con la portada y el navegador la guarda un año con ese nombre. Solo importaría si una versión futura volviera a tener un archivo idéntico a uno borrado.
