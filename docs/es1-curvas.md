# ES1 — Curvas de los neumáticos medidas con el motor (20/11/2026)

Cada curva sale de una tanda con un coche solo, sin rivales, con el depósito casi vacío (5 kg) y un juego nuevo, en el propio motor del juego. Se regeneran con `node scripts/build-tyre-curves.mjs` (unos 50 s los 23 circuitos) y quedan en `src/data/tyreCurves.json` (las fases, lo que usa el juego) y `src/data/tyreCurveLaps.json` (los tiempos de cada vuelta, aparte para no pesar en lo que se guarda al instalar); el test `tyre-curves-es1` vuelve a medir Bahréin y avisa si el motor ha cambiado.

- **Fase plana:** vueltas del neumático en las que pierde menos de 0,15 s respecto a su mejor vuelta.
- **Degradación:** lo que pierde por vuelta entre la fase plana y la caída.
- **Caída:** la vuelta en la que pierde de golpe más de 0,6 s o le queda menos del 25 % de vida. Es la vida que usan el muro, la ventana de paradas y los libres.
- **Combustible:** lo que cuesta cada kg por vuelta (de 105 a 5 kg, con el medio).

Desde MD25 (03/12/2026) cada circuito tiene su estrés de neumáticos real (Baja, Media, Alta o Extrema) y la diferencia de ritmo entre compuestos es la de la F1 (unos 0,3 a 0,5 s por salto); la vida cambia por el estrés y el trazado: el medio dura de 16 a 34 vueltas.

## Bahréin

Combustible: 1,68 s por cada 100 kg.

| Compuesto | Mejor vuelta | Fase plana | Degradación | Caída |
|---|---|---|---|---|
| Blando | 93,79 s | 3 vueltas | 0,163 s/vuelta | vuelta 10 |
| Medio | 94,28 s | 3 vueltas | 0,080 s/vuelta | vuelta 18 |
| Duro | 94,79 s | 3 vueltas | 0,039 s/vuelta | vuelta 31 |

Tiempos de cada vuelta (medio): 94,28 · 94,45 · 94,45 · 94,45 · 94,52 · 94,59 · 94,66 · 94,77 · 94,84 · 94,91 · 95,00 · 95,12 · 95,24 · 95,31 · 95,42 · 95,61 · 96,12 · 96,60 · 97,33

## Mónaco

Combustible: 1,37 s por cada 100 kg.

| Compuesto | Mejor vuelta | Fase plana | Degradación | Caída |
|---|---|---|---|---|
| Blando | 72,05 s | 9 vueltas | 0,084 s/vuelta | vuelta 19 |
| Medio | 72,55 s | 15 vueltas | 0,046 s/vuelta | vuelta 34 |
| Duro | 73,05 s | 27 vueltas | 0,023 s/vuelta | vuelta 58 |

Tiempos de cada vuelta (medio): 72,55 · 72,55 · 72,55 · 72,55 · 72,60 · 72,60 · 72,60 · 72,62 · 72,60 · 72,60 · 72,60 · 72,68 · 72,67 · 72,70 · 72,70 · 72,81 · 72,85 · 72,85 · 72,90 · 72,95 · 73,00 · 73,00 · 73,07 · 73,20 · 73,20 · 73,23 · 73,27 · 73,31 · 73,30 · 73,45 · 73,50 · 73,56 · 73,71 · 73,99 · 74,19 · 74,47 · 74,76 · 75,17 · 75,61

## Spa

Combustible: 1,83 s por cada 100 kg.

| Compuesto | Mejor vuelta | Fase plana | Degradación | Caída |
|---|---|---|---|---|
| Blando | 104,65 s | 4 vueltas | 0,185 s/vuelta | vuelta 9 |
| Medio | 105,00 s | 6 vueltas | 0,098 s/vuelta | vuelta 16 |
| Duro | 105,55 s | 12 vueltas | 0,059 s/vuelta | vuelta 28 |

Tiempos de cada vuelta (medio): 105,00 · 105,10 · 105,14 · 105,15 · 105,21 · 105,26 · 105,33 · 105,43 · 105,55 · 105,65 · 105,76 · 105,86 · 105,96 · 106,16 · 106,52 · 107,14 · 107,94

## Los 23 circuitos (vuelta de la caída)

| Circuito | Blando | Medio | Duro |
|---|---|---|---|
| barcelona | 13 | 22 | 39 |
| monaco | 19 | 34 | 58 |
| bahrain | 10 | 18 | 31 |
| spa | 9 | 16 | 28 |
| monza | 18 | 32 | 55 |
| silverstone | 11 | 19 | 33 |
| spielberg | 17 | 30 | 51 |
| interlagos | 16 | 28 | 48 |
| suzuka | 11 | 19 | 32 |
| zandvoort | 13 | 23 | 40 |
| las-vegas | 15 | 27 | 47 |
| baku | 14 | 25 | 42 |
| melbourne | 14 | 25 | 43 |
| miami | 12 | 22 | 39 |
| shanghai | 10 | 18 | 30 |
| jeddah | 12 | 22 | 38 |
| marina-bay | 12 | 22 | 37 |
| lusail | 10 | 18 | 31 |
| yas-marina | 13 | 23 | 41 |
| hungaroring | 14 | 25 | 44 |
| mexico-city | 17 | 31 | 54 |
| montreal | 15 | 27 | 47 |
| austin | 10 | 17 | 30 |
