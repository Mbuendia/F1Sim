# Sprint 22, tanda 2 · Accidentes que se ven (DC5) y repetición en una ventana (DC6)

Propuesta del 01/01/2027, **aprobada ese día** («Sí, apruébalas»). Cómo ha quedado: [directo-tanda2.md](../../directo-tanda2.md).

Maqueta: [index.html](index.html), con imágenes sacadas del juego.

## Lo que pidió el usuario (01/01/2027)

- «Todavía no he visto en una carrera real un accidente como tal, es decir, que el coche se le vaya de atrás o que se golpee de frente en una curva».
- «Una cámara de repetición en los coches que se salgan del circuito, los que se choquen, los que se les pare por el motor y les tiene que salir humo».
- «Abajo a la derecha, que no pare la carrera, simplemente que aparezca cuando no sea tu coche. Cuando sea tu coche se puede parar para cambiar estrategia o lo que sea».
- Respuestas al interrogatorio: un ajuste «Realistas / Más / Muchos»; tu coche, «Pausa y repetición» (en una sala con invitados, solo la ventana).

## Lo que se ha medido antes de escribir el contrato

| Qué | Hoy |
| --- | --- |
| Carreras con algún accidente | 56 % de los Grandes Premios enteros, 15 % de las de 10 vueltas, 8 % de las de 5 |
| Dónde caen | El 68 % entre el último 10 % y el primer 5 % de la vuelta (Yeda 92 %, Silverstone 89 %), porque se sortean justo cuando el líder cruza la meta |
| En curva o en la frenada | El 43 %; en Bakú el 5 % y en Yeda el 8 % |
| Trompos y salidas de los que se sigue | Casi solo en la primera curva y con lluvia |
| Humo de una avería | Solo en la vista 2D |
| Dónde se ve un accidente | Solo con la cámara de televisión, a ×1 y ×2 |

Las formas de chocar ya existen desde AV8 (de morro en la frenada, cruzado, trompo, latigazo, aquaplaning y roce). No se ven porque hay pocos accidentes, caen en la recta de meta y la cámara está en otro sitio.

**Prueba de niveles** (`scratch/s22b/niveles.mjs`, cuatro circuitos, 1 accidente y 2 sustos por carrera): la carrera va detrás del Safety Car entre el 8 y el 10 % del tiempo a 5 vueltas, entre el 22 y el 37 % a 10 y entre el 17 y el 30 % a 20. Son de una a cuatro carreras por caso: sirven para orientar, no como cifra fina. Con 2,5 accidentes, en Mónaco a 10 vueltas sube al 42 %; por eso «Muchos» se queda en 2.

**Prueba de la ventana** (`scratch/s22b/compila.mjs`, desechable, un solo Chrome): se puede, sin otro lienzo ni otra escena. Dos avisos:

- En ordenador y en calidad alta, la primera vez para el juego 6,4 s, porque la tarjeta prepara otra vez todos los materiales.
- En móvil simulado, la ventana cuesta tanto como la imagen entera (15 ms frente a 14). Hay que pintarla menos veces por segundo que la carrera.
- El cartel del Safety Car tapa la ventana en el móvil, y el polvo de la grava llega a esconder el coche.

## Cómo queda

### DC5 · Accidentes

| Nivel | Accidentes con abandono | Trompos y salidas de los que se sigue |
| --- | --- | --- |
| Realistas | Los de hoy, según el circuito y las vueltas | Los de hoy |
| Más | 1 por carrera de media (2 de cada 3 carreras tienen alguno) | 2 por carrera de media |
| Muchos | 2 por carrera de media (casi 9 de cada 10) | 4 por carrera de media |

- «Más» y «Muchos» valen igual para 5 vueltas que para un Gran Premio entero, y nunca dan menos que «Realistas» (en Yeda ya hay 3 por Gran Premio).
- En los tres niveles, el error pasa al llegar a una curva y no en la meta. En «Realistas» hay los mismos accidentes que hoy, pero en otro sitio de la pista.
- El plan recomendado se sigue calculando con las probabilidades reales. Con «Más» o «Muchos», la pantalla del plan avisa de que habrá más Safety Car.

### DC6 · Repetición

- **Un rival:** ventana abajo a la derecha, con cualquier cámara. Empieza antes del golpe, dura 8 s como mucho y se puede cerrar. La carrera no se para.
- **Tu coche:** la carrera se pausa, la repetición ocupa la pista, el muro sigue a mano para dar órdenes y «Seguir la carrera» está siempre a la vista, junto a «Ver otra vez».
- La toma a pantalla completa de AV8 desaparece. El ajuste «Toma de los accidentes» pasa a llamarse «Repeticiones» y conserva lo que hubieras elegido.

## Decisiones (la primera opción es la recomendada)

1. **Nivel de fábrica:** «Más», porque con «Realistas» en carreras cortas casi no se ven. Alternativa: «Realistas».
2. **Tus coches:** el mismo riesgo que cualquiera. Con «Más» pierdes uno por accidente en una de cada diez carreras, y con «Muchos» en una de cada cinco. Alternativa: que nunca te toque a ti.
3. **Un trompo de tu coche del que sigues:** también pausa y repetición. Alternativa: solo la ventana.

## Contrato de tests

### DC5 · `accidentes-dc5` (7)

1. **El ajuste.** «Accidentes: Realistas / Más / Muchos» está en Ajustes, de fábrica en «Más», y se guarda en el navegador. Vale para la siguiente carrera. Una carrera guardada conserva su nivel, y una guardada antes de este cambio sigue como «Realistas». En una sala manda el del anfitrión.
2. **Cuántos.** Con 2.000 carreras del modelo rápido en los 23 circuitos y a 5, 10 y todas las vueltas: «Realistas» da lo de hoy (las comprobaciones de MD26 no se tocan), «Más» da 1 accidente y 2 sustos de media y «Muchos» 2 y 4, con un 10 % de margen. Ninguno da menos que «Realistas».
3. **Dónde.** En los 23 circuitos y en los tres niveles, al menos el 90 % pasa en una curva o en su frenada, y, de media, como mucho el 25 % junto a la meta (hoy el 68 %). Nunca en la primera vuelta (salvo los toques de la curva 1, que ya existen), en boxes ni con Safety Car, VSC o bandera roja.
4. **Cómo.** En cada circuito aparecen al menos un golpe de morro y uno con la trasera por delante. En un trompo del que se sigue, el coche da la vuelta entera, se para o casi, y arranca otra vez sin saltos ni atravesar nada; pierde entre 4 y 12 s, con amarilla solo en su sector.
5. **Humo.** Una avería de motor echa humo en 3D por detrás del coche desde que falla hasta que la grúa se lo lleva, cada vez menos. Una avería de caja, eléctrica o hidráulica, poco. Sin combustible, nada. En calidad baja hay menos humo, y con «reducir movimiento» está quieto. También lo ven los invitados de una sala.
6. **La carrera aguanta.** Misma semilla y mismo nivel, misma carrera. En carreras de 5 y 10 vueltas de seis circuitos, todas acaban con 14 coches o más en meta; de media van neutralizadas el 35 % del tiempo como mucho con «Más» y el 50 % con «Muchos». Tus coches tienen el mismo riesgo que los demás. El banco de estrategia sigue sin errores de pilotaje, y el plan avisa con «Más» y «Muchos».
7. **Peso y memoria.** Paquete principal en 85 KB como mucho, los mismos modelos, y menos de 1.500 MB en el iPhone simulado, del menú al podio, con un accidente y una avería con humo.

### DC6 · `repeticion-dc6` (7)

1. **Cuándo sale.** Accidente, salida, trompo y avería de un rival, con cualquier cámara 3D y a ×1, ×2 y ×4. La carrera no se pausa y la cámara no cambia. De una en una: la segunda espera, y si pasan 20 s ya no sale. No sale a ×8, al simular, en la celebración ni en el podio.
2. **Es una repetición.** Empieza 2 s o más antes del incidente, con cada coche donde estaba, y dura 8 s como mucho. El coche está en el plano todo el rato, y en el golpe no hay nada delante. Mismo accidente, misma repetición.
3. **La ventana.** Abajo a la derecha, con «Repetición», el piloto y qué le ha pasado. En 320 × 640, 402 × 874, 874 × 402 y 1440 × 900 no tapa el minimapa ni ningún botón, y nada la tapa a ella: mientras está, el aviso de abandono va dentro y el cartel del Safety Car se recoge arriba. Se cierra con un botón de 44 px o con Escape.
4. **Tu coche.** La carrera se pausa sola y la repetición ocupa la pista. «Seguir la carrera» se ve siempre, y «Ver otra vez» la repite. En la pausa, el muro acepta órdenes de tu otro coche, y del tuyo si sigue en carrera. Al seguir, vuelve la velocidad que llevabas; si ya estaba en pausa, sigue en pausa. En una sala con invitados no se pausa: solo la ventana.
5. **El ajuste y los demás casos.** «Repeticiones: Sí / No» sustituye a «Toma de los accidentes» y respeta lo que tuvieras elegido. Con «No» no hay ventana ni pausa. Con «reducir movimiento» sale una imagen fija. En la vista 2D todo sigue como hoy. Los invitados de una sala ven la de accidentes y averías; los trompos no, porque ese aviso no viaja.
6. **Fluidez.** Abrir la ventana no para la imagen más de 50 ms. En ordenador la carrera mantiene el 90 % de sus fotogramas. En móvil la ventana se pinta como mucho un fotograma de cada dos, y si el juego va justo se frena ella antes que la carrera. Con repetición o sin ella, el resultado de la carrera es el mismo.
7. **Peso y memoria.** En su propio trozo, 12 KB comprimidos como mucho y sin librerías nuevas. Al cerrarla no queda nada suelto. Menos de 1.500 MB en el iPhone simulado con la ventana abierta.

### Tests acordados que habría que cambiar

Solo con permiso del usuario, y solo en lo que se dice:

- **La toma de los accidentes** (`choques-av8`, punto 5 y el nombre del ajuste en Ajustes): pide que salga a pantalla completa, solo con la cámara de televisión, y que los avisos esperen. Pasa a comprobar lo mismo en la ventana.
- **Las huellas del motor**, porque el motor sí cambia: `ambiente-av2`, `choques-av8`, `clouds-nb1`, `cortinillas-av7`, `fuegos-av6`, `motor-av1`, `muro-av5`, `musica-av3`, `plan-gp4`, `practice-gp3` y `previa-gp5`.
- **Las huellas de carrera** de `race-split-pf5` y `track-temp-vs3`, solo si en sus carreras hay algún accidente que cambia de sitio. Se comprobará que sin accidentes salen idénticas.

No se toca ninguna otra. En particular, ni las de frecuencia del Safety Car (MD26) ni la de la frenada (R27).

## Sin comprobar

- Un iPhone de verdad. La memoria y el coste de la ventana están medidos en un móvil simulado en este ordenador.
- El coste de la ventana en ordenador una vez preparados los materiales: la prueba solo midió el primer parón.
