# MD21 — El periódico

*Sprint 17 · 30/11/2026*

## Decisión

El 30/11/2026 el usuario elige la opción A («Sí, adelante»). «El Pit Diario» sale en el Desafío tras los momentos
grandes: entra girando como un periódico 3D y luego se lee como texto. El resto de días hay un quiosco en la sede, con
la hemeroteca de las portadas.

## Qué hay

- **Cuándo sale:** solo en el Desafío, después de:
  - tu victoria;
  - tu primer podio de cada temporada;
  - el fin de temporada (o el despido, si llega);
  - el fichaje sonado del invierno;
  - la votación de la federación.

  Sale como mucho una portada por momento y la semilla elige el titular. Si hay dos seguidas (el balance y el fichaje),
  la primera tiene el botón «Siguiente portada». La de la votación espera a que acabe el invierno.
- **La portada** (`src/simulation/Newspaper.ts`), como la maqueta `docs/design/md-maquetas/periodico-final.webp`:
  - la cabecera con el año y el número, y una etiqueta;
  - el titular y la entradilla, del banco de parodia (`src/data/newspaper.ts`, 5 por momento);
  - la foto de tu coche con tu livery en un plató oscuro (el modelo de siempre);
  - tres columnas: la frase de tu última rueda de prensa, la votación o el rumor del momento, y lo más comentado en
    Rebufo;
  - el pie con el mercado y la próxima carrera.

  Los circuitos salen por su pueblo (Sakhir, Yeda, Montmeló…).
- **La entrada:** el periódico llega desde el fondo dando vueltas, como en las películas, y se queda de frente
  (`src/renderer/newspaper3d.ts`). Después queda la portada en texto, que se lee también en el móvil.
- **El respaldo:**
  - sin 3D o con la calidad baja, la portada entra con un giro plano;
  - con «reducir movimiento», sale quieta.
- **El quiosco** (`src/components/ChallengeKiosk.tsx`), en la sede:
  - los seis últimos titulares (portadas, crónica y ruedas de prensa), del más nuevo al más viejo;
  - los titulares de portada se pueden abrir;
  - la hemeroteca guarda las 20 últimas portadas.
- **Colores y letra:** el papel, la tinta y la letra de imprenta son variables nuevas del sistema visual
  (`--papel`, `--papel-2`, `--tinta`, `--tinta-2` y `--font-prensa`).
- **Lo que no cambia:**
  - la carrera;
  - la instalación: no hay archivos nuevos, porque la portada se dibuja en el juego, y el 3D se carga aparte.

## Lo que dicen los tests (test MD21)

- **Cuándo sale:**
  - una portada por momento, numeradas;
  - la cola de las que faltan por ver;
  - con la partida acabada, solo la del despido;
  - la misma semilla da la misma portada;
  - se guarda y se carga, las partidas de antes cargan y una portada rota se descarta;
  - en App sale en esos momentos y en ningún otro.
- **La portada:** 5 titulares por momento, sin huecos, solo parodia y con tu nombre. Tiene las tres columnas con la
  prensa, la votación o el rumor y Rebufo, y la foto con tu livery.
- **El quiosco y la hemeroteca:** el quiosco va del más nuevo al más viejo, sin repetir y con tope. La hemeroteca guarda
  20 portadas y la portada se vuelve a abrir desde el quiosco.
- **La entrada:** el giro acaba de frente y quieto. Hay versión plana sin 3D o con calidad baja, y la portada está
  quieta con «reducir movimiento». El texto es texto (`article`, `h1`).
- **La carrera y la instalación:** la carrera no lo usa, el 3D se libera al acabar y el límite sigue en 9.150 KB.

## Probado en el juego

Empecé un Desafío nuevo con el Red Bull de 2023 como «Escudería Lince».

- **Tras ganar en Sakhir:** entró girando «El Pit Diario» número 1, con «¡Pelotazo en Sakhir!» (en otra partida,
  «Domingo de gloria»), la foto del coche en verde y amarillo y «Próxima: Yeda».
- **En otra partida, con un tercer puesto:** salió «Al cajón en Sakhir».
- **En el móvil:** las columnas van una debajo de otra y no hay desplazamiento horizontal.
- **Con la calidad en «Baja»:** la misma portada entra con el giro plano.
- **En la sede:** el quiosco enseña los titulares. Al pulsar el de portada se abre de nuevo, con «Volver a la sede».

## Capturas

`docs/md21/` contiene:

- el periódico girando (`periodico-giro.png`);
- la portada en escritorio (`periodico-escritorio.png`) y en el móvil (`periodico-movil.png`);
- el respaldo plano (`respaldo-escritorio.png`);
- el quiosco (`quiosco-escritorio.png`).
