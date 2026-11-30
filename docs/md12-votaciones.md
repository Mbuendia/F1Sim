# MD12 — Votaciones y federación

*Sprint 17 · 28/11/2026*

## Decisión

El 28/11/2026 el usuario aprueba el alcance y el contrato («Sí, adelante»). Las votaciones son solo del Desafío, y la
carrera profesional sigue con el reglamento de cada año (MD11). No hay «favores», porque no existen en el juego: para
convencer a otro equipo solo se paga. La escena del anuncio llegará con MD20; hasta entonces, el resultado sale en el
invierno, en la crónica y en Rebufo.

## Qué hay

- **La federación de parodia** (`src/data/federation.ts`), con su presidente, Don Fermín Banderín, y un catálogo de
  16 cambios. Cada cambio toca algo que el motor ya lee del reglamento:
  - **Motor y energía:** MGU-K a 300, 350 o 400 kW, y 7,5, 8,5 o 9,5 MJ por vuelta.
  - **Adelantamiento:** a menos de 0,8, 1 o 1,2 s.
  - **Mónaco:** una o dos paradas.
  - **Vuelta rápida:** con punto o sin él.
  - **Puntos:** hasta el 10.º o hasta el 12.º.
  - **Reglamento nuevo:** el cambio grande.

  Los cambios de la misma casilla se sustituyen: manda el último aprobado. La velocidad del pit lane no entra, porque el
  motor la toma fija de cada circuito y no del reglamento.
- **Las propuestas** (`src/simulation/Federation.ts`):
  - Desde el invierno de 2026, cada invierno trae dos o tres propuestas para el año siguiente.
  - Las elige la semilla de la partida: con la misma semilla, las mismas propuestas.
  - Cada propuesta es de una casilla distinta y nunca propone lo que ya hay.
  - Más o menos uno de cada siete años, una de ellas es el reglamento nuevo, y nunca dos años seguidos.
- **Cómo votan los equipos:**
  - Cada equipo vota según su puesto y su motor, con un poco de azar. Por ejemplo, los de atrás quieren puntos hasta el
    12.º y los de delante no; los de motor fuerte quieren más potencia.
  - El resultado de cada equipo es «Sí», «No» o «Duda».
  - Hacen falta 6 votos de 10, y el tuyo cuenta.
  - Si votas sí o no, puedes pagar 1,5 M a cada equipo indeciso para que vote como tú. El pago sale del saldo con el
    concepto «Federación».
  - Los indecisos que no has pagado los decide la semilla.
- **El reglamento del año siguiente:**
  - Lo aprobado entra en «FAI 2027» y se suma a lo de años anteriores.
  - La temporada guarda su perfil votado (por ejemplo, `temporada-2027+energia-mas`). Con él trabajan la carrera, la
    estratega, la simulación rápida (los puntos y la vuelta rápida) y las carreras guardadas.
  - Con el reglamento nuevo aprobado, la distancia de cada coche a la media se queda en la mitad ese año.
- **Dónde se ve:**
  - El invierno tiene un paso nuevo, «Federación», justo después de la silly season. Ahí están las propuestas, la
    postura de cada equipo, tus botones Sí, No y Me abstengo, a quién pagas y lo que cuesta. Al votar, sale el resultado.
  - Si empiezas la temporada sin votar, se vota igual y cuentas como abstención.
  - «Reglas: FAI 2027» aparece en la tarjeta de la siguiente carrera.
  - La presentación de la temporada enseña lo aprobado.
  - Lo aprobado también entra en la crónica, y Rebufo publica dos mensajes sobre la votación.

## Probado en el juego

Partí de una partida del Desafío con el Haasta Luego, guardada en la presentación de 2026 durante MD11. Jugué 2026 en
24 rondas rápidas, con sus eventos y dilemas, y en el invierno de 2026 a 2027 apareció el paso «Federación» (paso 5 de
8). Don Fermín Banderín propuso tres cambios:

| Propuesta | Mi voto | Resultado |
|---|---|---|
| 9,5 MJ de energía por vuelta | Sí, y pagué para convencer a McPapaya | Aprobada, 6 de 10 |
| Adelantamiento a menos de 1,2 s | No | Rechazada, 3 de 10 |
| MGU-K de 400 kW | Me abstengo | Rechazada, 5 de 10 |

Después de votar:

- La temporada 2027 quedó con el perfil `temporada-2027+energia-mas`.
- En las cuentas apareció «Votación de la federación» por −1,5 M.
- La crónica apuntó «Reglas nuevas para 2027», y Rebufo publicó el comunicado de la federación y un meme.
- La presentación dice «Reglamento FAI 2027» con «9,5 MJ de energía por vuelta», y el inicio enseña «Reglas: FAI 2027».
- En el móvil no hay desplazamiento horizontal.

## Capturas

`docs/md12/`: la votación con los votos marcados, el resultado y el inicio de 2027, cada uno en escritorio y en móvil.

## Cambio en el test de MD11

El usuario dio permiso el 28/11/2026 para cambiar los casos 2 y 5 del test de MD11, con su nota fechada. Antes
buscaban `regulationFor(seasonYear(season))` en App.tsx para los puntos de la simulación rápida y para las etiquetas del
inicio. Ahora buscan `seasonRegulation(season)`, que da el reglamento del año o, en el Desafío desde 2027, el votado.
El resto del test no cambia.
