# ES12 — ¿Gana de verdad la óptima?

*Sprint 16 · 26/11/2026*

## El banco

`scripts/strategy-bench.mjs` (con `src/simulation/StrategyBench.ts`): en Mónaco, Monza, Silverstone y Barcelona, el coche
del jugador sale desde P10 con la óptima del optimizador y las 3 siguientes. Cada una se corre con el coche solo
(semilla 11) y con la parrilla completa, los rivales con sus planes de ES11 (semillas 11, 23, 37 y 51; en Mónaco, 8 semillas, porque allí el azar pesa más). El tiempo real va
desde que se apaga el semáforo hasta la meta. Unos 40 minutos (más 25 para las 8 de Mónaco); los resultados están en `docs/es12-banco.json`.

**Semilla.** La preparación de la carrera se hace al crear la simulación, antes de fijar la semilla, y usaba azar sin
semilla: la misma carrera daba tiempos distintos (hasta ±25 s). El banco rehace la preparación con la semilla (como las
huellas de carrera) y ahora la misma carrera sale idéntica.

## Lo que el modelo no contaba: calibración

Con el coche solo, la carrera tardaba entre un 0,3 % y un 1,15 % más que la previsión. Vuelta a vuelta salía de tres cosas
que el optimizador no cuenta:

- **El ritmo del coche:** las curvas de ES1 se midieron con el primer coche de la parrilla; el de P10 va unas décimas por
  vuelta más lento (de 0,2 s en Mónaco a 0,7 s en Monza y Silverstone).
- **La salida parada:** la primera vuelta cuesta unos 4 s más.
- **La vuelta de salida de boxes con el neumático frío:** de 0 a 1,7 s más por parada.

El optimizador acepta ahora esos tres datos (`paceOffsetSec`, `startLossSec`, `outLapSec`; sin ellos, 0, como antes). El
banco los mide para su coche en cada circuito con una carrera completa en solitario con la 5.ª estrategia del optimizador
(que no se compara) y los usa en la previsión:

| Circuito | Ritmo (s/vuelta) | Salida (s) | Vuelta fría (s/parada) |
|---|---|---|---|
| Mónaco | 0,20 | 3,7 | 0,6 |
| Monza | 0,73 | 4,4 | 0,0 |
| Silverstone | 0,71 | 4,5 | 1,2 |
| Barcelona | 0,53 | 4,6 | 1,7 |

## Con el coche solo: ¿acierta el modelo?

| Circuito | Óptima | 2.ª | 3.ª | 4.ª |
|---|---|---|---|---|
| Mónaco | +0,07 % | −0,02 % | +0,03 % | −0,09 % |
| Monza | +0,16 % | +0,15 % | +0,14 % | +0,14 % |
| Silverstone | +0,02 % | +0,06 % | +0,02 % | +0,06 % |
| Barcelona | +0,04 % | +0,19 % | +0,19 % | −0,01 % |

Con la calibración, todas a menos del 0,2 %.

## Con la parrilla: ¿gana la óptima?

Tiempo de cada carrera (s) por semilla 11 / 23 / 37 / 51 (x: sin acabar):

| Circuito | Óptima | 2.ª | 3.ª | 4.ª |
|---|---|---|---|---|
| Mónaco | 5750 / 5751 / 5807 / 6391 | 5760 / x / 5762 / 5773 | 5752 / 6115 / 5793 / 6388 | 5762 / 5768 / 5766 / 6392 |
| Monza | 4371 / 4317 / 4396 / 4721 | 4377 / 4330 / 4409 / 4731 | 4381 / 4328 / 4402 / 4726 | 4379 / 4331 / 4402 / 4384 |
| Silverstone | 4700 / 4651 / 4728 / 5031 | 4693 / 4663 / 4728 / 4716 | 4702 / 4654 / 4731 / 5034 | 4697 / 4658 / 4728 / 5034 |
| Barcelona | 5005 / 5032 / 5029 / 5005 | 4991 / 5033 / 5030 / 5309 | 5005 / 5042 / 5059 / 5309 | 5008 / 5039 / 5031 / 5307 |

Con la parrilla, el azar de carrera pesa mucho más que la diferencia entre estrategias: con la semilla 51 hay un incidente
grande que suma unos 300 s a casi todas, y la estrategia que por suerte está parando en ese momento se lo ahorra. Por eso
la media (lo que pide el contrato) sale dominada por la suerte: la óptima pierde de media en Mónaco, Monza y Silverstone.

Comparando carrera a carrera con la misma semilla (solo las que acaban las dos; mediana de las diferencias, óptima menos
alternativa; negativo: gana la óptima):

| Circuito | frente a la 2.ª | frente a la 3.ª | frente a la 4.ª |
|---|---|---|---|
| Mónaco (8 semillas) | +3,1 (5 parejas) | −0,7 (7) | −8,0 (6) |
| Monza | −11,3 | −7,9 | −6,4 |
| Silverstone | +3,5 | −3,0 | −1,9 |
| Barcelona | −1,0 | −20,4 | −5,6 |

La óptima gana o empata (a menos de 5 s) en las 12 comparaciones.

**Tráfico.** Con la parrilla, la carrera de la óptima tarda de mediana lo previsto o poco más (Mónaco +18 s, Monza +6 s,
Silverstone 0 s) y en Barcelona 58 s menos (con rivales delante, el rebufo ayuda en las rectas). El optimizador cuenta la
carrera sin tráfico; el efecto del tráfico en la salida ya va en la previsión (ES5), pero no el de después de cada parada
ni el desgaste mayor del neumático rodando en grupo (ES11). Queda apuntado como tarea para el plan del jugador.

## Con la salida de GP6 (18/12/2026)

La salida ya depende de cada coche (reacción, tracción, prudente, normal o agresiva, toques en la curva 1) y los
neumáticos llegan a la parrilla calientes tras la vuelta de formación. Con el permiso del usuario («Sí a todo») se volvió
a lanzar `scripts/strategy-bench.mjs` (unas 2 horas esta vez). Calibración nueva:

| Circuito | Ritmo (s/vuelta) | Salida (s) | Vuelta fría (s/parada) |
|---|---|---|---|
| Mónaco | 0,03 | 4,3 | 0,6 |
| Monza | 0,60 | 4,8 | 0,4 |
| Silverstone | 0,74 | 4,9 | 0,5 |
| Barcelona | 0,30 | 5,6 | 1,2 |

Con el coche solo, el tiempo real frente al previsto:

| Circuito | Óptima | 2.ª | 3.ª | 4.ª |
|---|---|---|---|---|
| Mónaco | +0,01 % | +0,00 % | −0,01 % | −0,01 % |
| Monza | +0,02 % | +0,06 % | +0,01 % | +0,03 % |
| Silverstone | −0,14 % | −0,12 % | −0,12 % | −0,11 % |
| Barcelona | −0,01 % | −0,02 % | −0,01 % | −0,01 % |

Con la parrilla, el tráfico y la salida siguen pesando más que la diferencia entre estrategias; el test vuelve a pasar
entero (5 de 5).

## Qué queda del contrato

- Caso 2 (con el coche solo, a menos del 1 %): **cumple** con la calibración (todas a menos del 0,2 %).
- Caso 3: el usuario decide medirlo por parejas con la mediana (26/11/2026, «Por parejas, con la mediana»), con empate hasta
  5 s y al menos 3 parejas: **cumple** en los cuatro circuitos.

## Puesta al día con MD25 (03/12/2026)

Con la diferencia real entre compuestos y el estrés de cada circuito (MD25), el banco se ha vuelto a correr. Las óptimas
son ahora de una o dos paradas y las mejores estrategias quedan a pocos segundos unas de otras. Mediana carrera a carrera
(óptima menos alternativa; negativo: gana la óptima; entre paréntesis, parejas):

| Circuito | Óptima | frente a la 2.ª | frente a la 3.ª | frente a la 4.ª |
|---|---|---|---|---|
| Mónaco | 2 paradas (medio → blando → medio, vueltas 30, 49) | −6,8 (8) | −27,5 (7) | −9,2 (7) |
| Monza | 1 parada (blando → duro, vuelta 18) | −26,9 (4) | +5,1 (4) | −27,0 (4) |
| Silverstone | 1 parada (medio → duro, vuelta 19) | −0,5 (4) | −9,9 (4) | −3,0 (4) |
| Barcelona | 2 paradas (medio → medio → duro, vueltas 22, 43) | +3,7 (4) | −4,4 (4) | +8,5 (4) |

Con el coche solo, la previsión se desvía de la carrera entre 2 y 7 s según la estrategia (en Monza, medio → duro va
6,2 s más rápida de lo previsto), y con márgenes tan pequeños eso basta para cambiar el orden. El usuario decide el
03/12/2026 («A») subir el margen del caso 3 a 10 s y apuntar una tarea para buscar y corregir esa desviación. Con 10 s
**cumple** en los cuatro circuitos.

## Puesta al día con MD29 (05/12/2026)

La desviación de la previsión tenía tres causas (detalle en `docs/md29-prevision.md`): las curvas eran de un piloto que
cuida mucho el neumático (ahora se usan las del coche del banco), la suerte en el servicio de boxes (ahora dura siempre la
media en el banco) y el tráfico al salir de cada parada (ahora el plan con la parrilla suma lo medido en cada circuito,
`src/data/stopTraffic.ts`). El banco corre 8 semillas en cada circuito. Mediana carrera a carrera (óptima menos
alternativa; negativo: gana la óptima; entre paréntesis, parejas):

| Circuito | Óptima | frente a la 2.ª | frente a la 3.ª | frente a la 4.ª |
|---|---|---|---|---|
| Mónaco | 2 paradas (duro → blando → medio, vueltas 35, 51) | +6,1 (8) | −10,0 (8) | −0,7 (8) |
| Monza | 1 parada (blando → duro, vuelta 15) | −11,3 (8) | −2,1 (8) | −3,7 (8) |
| Silverstone | 2 paradas (medio → medio → duro, vueltas 16, 32) | +2,5 (8) | −1,7 (8) | +0,7 (8) |
| Barcelona | 2 paradas (medio → medio → duro, vueltas 19, 38) | +0,8 (8) | −4,2 (8) | −2,0 (8) |

Con el coche solo, todas a 4,4 s o menos de la previsión (antes, hasta 7,3 s). En Mónaco gana por 6,1 s el plan que para
más tarde, que adelanta mientras paran los rivales; el plan no sabe cuándo paran ellos. El usuario decide el 04/12/2026
(«Sí, a 7 s») bajar el margen del caso 3 de 10 s a 7 s: **cumple** en los cuatro circuitos.

## Calibración con cuatro estrategias (19/12/2026)

Con la salida de GP6, MD29.3 y MD31 fallaban en Silverstone: con el coche solo, las cuatro estrategias iban entre 5,4 y
6,5 s más rápidas que la previsión (el máximo es 3 s). Las carreras no habían cambiado (el mismo tiempo que en el Sprint
18); lo que se movía era la calibración. La medía una sola estrategia, la 5.ª del optimizador, y con la salida de GP6 la
de salir con blando subió al 4.º puesto y la 5.ª pasó a ser duro → blando → medio (vueltas 27 y 36).

El ritmo del coche frente a las curvas no es fijo: baja a medida que avanza la carrera y sube con el neumático viejo. Con
una primera tanda de 27 vueltas, el ritmo medido salía 0,74 s por vuelta, y las estrategias que se comparan van a 0,58:
en 52 vueltas, unos 6 s de más en la previsión. Con el visto bueno del usuario («Sí, cámbialo»), la calibración es ahora
la mediana de las estrategias 5.ª a 8.ª (`calibrateMedian` en `src/simulation/StrategyBench.ts`), que siguen sin
compararse. Se volvió a lanzar `scripts/strategy-bench.mjs`, un proceso por circuito (unos 40 minutos).

| Circuito | Ritmo (s/vuelta) | Salida (s) | Vuelta fría (s/parada) |
|---|---|---|---|
| Mónaco | 0,03 | 4,4 | 0,7 |
| Monza | 0,60 | 4,9 | 0,4 |
| Silverstone | 0,65 | 4,7 | 0,5 |
| Barcelona | 0,26 | 5,4 | 1,4 |

Con el coche solo, el tiempo real menos el previsto, en segundos:

| Circuito | Óptima | 2.ª | 3.ª | 4.ª |
|---|---|---|---|---|
| Mónaco | +0,3 | −0,5 | −1,2 | −1,1 |
| Monza | +0,9 | +2,2 | +0,2 | +1,0 |
| Silverstone | −1,8 | −1,2 | −1,0 | −0,7 |
| Barcelona | +1,7 | +1,2 | +1,7 | +1,6 |

Todas a 2,2 s o menos (antes, hasta 6,5 s en Silverstone). Las carreras con la parrilla no dependen de la calibración, así
que el tráfico, las semillas y las medianas por parejas siguen como en la sección de GP6.
