# MD19 — Ruedas de prensa

*Sprint 17 · 29/11/2026*

## Decisión

El 29/11/2026 el usuario elige la opción A («Sí, adelante»). Las ruedas de prensa salen solo en el Desafío, con el
fondo de la sala de prensa hecho en Blender. La escena 3D en tiempo real queda para MD20.

## Qué hay

- **Cuándo sale** (`src/simulation/Press.ts`): puede salir después de un Gran Premio que no cierre la temporada:
  - tras una victoria, un podio, la mitad de la temporada o un domingo sin puntos;
  - con menos probabilidad, tras cualquier otro.

  Nunca sale en dos rondas seguidas ni en la misma ronda que un dilema. Cuantas más rondas pasan sin rueda de prensa,
  más fácil es que salga. De media hay una cada 3 o 4 Grandes Premios, y con la misma semilla salen siempre las mismas.
- **Las preguntas** (`src/data/press.ts`): hay 34, de seis periodistas de parodia (Lucía Pistón, Paco Rebote, Marta
  Gravilla, Hans Kurvenmeister, Giulia Sorpasso y Tom Understeer). Cada rueda de prensa trae 2 o 3, sin repetir en la
  temporada, y empieza por las del momento. Hablan de tu equipo (con el nombre de MD17), de tus pilotos y del equipo
  rival que tienes justo delante.
- **Las respuestas:** hay tres por pregunta, y cada una dice a quién contenta:

  | Respuesta | Directiva | Seguidores | Además |
  |---|---|---|---|
  | Diplomática | +2 | +500 | — |
  | Picante que defiende a un piloto | −2 | +3.000 | +6 de ánimo a ese piloto |
  | Picante contra el rival | 0 | +3.000 | se crea un pique |
  | De guasa | −3 | +6.000 | — |

  El ánimo y la confianza de la junta no bajan de 0 ni pasan de 100, y los seguidores no bajan de 1.000.
- **El pique:** solo hay uno a la vez y se decide en el Gran Premio siguiente:
  - si tu mejor coche acaba por delante del mejor del rival, ganas 4 de confianza y 4.000 seguidores;
  - si acaba por detrás, pierdes 4 de confianza y 3.000 seguidores.

  Si la temporada se cierra antes de decidirlo, el pique se olvida.
- **Lo que queda:**
  - el titular, que es la frase más sonada de la rueda de prensa;
  - dos publicaciones en Rebufo, y otras dos cuando se decide el pique;
  - una entrada en la crónica, que podrá usar el periódico de MD21.

  Todo se guarda en la partida, y las partidas de antes cargan sin ruedas de prensa.
- **La pantalla** (`src/components/ChallengePressScreen.tsx`):
  - las preguntas salen una a una, con el periodista y su medio y con las tres respuestas y sus etiquetas;
  - al terminar se ve el titular de mañana con lo que ha cambiado.

  Sale al volver a la sede, después del evento de temporada y antes del dilema.
- **Lo que no cambia:** el rendimiento. La prensa no toca el dinero, el desarrollo ni el coche; solo mueve el ánimo,
  que ya contaba en la simulación rápida desde MD4.

## Lo que dicen los tests (test MD19)

- **Cuándo salen:** se probaron 30 partidas con un equipo de arriba, 30 con uno de la zona media y 30 con uno de abajo.
  Sale una rueda de prensa cada 3,5, cada 3,9 y cada 3,25 Grandes Premios. Nunca coincide con un dilema, nunca salen dos
  seguidas, la misma semilla da las mismas y todo se guarda y se carga.
- **El banco:**
  - 34 preguntas con tres respuestas cada una y solo nombres de parodia;
  - todos los huecos se rellenan;
  - de 2 a 3 preguntas por rueda de prensa, sin repetir en la temporada;
  - tu equipo sale con el nombre de MD17.
- **Los efectos:** cada respuesta mueve las cosas hacia donde dice y sin salirse de los límites. Las mismas respuestas
  dan lo mismo, y contestar dos veces no cambia nada.
- **Las consecuencias:**
  - Rebufo y la crónica llevan el titular;
  - el pique se decide en el Gran Premio siguiente, y no en el mismo;
  - si los dos equipos abandonan, el pique cuenta como perdido;
  - un pique de otro año se olvida.
- **El rendimiento:** solo App, el Desafío y la pantalla saben de la prensa. MD4, MD7 y MD8 siguen pasando enteros.

## Probado en el juego

Empecé un Desafío nuevo con el coche de Red Bull de 2023, rebautizado «Escudería Lince» con tres colores propios.

1. Tras ganar en Arabia Saudí salió la primera rueda de prensa, con tres preguntas:
   - «¿Cómo se celebra una victoria en Escudería Lince?»: contesté la picante;
   - la de Pérdiz: contesté la de guasa;
   - la del coche: contesté la diplomática.

   El titular fue «Hay primer y segundo piloto. Cambian cada domingo, como el menú». La junta bajó 3, entraron 9.500
   seguidores y Verstoppen subió de 70 a 76 de ánimo. La frase apareció en la crónica («Titular en Jeddah Corniche
   Circuit») y en dos publicaciones de Rebufo.
2. En una segunda partida, tras ganar en Hungría, contesté la picante contra Totocedes: «Sí. Desde hoy, Totocedes-AMG
   Petrolas es quien tiene que mirar por el retrovisor». En el Gran Premio siguiente acabamos por delante:
   - el pique quedó «ganado» y la junta subió 4;
   - Rebufo publicó «Dijimos que en pista se vería. Se ha visto. Saludos a Totocedes-AMG Petrolas. 👋».
3. En el móvil (390 de ancho), tras un podio en Austria, la rueda de prensa entra entera, sin desplazamiento
   horizontal, y las respuestas quedan una debajo de otra.

Que se guarden y se carguen lo comprueba el test, no esta prueba.

## Capturas

`docs/md19/` contiene:

- la pregunta en escritorio (`prensa-escritorio.png`) y en el móvil (`prensa-movil.png`);
- el titular en escritorio (`titular-escritorio.png`) y en el móvil (`titular-movil.png`);
- el titular con un pique abierto contra el rival (`titular-pique.png`).
