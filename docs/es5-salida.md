# ES5 — Neumático de salida y posición en pista

*Sprint 16 · 26/11/2026*

## Qué se mide

`src/simulation/StartGains.ts` simula salidas con el propio motor: la parrilla completa, la vuelta de formación, el
semáforo y cinco vueltas. Nuestro coche sale desde **P3**, **P10** y **P17** (delante, en medio y detrás) con blando,
medio y duro; los rivales salen con el neumático que elige el motor. De cada caso se apunta:

- los puestos ganados (o perdidos) al acabar la primera vuelta y la quinta;
- los segundos que se pierden (o se ganan, con el rebufo) en el tráfico en esas cinco vueltas, frente a la misma salida
  con el coche solo en pista.

La salida del motor no depende de la semilla (con 11, 23 y 37 sale exactamente lo mismo), así que basta una
simulación por caso.

**Desde GP6 (18/12/2026, Sprint 20).** La salida ya depende de la semilla: cada coche reacciona y tracciona distinto,
los rivales eligen salida prudente, normal o agresiva, y hay toques en la curva 1. La tabla sigue con una simulación
por caso (semilla 11), así que cada celda lleva algo de ruido. Dos cambios en la medida: el compuesto se monta antes
de la vuelta de formación (como en el juego, donde se elige en el plan), para que llegue a la parrilla caliente como
los demás; y el coche medido no se rompe ni se estrella al azar (las tiradas se hacen igual, así que la carrera de los
demás no cambia). Unos 45 s por circuito (unos 17 minutos los 23).

## Cómo volver a medir

```
node scripts/build-start-gains.mjs [circuito…]
```

Unos 30 s por circuito (unos 12 minutos los 23). Guarda `src/data/startGains.json`. Hay que relanzarlo si cambia la
salida, los neumáticos o el tráfico del motor: el test `start-tyre-es5` vuelve a medir un caso y avisa si no coincide.

## Cómo se usa

- `src/data/startGains.ts` (`startEffect`): el efecto de un compuesto desde una posición, interpolado entre P3, P10 y
  P17 (fuera de ese rango, la más cercana).
- El optimizador (`optimizeStrategy` con `gridPosition`) suma a cada estrategia los segundos de tráfico medidos para
  su neumático de salida. Sin posición de salida da lo mismo que antes (ES3 y ES4).
- **Plan de carrera:** cada coche ordena las estrategias con su posición de salida y enseña la frase de la salida
  («Saliendo desde P10, en la primera vuelta: con blando gana 5 puestos…»).
- **Ficha del circuito:** la misma frase para P10.

## Lo que sale

Los rivales salen con medio, así que el medio ni gana ni pierde puestos. El blando gana varios (desde P10, 5 en
Barcelona y 7 en Monza) porque en el motor es más de 1 s por vuelta más rápido y entra antes en temperatura; el duro
puede perder muchos (10 en Barcelona) por salir frío. Los segundos de tráfico son pequeños y a veces negativos: con la
parrilla delante, el rebufo ayuda.

**Desde GP6 (18/12/2026).** Con la salida nueva, la media de los 23 circuitos en la primera vuelta es: desde P10,
blando +0,5 puestos, medio −0,6 y duro −1,7 (antes +2,9, 0 y −5,4); desde P3, +0,3, −1,0 y −2,1; desde P17, +2,4,
+0,7 y −0,6. El blando sigue siendo el que más gana y el duro el que más pierde, pero la diferencia es menor: los
neumáticos llegan a la parrilla calientes después de la vuelta de formación, y la reacción y los toques de cada
salida pesan tanto como el compuesto. Desde P10 en Barcelona: blando +1, medio −1, duro −2; en Monza: +1, +3, +1.
