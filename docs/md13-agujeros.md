# MD13 — Agujeros del reglamento

*Sprint 17 · 28/11/2026*

## Decisión

El 28/11/2026 el usuario aprueba el alcance y el contrato («Sí, adelante»). Los agujeros son solo del Desafío. La
sanción es una multa más la pérdida de confianza de la junta; no se quitan puntos del campeonato, porque el juego no
sabe restarlos.

## Qué hay

- **El catálogo** (`src/data/loopholes.ts`) tiene 10 ideas de parodia, como «El fondo plano que se dobla», «La batería
  que cuenta mal los julios» o «Las llantas ventilador». Cada una da ritmo, de +0,002 a +0,004 (del orden de las mejores
  ventajas de MD5), y tiene un riesgo de protesta de entre el 6 % y el 16 % por Gran Premio.
- **Agujeros por reglamento** (`src/simulation/Loopholes.ts`): cada reglamento esconde dos o tres. Los elige la semilla
  de la partida junto con el reglamento, ya sea el del año (MD11) o el votado (MD12). Con el reglamento siguiente, los de
  antes dejan de contar, incluida la investigación que estuviera a medias.
- **Investigar:**
  - Cuesta 1 M y dura dos Grandes Premios.
  - Al acabar, encuentra un agujero (un 70 % de las veces) o nada.
  - Solo hay una investigación a la vez.
- **Explotarlo:** el agujero da su ritmo a tu coche en la carrera y en la simulación rápida. Si dejas de explotarlo,
  deja de dar ritmo.
- **Tras cada Gran Premio en que lo explotas:**
  - Los rivales pueden copiarlo (un 12 % de las veces); entonces tu ventaja se queda en la mitad.
  - Pueden protestar. La probabilidad es el riesgo del agujero más un 4 % por cada Gran Premio que ya lo has usado.
  - Si protestan, decide la federación:
    - legal (40 %): lo sigues usando y no vuelven a protestar;
    - prohibido (35 %): deja de dar ritmo;
    - sanción (25 %): lo prohíbe, te multa con 2 M y la junta te quita 10 puntos de confianza.
- **Dónde se ve:**
  - El centro de gestión tiene una tarjeta nueva, «Agujeros del reglamento · FAI 2027». En ella investigas, ves lo
    encontrado con su ritmo y su riesgo, lo explotas o lo dejas, y ves el veredicto.
  - Rebufo publica la protesta (con la reacción de un rival, de la federación, de la prensa…) y la copia.
  - La crónica apunta lo encontrado, lo prohibido y las sanciones.
  - Las cuentas tienen un concepto nuevo, «Agujeros del reglamento», para la investigación y la multa.

## Probado en el juego

Partí de la partida del Desafío de MD12, con el Haasta Luego al empezar 2027 con el reglamento votado
`temporada-2027+energia-mas`. Jugué en rondas rápidas e investigué cuatro veces (4 M en total):

- **Lo que encontré:** «El fondo plano que se dobla» (+0,40 % de ritmo, 16 % de riesgo), «El escape que sopla de lado»
  y «Las llantas ventilador». A la vez se acabó lo que había por encontrar en ese reglamento.
- **Lo que pasó al explotar el fondo plano:**
  - Lo exploté cinco Grandes Premios. Haas ya iba bien antes por sus ventajas de MD5 (5.º, 3.º y 4.º), y con el
    agujero ganó dos veces.
  - Después llegó la protesta y la federación lo prohibió.
  - La tarjeta lo marca como «Prohibido: ya no da ritmo».
  - Rebufo publicó dos mensajes de la protesta, y la crónica apuntó los tres hallazgos y «Prohibido».
- **En el móvil** no hay desplazamiento horizontal.

## Capturas

`docs/md13/`: la tarjeta con el agujero explotado y su riesgo, y la tarjeta tras la protesta con el agujero prohibido,
cada una en escritorio y en móvil.
