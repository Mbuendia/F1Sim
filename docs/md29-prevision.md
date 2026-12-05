# MD29 — Previsión del plan que acierta el orden de estrategias parecidas

Sprint 17. Alcance y contrato aprobados por el usuario el 04/12/2026 (opción A, «Sí, adelante con A»); ampliado ese día
para contar el tráfico de cada parada («Sí, sigue con A»). Margen de ES12.3 a 7 s («Sí, a 7 s», 04/12/2026) y de MD29.3
a 5 s («A, MD29.3 a 5 s», 05/12/2026). Test: `tests/modules/strategy-md29.mjs`.

## La causa

Con la diferencia real entre compuestos (MD25) las mejores estrategias quedan a pocos segundos, y la previsión se desviaba
de la carrera hasta 7 s según la estrategia. Había tres causas:

1. **El desgaste de cada piloto.** Las curvas de los neumáticos (ES1) se midieron con el primer coche de la parrilla, cuyo
   piloto cuida mucho el neumático (`tireManagement` 0,92). El motor gasta el neumático de cada piloto con el factor
   `1 − (tireManagement − 0,80) × 1,5`. El coche del banco (`tireManagement` 0,84) lo gasta un 14,6 % más por vuelta, así
   que sus tandas tienen que ser más cortas que las del plan. Ahora el plan y el banco usan las curvas del piloto: la fase
   plana y la vida se dividen entre su factor y la degradación se multiplica (`PlanCalibration.tyreWearFactor` y
   `driverWearCurves`). La pantalla del plan lo dice («Tu piloto gasta el neumático un 15 % más que el de referencia»).
2. **La suerte en boxes.** El servicio de cada parada va de 1,8 a 8 s al azar, así que dos estrategias iguales podían
   separarse 6 s solo por eso. En el banco, el servicio del coche del jugador dura siempre la media (2,96 s,
   `BENCH_SERVICE_SEC`): el banco mide la estrategia, no la suerte. La carrera no cambia.
3. **El tráfico de cada parada.** Con la parrilla, cada parada de más deja al coche detrás de otros que cuesta adelantar.
   `scripts/build-stop-traffic.mjs` lo mide en los 23 circuitos: corre la mejor estrategia y la de una parada más con el
   coche solo y con la parrilla (6 semillas) y se queda con la mediana de lo que pierde de más. El resultado está en
   `src/data/stopTraffic.ts` y las carreras en `docs/md29-paradas.json`. Donde más se pierde es en Mónaco (17,2 s por
   parada), Hungaroring (10,6), Bakú (6), Las Vegas (5,4), Miami (5,2) y Barcelona (4); en once circuitos, entre ellos
   Monza y Spa, nada. El optimizador lo suma a cada parada solo cuando se le pasa (`stopTrafficSec`): lo hacen el plan
   del juego y el banco con la parrilla, no los planes de los rivales ni la carrera.

Además, el banco corre ahora 8 semillas en cada circuito: con 4, un accidente de un minuto decidía la mediana.

## Antes y después

Con el coche solo: lo que la carrera se desvía de la previsión (s), de la óptima a la 4.ª.

| Circuito | Antes | Después |
|---|---|---|
| Mónaco | +0,6 / +1,9 / −1,1 / +1,4 | +0,4 / +4,4 / +0,6 / −1,9 |
| Monza | +0,2 / −2,2 / −6,2 / −1,8 | +1,3 / +2,6 / −0,4 / −0,0 |
| Silverstone | +6,7 / +7,3 / +2,4 / −1,4 | +0,3 / +0,4 / +0,8 / +0,8 |
| Barcelona | −0,5 / +1,8 / +3,7 / −4,5 | −2,2 / −2,2 / −1,8 / −2,6 |

Con la parrilla: mediana carrera a carrera de la óptima menos cada alternativa (s; negativo: gana la óptima; entre
paréntesis, parejas que acaban las dos).

| Circuito | Óptima antes | Antes | Óptima después | Después |
|---|---|---|---|---|
| Mónaco | 2 paradas (medio → blando → medio, 30, 49) | −6,8 (8) / −27,5 (7) / −9,2 (7) | 2 paradas (duro → blando → medio, 35, 51) | +6,1 (8) / −10,0 (8) / −0,7 (8) |
| Monza | 1 parada (blando → duro, 18) | −26,9 (4) / +5,1 (4) / −27,0 (4) | 1 parada (blando → duro, 15) | −11,3 (8) / −2,1 (8) / −3,7 (8) |
| Silverstone | 1 parada (medio → duro, 19) | −0,5 (4) / −9,9 (4) / −3,0 (4) | 2 paradas (medio → medio → duro, 16, 32) | +2,5 (8) / −1,7 (8) / +0,7 (8) |
| Barcelona | 2 paradas (medio → medio → duro, 22, 43) | +3,7 (4) / −4,4 (4) / +8,5 (4) | 2 paradas (medio → medio → duro, 19, 38) | +0,8 (8) / −4,2 (8) / −2,0 (8) |

Con el coche solo, la mayor desviación baja de 7,3 s a 4,4 s, y en Silverstone, Monza y Barcelona todas quedan a menos
de 3 s. Con la parrilla, la peor comparación baja de +8,5 s a +6,1 s, y ES12.3 cumple con 7 s.

## Lo que queda

- **Mónaco con la parrilla (+6,1 s).** Entre dos planes de dos paradas gana el que para más tarde (vueltas 46 y 62 frente a
  35 y 51): quedarse fuera mientras paran los rivales sube puestos. El plan no sabe cuándo paran ellos; contarlo es un
  modelo de tráfico con los planes de los rivales, fuera de MD29.
- **Mónaco con el coche solo (+4,4 s).** Con este coche el duro va unos 0,35 s por vuelta más lento frente al blando y al
  medio de lo que dicen las curvas, medidas con otro coche: el error crece con la longitud de la tanda de duro (−1,9 s con
  28 vueltas, +0,4 s con 35, +4,4 s con 46). El desgaste del motor no depende del combustible. Queda como tarea nueva
  (MD31): medir la diferencia de ritmo entre compuestos de cada coche.
- La tabla del tráfico de cada parada sale de 6 carreras por circuito, con incidentes de más de un minuto; la mediana lo
  filtra, pero algún circuito puede estar desviado unos segundos. Se vuelve a medir con `node scripts/build-stop-traffic.mjs`
  (unos 70 minutos con 6 procesos).
