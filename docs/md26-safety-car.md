# MD26 — Safety Car con la frecuencia real

Sprint 17. Alcance y contrato aprobados por el usuario el 03/12/2026 (opción A, «Sí, adelante con A»).

## Antes

El motor sacaba el Safety Car de los coches que se paraban en pista, pero casi no se paraban (de 0,1 a 0,5 abandonos por
carrera, solo por averías), el VSC solo podía salir en las 5 últimas vueltas y la decisión de Safety Car en un abandono era la
regla fija `incident.id % 5`. Con 8 carreras por circuito: Hungría 50 % de Safety Car (real 13 %), Interlagos 13 % (real
86 %), Yeda 25 % (real 100 %) y casi ningún VSC. Las probabilidades reales de ES4 (`src/data/safetyCarOdds.ts`) solo las usaban
el optimizador y la ficha.

## El cálculo (`src/simulation/IncidentRates.ts`)

`safetyCarOdds.ts` da el % de carreras con al menos un Safety Car (p_SC) y con al menos un VSC (p_VSC). Si los incidentes
llegan al azar, P(al menos uno) = 1 − e^(−λ), así que cada carrera tiene λ_SC = −ln(1 − p_SC) incidentes que acaban en Safety
Car y λ_VSC = −ln(1 − p_VSC) que acaban en VSC. Yeda tiene 100 % de Safety Car: se limita al 95 % para que el ritmo no sea
infinito.

- **Dirección de Carrera** (`SafetyCarModel.evaluateResponse`): como siempre, un accidente saca el Safety Car; un coche
  parado sin accidente (avería, trompo con el coche calado) saca el VSC, salvo 1 de cada 10, que no tiene sitio seguro donde
  apartarse y saca Safety Car (en Spa, que no tiene VSC en su historial, siempre Safety Car). En las 5 últimas vueltas
  prefiere el VSC. Siguen las reglas de siempre: bandera roja con un accidente grave o tres incidentes, Safety Car con dos a
  la vez y, con el Safety Car en pista, nada nuevo. Ya no se usa la regla fija `incident.id % 5`.
- **Cuántos accidentes y coches parados**: con e = parte de la carrera antes de las 5 últimas vueltas y s = 1/10, los
  accidentes C y los coches parados S por carrera cumplen e·(C + s·S) = λ_SC y e·(1 − s)·S + (1 − e)·(C + S) = λ_VSC.
- **Errores de pilotaje** (`neutralization.rollDriverError`): en cada vuelta del líder, con la probabilidad que falta tras
  las averías esperadas (fiabilidad del equipo y suerte del piloto: el 15 % de las averías es un accidente y el 80 % un coche
  parado), un coche al azar tiene un accidente (se prefieren los que están donde no hay escapatoria de asfalto; si no hay
  ninguno, como casi siempre en Interlagos, en la escapatoria) o hace un trompo y se queda calado. El ritmo de un Gran Premio
  se reparte entre sus vueltas oficiales (una sprint no se lleva los incidentes de una carrera entera) y es para una parrilla
  de 20: con menos coches inscritos, menos errores. El banco de estrategia de ES12 corre sin ellos (mide la previsión).
- **Azar con semilla**: los errores y Dirección de Carrera tienen su propio flujo, que depende de la semilla y del circuito
  (si dependiera solo de la semilla, todos los circuitos sacarían las mismas tiradas). Misma semilla y circuito, mismos
  incidentes. El aviso de abandono y las tiradas del d20 ya no llevan `Date.now()` en su identificador, sino el reloj de la
  carrera.

## Resultado

Real: `safetyCarOdds.ts`. Modelo: `simulateNeutralizations` con 5.000 carreras. Banco: 12 carreras completas por circuito con
la parrilla entera (`node scripts/sc-bench.mjs`, semillas 1000 en adelante, `docs/md26-banco.json`, 2026-12-03). Con 12 carreras,
cada % del banco tiene un margen de unos ±14 puntos.

| Circuito | SC real | SC modelo | SC banco | VSC real | VSC modelo | VSC banco | Coches parados por carrera | Abandonos por carrera (banco) |
|---|---|---|---|---|---|---|---|---|
| Circuit de Barcelona-Catalunya | 50 % | 51 % | 50 % | 13 % | 14 % | 25 % | 0,83 | 1,1 |
| Autodromo Nazionale Monza | 50 % | 50 % | 42 % | 38 % | 38 % | 50 % | 1,17 | 1,3 |
| Silverstone Circuit | 78 % | 78 % | 75 % | 22 % | 23 % | 42 % | 1,76 | 2,1 |
| Circuit de Spa-Francorchamps | 50 % | 51 % | 42 % | 0 % | 0 % | 0 % | 0,69 | 0,7 |
| Circuit de Monaco | 29 % | 29 % | 25 % | 43 % | 44 % | 42 % | 0,90 | 1,1 |
| Red Bulla Ring | 50 % | 51 % | 67 % | 40 % | 39 % | 42 % | 1,20 | 1,4 |
| Autódromo José Carlos Pace | 86 % | 86 % | 67 % | 57 % | 56 % | 50 % | 2,81 | 2,8 |
| Suzuka International Racing Course | 50 % | 50 % | 58 % | 33 % | 33 % | 17 % | 1,09 | 1,1 |
| Circuit Zandvoort | 60 % | 61 % | 75 % | 60 % | 59 % | 42 % | 1,83 | 1,9 |
| Las Vegas Strip Circuit | 33 % | 33 % | 25 % | 67 % | 66 % | 58 % | 1,51 | 1,4 |
| Bahrain International Circuit | 63 % | 63 % | 58 % | 50 % | 50 % | 50 % | 1,69 | 1,4 |
| Baku City Circuit | 67 % | 67 % | 83 % | 50 % | 49 % | 58 % | 1,80 | 3,1 |
| Albert Park Circuit | 67 % | 66 % | 58 % | 67 % | 66 % | 50 % | 2,22 | 1,3 |
| Miami International Autodrome | 50 % | 51 % | 50 % | 75 % | 75 % | 75 % | 2,08 | 2,3 |
| Shanghai International Circuit | 50 % | 50 % | 67 % | 50 % | 50 % | 58 % | 1,39 | 1,8 |
| Jeddah Corniche Circuit | 100 % | 95 % | 92 % | 50 % | 50 % | 8 % | 3,69 | 3,3 |
| Marina Bay Street Circuit | 67 % | 67 % | 67 % | 33 % | 33 % | 33 % | 1,51 | 1,8 |
| Lusail International Circuit | 67 % | 68 % | 75 % | 67 % | 66 % | 58 % | 2,22 | 2,6 |
| Yas Marina Circuit | 38 % | 39 % | 42 % | 50 % | 49 % | 42 % | 1,17 | 1,3 |
| Hungaroring | 13 % | 13 % | 17 % | 25 % | 26 % | 17 % | 0,43 | 0,4 |
| Autódromo Hermanos Rodríguez | 60 % | 60 % | 83 % | 60 % | 59 % | 42 % | 1,83 | 2,1 |
| Circuit Gilles-Villeneuve | 83 % | 82 % | 67 % | 33 % | 34 % | 25 % | 2,17 | 2,3 |
| Circuit of the Americas | 29 % | 30 % | 33 % | 43 % | 43 % | 42 % | 0,90 | 1,1 |

Error medio del banco: **8,7 puntos** en Safety Car y **9,7 puntos** en VSC. Bandera roja en 11 de 276
carreras; 1,7 abandonos por carrera de media (en la F1 reciente, unos 2).
