# Sprint 22, DC8: la multicámara de las luchas

Contrato aprobado el 02/01/2027 («si»), con las cinco opciones recomendadas: recuadros vistos desde el helicóptero; en el móvil, sexta cámara con un
recuadro; solo a ×1 y ×2; tocar un recuadro pasa a seguir al que ataca; y las luchas del coche que ya sigues, solo si le atacan a él. Propuesta:
`docs/design/dc8-multicamara/propuesta.md`. Pruebas: `luchas-dc8`, `luchas-carreras-dc8`, `multicamara-dc8`, `multicamara-coste-dc8` y
`multicamara-sitios-dc8` (y `-2`, `-3`, `-4`).

## Cómo funciona

- **La cámara «Multicámara»** va detrás de «Persecución» y por dentro es la misma: solo añade los recuadros (`director.shown`).
- **Qué es una lucha** (`src/simulation/Fights.ts`): el motor ya sabe quién ataca a quién; aquí solo se lee. El recuadro se abre cuando el ataque
  lleva 0,3 s, dura 4 s como poco y se cierra 1,5 s después de que se acabe. En un tren de coches, como mucho una; si la pelea pasa al coche de al
  lado, el mismo recuadro la sigue.
- **La etiqueta** dice «Ataca», «En paralelo» o «Adelanta», cada una con su color y su dibujo.
- **Cuántos** (`src/scene3d/fightBoxes.ts`): tres en ordenador y uno en el móvil, en calidad baja o en una tableta de pie, donde el coche ocupa
  casi todo el ancho. En una ventana tan baja que apenas hay pista, ninguno.
- **La cámara de cada recuadro** (`src/scene3d/fightCamera.ts`) encuadra a los dos coches desde el aire; en un túnel se pone detrás del que ataca.
- **Lo que cuesta** (`src/scene3d/fightLayer.ts`): un recuadro por fotograma como mucho, por turnos, sin recalcular sombras. Si la carrera se frena
  más de un 10 %, se pintan menos veces. Con «reducir movimiento», una foto por segundo.
- **Los avisos se apartan** cuando el recuadro llega a su altura; no se esconde ninguno.
- No usa el azar, no cambia la carrera y no guarda nada en la partida.

## Medido en el juego (02/01/2027)

En el juego compilado, en un Chrome sin ventana, con la carrera de verdad a ×1. Los recuadros se abrían a mano, para medir siempre el caso peor.

- Fotogramas de la carrera con tres recuadros, en ordenador: **99 %** de los que da «Persecución» (59,6 y 59,7 por segundo frente a 60, que es el tope
  de la pantalla; Monza, 1440 × 900, calidad alta, cuatro tramos de 8 s alternados).
- Con un recuadro, en móvil simulado: **99 %** (55,2 frente a 55,9 en el primer par de tramos; 60 y 60 en el segundo; Mónaco, 402 × 874).
- Parón más largo al abrir un recuadro: **30,9 ms** (once aperturas: seis de tres a la vez en ordenador y cinco en móvil simulado).
- **Memoria en el iPhone simulado:** en la misma carrera, «Persecución» llegó a 619 y 616 MB y la multicámara a 618 y 609 (aviso en 1.500). Tras vaciar lo que
  sobra, 578 y 580 frente a 593 y 579: como mucho, 15 MB más. Son ratos de 11 s en la vuelta 2, no una carrera entera.

Lo que se comprobó con los recuadros abiertos, tres avisos, un abandono y bandera amarilla a la vez:

| Pantalla | No tapan nada | Nada los tapa |
|---|---|---|
| 320 × 640 | sí | sí |
| 402 × 874 | sí | sí |
| 874 × 402 | sí | sí |
| 1440 × 900 | sí | sí |

- **A 874 × 402 no sale ningún recuadro.** En un móvil tumbado el juego pide girarlo y lo cubre todo; en una ventana de ese tamaño, el muro ocupa todo el alto y no queda
  pista que ver.
- De más: 1024 × 700 y 764 × 485. En la primera los avisos tapaban el recuadro y en la segunda el recuadro pisaba el botón «Todo»; los dos arreglados y vueltos a medir.
- En el móvil el recuadro sí tapa la esquina trasera derecha del coche que sigues, como se aprobó; no el piloto, el morro ni su nombre.
- Sin errores en la consola en las cuatro carreras (Monza, Mónaco, Marina Bay de noche y Monza en el móvil). Tocar el recuadro con el ratón, el dedo y Entrar
  pasa a seguir al que ataca.

## Medido sin navegador

- **En carreras enteras:** a ×1, el 97 % de los recuadros enseña una pelea de verdad y se ve el 90 % de los adelantamientos (el 67 %, con un segundo de antelación
  o más); el 80 % del tiempo no hay ninguno abierto. A ×2: 98, 87, 40 y 67 %.
- **En los 23 circuitos** los dos coches salen enteros y sin nada delante casi siempre (`multicamara-sitios-dc8`).
- **Dibujos de más** en Monza, en calidad alta: del 30 al 34 %.
- **Peso:** 6,6 KB comprimidos en sus propios trozos, que solo se bajan al poner esta cámara. El paquete principal sigue en 85 KB.

**Sin probar:** un teléfono de verdad.

## Trampas

- Chrome por su protocolo pierde el tamaño de pantalla emulado al soltar la página: hay que volver a ponerlo en cada conexión, o se mide una ventana pequeña.
- Sin coche elegido, la multicámara sigue al líder; pero al quitar la selección la cámara pasa a «Vista general», como ya hacía «Persecución», y se
  cierran los recuadros.
- En Suzuka la pista se cruza por encima de sí misma: la altura del coche se pide con su sitio en la vuelta (`carHeightAt`), no con el suelo.
- `scratch/dc8/compila.mjs`, `abre.mjs` y `pasos.mjs` repiten la medida: copia con semilla fija y luchas y avisos a voluntad.
