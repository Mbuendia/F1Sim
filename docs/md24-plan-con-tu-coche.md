# MD24 — Tu plan, con tu coche y con tráfico

*Sprint 17 · 30/11/2026*

## Decisión

El 30/11/2026 el usuario elige la opción A («Sí, adelante»): el plan de carrera calcula con tu coche y con tráfico,
mediante una regla ajustada con el banco del motor, sin correr ninguna carrera al abrir el plan.

## Qué pasaba

El optimizador calculaba con las curvas de neumáticos medidas con un coche de referencia, solo en pista. ES12 midió lo
que eso no cuenta:

- el ritmo de cada coche;
- la salida parada;
- la vuelta de salida de boxes con el neumático frío.

Con esos tres datos la previsión acierta, pero el plan del jugador no los usaba. El tráfico (el neumático dura menos en
grupo) solo lo contaban los planes de los rivales (ES11).

## Qué hay

- **Tu ritmo** (`src/simulation/PlanCalibration.ts`): es la base del circuito más la vuelta de referencia multiplicada
  por tres cosas que mueven el ritmo en el motor:
  - el agarre del chasis en ese circuito (la mezcla de curvas lentas y rápidas del trazado);
  - el piloto (talento, palmarés y regularidad, con los pesos del motor);
  - la potencia del motor.

  Los coeficientes se ajustaron con carreras en solitario de cinco coches en cuatro circuitos. El error queda en 0,2 s
  por vuelta como mucho.
- **La salida parada:** la base del circuito más lo que suma cada puesto más atrás en la parrilla (de 0,08 a 0,12 s por
  puesto).
- **La vuelta fría:** la del circuito, por parada.
- **El tráfico:** según el tercio de la parrilla desde el que sales, el neumático dura lo mismo que en los planes de los
  rivales: igual delante, un 10 % menos desde la mitad y un 20 % menos desde atrás.
- **Las bases de cada circuito** (`src/data/planCalibration.ts`): las mide `scripts/build-plan-calibration.mjs` en los 23
  circuitos, con carreras en solitario de los coches que salen P1, P5, P10, P15 y P20. Tarda unos 6 minutos.
- **La pantalla del plan:**
  - la óptima, las demás estrategias y el tiempo del plan salen con tu coche;
  - la pestaña «Estrategias» dice lo que cuenta: «Con tu coche: +1,3 s por vuelta · salida +5,0 s · vuelta fría +2,4 s por
    parada · tráfico: el neumático dura un 10 % menos».

  Vale en el anfitrión y en el invitado.
- **Lo que no cambia:** el motor, los planes de los rivales y la carrera libre.

## Lo que dicen los tests (test MD24)

- **Tu coche:**
  - el tiempo previsto suma exactamente tu ritmo por vuelta, la salida y la vuelta fría de cada parada;
  - un coche más lento da más tiempo;
  - la salida crece con cada puesto más atrás;
  - con los mismos datos sale lo mismo;
  - hay base en los 23 circuitos.
- **El tráfico:**
  - los factores son los de los rivales y desde delante no cambia nada;
  - desde atrás, cada compuesto aguanta menos vueltas, ninguna tanda del plan pasa de esa vida y la carrera tarda más en
    los 23 circuitos;
  - en 16 de los 23 las paradas llegan antes o hay más. En los otros 7 la mejor estrategia pasa a compuestos más duros,
    porque el blando cae antes (por ejemplo, en Monza deja de ser de dos paradas con blando y pasa a una con medio y
    duro).
- **Acierta más:** en el banco de ES12, con tu coche solo, el error entre el tiempo previsto y el de la carrera simulada
  queda así:

  | Circuito | Desde P10 (antes) | Desde P18 (antes) |
  |---|---|---|
  | Mónaco | 0,12 % (0,43 %) | 0,20 % (1,28 %) |
  | Monza | 0,28 % (1,14 %) | 0,14 % (1,67 %) |
  | Silverstone | 0,05 % (0,98 %) | 0,17 % (1,69 %) |
  | Barcelona | 0,02 % (0,93 %) | 0,15 % (1,73 %) |

- **La pantalla:** dice lo que cuenta en el anfitrión y en el invitado. Los rivales y la carrera libre siguen igual.
- **El motor:** no sabe nada de esto y da lo mismo con la misma semilla.

## Probado en el juego

Empecé un Desafío nuevo con el Williams y abrí el plan del primer Gran Premio (Baréin, 57 vueltas, Albonjour desde P10).

- **Antes:** la óptima era medio 21 → blando 12 → blando 12 → blando 12, de unas 1 h 31 min.
- **Después:** la óptima es medio 16 → blando 10 → medio 16 → medio 15, de unas 1 h 33 min. El tráfico acorta las tandas
  del blando de 12 a 10 vueltas y el tiempo ya es el de su coche.
- **La línea «Con tu coche»** sale debajo de las estrategias.
- **En el móvil:** no hay desplazamiento horizontal.

## Capturas

`docs/md24/` contiene:

- el plan antes y después en escritorio (`plan-antes-escritorio.png` y `plan-despues-escritorio.png`) y en el móvil
  (`plan-antes-movil.png` y `plan-despues-movil.png`);
- la línea de lo que cuenta (`plan-despues-linea.png`).
