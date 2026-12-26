# AV7 · Cortinillas: medidas, decisiones y contrato de tests

Propuesta del 25/12/2026, aprobada ese día («Sí, empieza AV7») con las siete decisiones recomendadas y el contrato de tests. Lo que salió distinto al hacerlo está al final.

- Maqueta: [index.html](index.html) (un solo archivo de 1,3 MB, se abre sin conexión).
- Capturas: [escritorio](capturas/escritorio.png) y [móvil](capturas/movil.png).

## Medidas

| Qué | Medida |
|---|---|
| Remotion 4.0.551, con lo mínimo para reproducir en directo | 125,7 KB comprimido (sin contar React) |
| Remotion, solo sus funciones de animación | 101,3 KB |
| Las tres cortinillas hechas con lo que ya usa el juego | 5,5 KB (2,4 de código y 3,1 de estilos) |
| Paquete principal, compilado hoy y con el enganche puesto | 84,97 y 84,96 KB (límite 85) |
| Un coche en grande, ya dibujado | unos 20 KB; los 40 (10 equipos, 4 temporadas), unos 800 KB de instalación |

- El paquete principal no crece: el juego ya se carga en otro trozo, y las cortinillas irían en uno propio.
- Las compilaciones de prueba se hicieron fuera del repositorio y sin `react-colorful`, que falta en la carpeta de módulos compartida. Es del editor de liveries y no va en el paquete principal.
- Dibujar un coche en grande tarda unos 2 s, así que no se puede hacer en el momento.

**Licencia de Remotion** (web oficial, leída el 25/12/2026): gratis para particulares y para empresas de hasta 3 personas, también con uso comercial. Desde 4 personas, usar su reproductor dentro de una aplicación se cobra por uso, con un mínimo de 100 dólares al mes. Hoy te saldría gratis.

**Conclusión:** Remotion no compensa. Pesa unas 23 veces más y redibuja cada fotograma en el mismo hilo que está cargando la parrilla o el podio en 3D, justo cuando salen las cortinillas. Con las animaciones del navegador, el movimiento no depende de ese hilo.

## Qué hay hoy en esos momentos

| Momento | Hoy | Qué añade la cortinilla |
|---|---|---|
| Entrada al Gran Premio | Presentación del circuito al empezar el fin de semana; previa en la parrilla antes de salir | Trazado con una vuelta, puesto de salida de tus dos pilotos y cómo llegan al campeonato |
| Ganador | Celebración del muro, fuegos y podio en 3D | El coche ganador, desde dónde salía, su margen y cuántas victorias lleva |
| Campeón | Una línea de texto en el cierre de la temporada | La ventaja ronda a ronda, el campeón con su casco y el campeón de constructores |

## Decisiones

La primera opción es la recomendada.

1. **Con qué se hacen.** Animación propia, o Remotion.
2. **Cuándo salen.** Entrada: entre el plan de carrera y la previa. Ganador: después del muro y los fuegos, antes del podio. Campeón: al salir de la última carrera, antes del cierre de la temporada. Alternativa para el campeón: en la carrera en que ya no le pueden alcanzar.
3. **En qué carreras.** Modo carrera y carrera libre (sin ronda ni campeonato, porque no los hay). No salen en el sprint, en multijugador, en la carrera automática ni al reanudar una partida. Alternativa: solo en modo carrera.
4. **Cómo se quitan.** «Saltar» y Escape desde el primer momento, y «Cortinillas: Sí / No» en Ajustes, encendidas de serie. Alternativa: solo la primera vez.
5. **Cuánto duran.** 5 s la entrada, 4,6 s el ganador y 8 s el campeón. Detrás se va cargando la pantalla siguiente. Alternativa: 3, 3 y 5 s.
6. **Coche en grande.** Los 40 coches ya dibujados, unos 800 KB más de instalación. Alternativa: las imágenes actuales, que en grande se ven borrosas. Con una livery propia se usa siempre la imagen que ya hace el juego.
7. **Sonido.** La música que ya suena en la previa, el podio y el final empieza con la cortinilla. Alternativa: un golpe de sonido nuevo.

## Contrato de tests (módulo `cortinillas-av7`, 7 tests)

1. **Cuándo.** Cada cortinilla sale una vez y en su sitio. Ninguna sale en sprint, multijugador, carrera automática, partida reanudada ni con el ajuste apagado.
2. **Datos.** Parrilla, situación en el campeonato, margen, victorias y ventaja por ronda coinciden con los del juego. El ganador es el del podio, con sanciones y descalificaciones; el campeón y el de constructores, los del cierre. En carrera libre no se inventa ronda ni campeonato. Vale para los 23 circuitos y los nombres más largos.
3. **No tapan ni repiten.** El muro y los fuegos acaban antes. La previa empieza en su segundo cero después de la cortinilla. El podio, el dado y los avisos de abandono esperan.
4. **Saltar.** Botón visible desde el primer momento, de 44 px o más, y Escape. Una pulsación salta una sola pantalla, aunque se deje la tecla apretada. Si el 3D falla o tarda, la cortinilla acaba en su tiempo y la partida sigue.
5. **Se lee y no molesta.** Con «reducir movimiento», imagen quieta con todos los datos. En escritorio y móvil nada se corta, el texto mide 14 px o más y contrasta en los 10 equipos (4,5 a 1 o más). No hay más de tres destellos por segundo.
6. **Música.** Suena la pista que ya toca en ese momento, sin cortes al pasar a la pantalla siguiente. Con el sonido apagado no se crea audio.
7. **Peso y motor.** Van en su propio trozo, sin librerías nuevas. Paquete principal en 85 KB como mucho, modelos iguales, resultados de carrera iguales y funciona sin conexión. La instalación se mide y se anota.

Ningún test acordado de los que tocan estos momentos necesita cambiar, por lo leído hoy.

## Sin comprobar al hacer la propuesta

- La fluidez mientras se carga el 3D y en un teléfono de verdad (la primera está abajo; el teléfono sigue pendiente).
- El contraste de la maqueta está medido en los 10 equipos (de 5,8 a 1 en adelante, el texto sobre el color del equipo); el del juego lo fijará el test 5.
- El «antes» y el «después» de la maqueta son capturas del juego de otros Grandes Premios.

## Cómo quedó (25/12/2026)

- **Coches en grande: 50, no 40.** La carrera libre usa sus propias liveries. Pesan 1.005 KB.
- **Con una livery propia y desde 2027** no pueden ir hechos: el juego los hace al entrar en la carrera, en grande y todos en una tanda. Cargar el coche cuesta unos 2 s; vestirlo para cada equipo, una décima.
- **Duración, medida en el juego.** Campeón, 8,1 s; ganador, de 5,1 a 5,7 s; entrada, unos 6 s. La entrada y el ganador esperan un poco a que se cargue la parrilla o el podio en 3D.
- **Lo pesado se carga con la cortinilla ya quieta.** Si se cargaba al taparse la pantalla, Chrome dejaba las piezas a medio pintar hasta 2,6 s.
- **Reanudar.** Al abrir una carrera ya acabada no sale nada. Si se reanuda a medias y se ve acabar, sí sale el ganador.
- **Medidas en Chrome:** [juego/medidas.json](juego/medidas.json), con `npm run cortinillas:medir`. Capturas del juego: [escritorio](juego/escritorio.png) y [móvil](juego/movil.png).
- **Pendiente:** un teléfono de verdad.
