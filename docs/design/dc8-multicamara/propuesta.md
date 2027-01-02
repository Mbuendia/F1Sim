# Sprint 22, DC8 · Multicámara de las luchas

Propuesta del 02/01/2027, **aprobada ese mismo día** («si») con las cinco opciones recomendadas y el cambio de los tres tests que se citan abajo.

Maqueta: [index.html](index.html), con capturas del juego.

## Lo que pidió el usuario (01/01/2027)

Un modo de cámara nuevo que empieza con la de seguimiento y abre recuadros solo cuando hay una lucha de verdad: en paralelo, adelantándose o a punto. Un tren de coches cuenta como mucho como una lucha. Hasta tres recuadros en escritorio y uno en el móvil, si la fluidez y la memoria lo permiten.

## Lo que se ha medido antes de escribir el contrato

Con el motor de verdad y sin navegador: los 23 circuitos a un cuarto de distancia, con dos semillas (46 carreras de unos 11 minutos a ×1), y seis Grandes Premios enteros. Los bancos son desechables (`scratch/dc8/`).

**Cuántas luchas hay.** Unos 8 cambios de puesto en pista por carrera corta, de 0 a 20, sin contar la primera vuelta. Casi todos (el 96 %) empiezan con una maniobra de ataque del motor, unos 2 segundos antes a ×1.

**Cómo saber que hay una lucha.** Ir cerca no sirve. La única señal buena es la maniobra de ataque, que hoy no llega a la pantalla.

| Señal para abrir un recuadro | Recuadros por carrera corta | Acaban en paralelo o adelantando |
| --- | --- | --- |
| A menos de 0,8 s | 253 avisos, el 82 % del tiempo | Solo el 3 % acaba en adelantamiento |
| El de detrás se sale de la trazada (lo mejor que se saca de la posición) | 90 | 25 % |
| **El motor dice que ataca, o ya van en paralelo** | **27** (de 3 a 66) | **90 %** |

**Qué se vería con esa señal:**

| | ×1 | ×2 | ×4 | ×1 con un solo recuadro |
| --- | --- | --- | --- | --- |
| Adelantamientos que se ven, desde la vuelta 2 | 88 % | 86 % | 81 % | 66 % |
| Con 1 segundo o más de antelación | 81 % | 41 % | 18 % | 55 % |
| Tiempo con 0, 1, 2 y 3 recuadros | 84, 12, 3 y 1 % | 75, 16, 7 y 3 % | 61, 20, 12 y 7 % | 85 y 15 % |

En un Gran Premio entero salen 94 de media (de 36 a 178), con los mismos aciertos. Un recuadro dura 4 segundos lo normal y 6 los largos.

**Desde dónde se ve mejor una lucha** (1.259 luchas, recuadro de 320 píxeles de ancho, zoom ajustado a los dos coches):

| | Helicóptero (el vuelo de DC7) | Televisión | Detrás del que ataca |
| --- | --- | --- | --- |
| Los dos coches en la imagen | Siempre | Siempre | 87 % del tiempo; 67 % en Bakú |
| Edificios que los tapan | 1,8 % de media; 6 % en el peor | 5,7 % de media; 20 % en Bakú | Nunca |
| Cortes de plano | Ninguno | Uno cada 4 a 6 s en la mayoría: a mitad de lucha | Ninguno |
| Largo del coche más pequeño | 57 a 87 píxeles | Parecido | 21 a 58 píxeles |

**Lo que cuesta dibujar una vista más** (escena real, tarjeta gráfica simulada):

| | Dibujos de más | Sin volver a calcular las sombras |
| --- | --- | --- |
| Ordenador, Monza, calidad alta | 66 a 73 % | **31 a 39 %** |
| Móvil, Mónaco, calidad media | 271 a 297 % | **80 a 107 %** |

## Cómo queda

- **Una cámara más, «Multicámara».** Va detrás de «Persecución» y la imagen grande es la misma. Sin luchas no se ve nada encima.
- **Cuándo se abre un recuadro.** Cuando un coche se lanza a por el de delante, cuando van en paralelo o cuando lo está pasando. Dura 4 segundos o más y se cierra tras 1,5 segundos de calma.
- **Cuándo no.** Doblados, boxes, coches fuera de la pista, banderas amarillas, Safety Car, la salida hasta la primera curva, la vuelta de formación y después de la meta.
- **Un tren es una lucha.** Los coches que van seguidos a menos de 20 m abren un solo recuadro. Si hay más luchas que sitio, primero las de tus pilotos y luego la más adelantada.
- **Dónde salen.** A la derecha, desde abajo. Uno o dos miden 320 × 180; tres bajan a 248 × 140 para caber. En el móvil, uno de 200 × 125.
- **Qué dicen.** Arriba, «Ataca», «En paralelo» o «Adelanta», con color, icono y texto. Abajo, quién ataca a quién y en qué puesto van.
- **La carrera manda.** Los recuadros no recalculan sombras, se pintan por turnos y se frenan ellos antes que la imagen grande. Con una repetición en pantalla no hay recuadros.
- **El motor no cambia.** La señal de ataque ya existe; solo se añade a lo que se envía a la pantalla y a los invitados de una sala, unos pocos bytes y solo cuando alguien ataca. Un invitado con la versión anterior del juego la ignora.

## Decisiones (la primera opción es la recomendada)

1. **Desde dónde se ve la lucha.** Desde el helicóptero, con el zoom cerrado sobre los dos coches. Alternativas: la televisión, que corta a mitad de lucha, o detrás del que ataca, que pierde al otro coche.
2. **En el móvil.** Sexta cámara, con un recuadro. Hay que cambiar un test acordado (abajo). Alternativa: solo en ordenador y tableta.
3. **A qué velocidades.** A ×1 y ×2. Alternativa: también a ×4, donde la lucha dura menos de medio segundo y casi siempre se abre tarde.
4. **Al tocar un recuadro.** La cámara grande pasa a seguir al que ataca, como si lo eligieras en la clasificación. Alternativa: no hace nada.
5. **Las luchas del coche que ya sigues.** Solo se abre si le atacan a él, porque el rival viene por detrás y no se ve. Alternativas: nunca, o siempre.

## Contrato de tests

### `luchas-dc8` (6): cuándo hay una lucha

1. **La señal.** La pantalla y los invitados saben qué coches atacan. Sin ataques, el mensaje es idéntico al de hoy; con ataques, 1.500 bytes como mucho con 20 coches. Sin la señal (un anfitrión con la versión anterior) no falla nada y se siguen viendo los que van en paralelo.
2. **Se abre.** Con un ataque de 0,3 s de carrera o más; con dos coches a menos de 6,5 m de largo y más de 1,2 m de lado; y cuando se cambian el puesto. El texto pasa de «Ataca» a «En paralelo» y a «Adelanta».
3. **No se abre.** Con un coche pegado a otro durante una vuelta sin atacar, ni en ninguno de los casos de «Cuándo no», uno por uno. Tampoco a ×4, a ×8 ni en pausa.
4. **Trenes y sitio.** Ocho coches seguidos con dos ataques abren un recuadro. Con cinco luchas separadas salen tres en ordenador y uno en móvil, en el orden acordado. La del coche seguido, según la decisión 5.
5. **Cuánto dura.** 4 segundos reales o más a ×1 y a ×2, y se cierra entre 1,5 y 2 segundos después de la última acción. No se abre y se cierra dos veces seguidas por la misma lucha en menos de 3 segundos.
6. **Carreras de verdad.** Ocho vueltas en seis circuitos con semilla fija, desde la vuelta 2: el 85 % de los recuadros o más acaba en paralelo o adelantando; se ve el 80 % de los adelantamientos o más a ×1 y el 75 % a ×2; el 60 % o más, con 1 segundo de antelación a ×1; y el 65 % del tiempo o más no hay ninguno.

### `multicamara-dc8` (8): lo que se ve

7. **La cámara.** «Multicámara» está en el menú detrás de «Persecución», y en el móvil según la decisión 2. La imagen grande y el sonido son los de «Persecución», fotograma a fotograma. Las demás cámaras no cambian.
8. **El encuadre.** En los 23 circuitos, con luchas de carreras de verdad: los dos coches enteros en la imagen el 98 % del tiempo o más; tapados el 8 % como mucho en cada circuito y el 3 % de media; el más pequeño mide 50 píxeles o más de largo la mitad del tiempo y 25 o más el 90 %. Sin cortes dentro de una lucha. Dentro de un túnel, desde detrás del que ataca.
9. **El sitio.** En 320 × 640, 402 × 874, 874 × 402 y 1440 × 900 no tapan el minimapa, el coche que sigues, ningún aviso ni ningún botón, y nada los tapa a ellos. Los textos miden 12 píxeles o más. **En el móvil** puede tapar la esquina trasera derecha del coche que sigues, como en la maqueta y como la ventana de la repetición, pero no el piloto, el morro ni su nombre (precisado con el usuario el 02/01/2027, antes de escribir el test).
10. **Al tocarlo.** Según la decisión 4, con el dedo, el ratón y el teclado. La zona mide 44 píxeles o más y un lector de pantalla dice quién ataca a quién, sin repetirlo en cada cambio.
11. **Con lo demás.** Con una repetición, una cortinilla, la celebración o el podio no hay recuadros. En pausa se quedan quietos. Al cambiar de cámara desaparecen y no queda nada suelto.
12. **Reducir movimiento, calidad baja y vista 2D.** Con «reducir movimiento», el recuadro sale sin animación y es una foto que cambia una vez por segundo. En calidad baja sale uno como mucho, sin animación. En la vista 2D todo sigue como hoy.
13. **Lo que cuesta.** Un recuadro no recalcula las sombras. Añade un 45 % de dibujos como mucho en Monza en calidad alta y un 125 % en Mónaco en móvil. Nunca se pintan dos en el mismo fotograma; en el móvil, como mucho uno de cada dos. Si la carrera se frena más de un 10 %, los recuadros se pintan menos veces.
14. **Peso y misma carrera.** Paquete principal en 85 KB como mucho; lo nuevo, en su propio trozo de 10 KB comprimidos como mucho y sin librerías ni modelos nuevos. Con la misma semilla, la carrera es idéntica con esta cámara o con otra. Una partida guardada antes se abre igual.

### Se mide al acabar, en un Chrome oculto y con permiso (dado el 02/01/2027, una sola vez)

- **Fluidez:** con tres recuadros en ordenador y uno en móvil simulado, la carrera mantiene el 90 % de sus fotogramas. Abrir un recuadro no para la imagen más de 50 ms.
- **Memoria:** menos de 1.500 MB en el iPhone simulado y, con la misma semilla, 40 MB más que con «Persecución» como mucho.

### Tests acordados que habría que cambiar

Solo con permiso del usuario, y solo en lo que se dice:

- **`scenery-3d` y `scenery-3d-2`:** piden ocho cámaras exactas. Pasan a nueve.
- **`cameras-ux6`:** pide exactamente cinco cámaras en el móvil (decisión del usuario del 24/10/2026). Pasan a seis, con «Multicámara» detrás de «Persecución». Con la alternativa de la decisión 2, este no se toca.

Ninguna huella del motor cambia, porque la señal se añade fuera de los archivos que vigilan.

## Lo que se queda corto

- **Un adelantamiento de cada ocho no se ve**, ni siquiera a ×1 y con tres recuadros.
- **La primera vuelta se ve a medias.** Con todos juntos, el pelotón cuenta como pocos trenes: contándola, se ve cerca de la mitad de los adelantamientos.
- **Con un solo recuadro, el móvil se pierde uno de cada tres.**
- **Sin sombras de los edificios en el recuadro.** El coche conserva la suya, la de debajo.
- **En Mónaco salen muy pocos**, porque casi no se adelanta: 6 o 7 por carrera corta.

## Sin comprobar

- Cómo se ve en el juego. La maqueta junta capturas que ya había: la imagen grande es de Monza y los recuadros, de Mónaco.
- La fluidez y la memoria de verdad. En Node se cuentan los dibujos, no lo que tarda la tarjeta gráfica.
- Un móvil de verdad.
