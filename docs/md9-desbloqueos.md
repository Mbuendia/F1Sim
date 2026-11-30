# MD9 — Desbloqueos entre partidas

*Sprint 17 · 28/11/2026*

## Qué hay (solo en el Desafío)

- **Catálogo** (`src/data/unlocks.ts`): 12 desbloqueos. Usan las cartas de MD5 (`src/data/perks.ts`), así que su efecto
  ya funciona en el coche, el dinero, la junta y el ánimo.
  - **8 ventajas iniciales** (al empezar se elige una o ninguna):

    | Ventaja | Qué da | Cómo se desbloquea |
    |---|---|---|
    | Contable creativo | +0,08 M por ronda | Acabar una partida |
    | Patrocinador generoso | +0,15 M por ronda | Un podio |
    | Psicólogo del equipo | El ánimo no baja de 40 | Aguantar 3 temporadas |
    | Mecánicos de récord | Fiabilidad ▲ | 20.000 puntos |
    | Amigo en la directiva | Junta +1 por Gran Premio | Cumplir los objetivos de 2 años |
    | Motor mimado | Fiabilidad ▲▲ | Ganar una carrera |
    | Túnel de noche | Ritmo ▲ | 40.000 puntos |
    | Genio de la aerodinámica | Ritmo ▲▲▲ | 100.000 puntos o ser campeón de constructores |

  - **4 retos** (opcionales, se suman): empiezas con maldiciones y la puntuación final sube.

    | Reto | Maldiciones | Puntuación | Cómo se desbloquea |
    |---|---|---|---|
    | Directiva impaciente | Junta −1 por Gran Premio | +15 % | 30.000 puntos |
    | Gafe | Más averías | +15 % | Aguantar 5 temporadas |
    | Coche con sobrepeso | Ritmo ▼ | +20 % | 60.000 puntos |
    | Todo en contra | Vestuario tóxico, multa recurrente y alergia a la lluvia | +50 % | Ser campeón de constructores |

- **Al acabar una partida** (`src/simulation/Unlocks.ts`): se mira lo conseguido (puntos, temporadas, años cumplidos,
  podios, victorias y títulos) y lo nuevo se guarda en el navegador (`f1_challenge_unlocks`). Lo ya conseguido no se
  repite y un dato guardado roto se lee como vacío. Lo nuevo queda en el final de la partida (`over.unlocked`).
- **Al empezar:** en el inicio del Desafío, el desplegable «Desbloqueos · N de 12» con la ventaja inicial y los retos. Lo
  bloqueado sale con lo que hace falta para conseguirlo. Solo vale lo desbloqueado: si llega otra cosa, la partida
  empieza como si no se eligiera nada. Lo elegido entra desde el primer Gran Premio (`career.challenge.start` y sus
  cartas en la colección, «Elegida al empezar la partida») y la crónica lo apunta en la pretemporada. La misma semilla
  con las mismas elecciones cuenta la misma historia. El evento de inicio no ofrece lo que ya tienes.
- **Retos y puntuación:** la puntuación final del despido se multiplica por 1 + la suma de los retos (los cuatro: ×2).
  Sin retos, es la de siempre.
- **Dónde se ve:**
  - **Fin de partida:** el recuadro amarillo de la maqueta, «Desbloqueado para la próxima partida», con lo que acabas de
    conseguir, y la línea «Retos ×1,15 · Gafe» si jugaste con retos.
  - **Menú:** «Desbloqueos: N de 12» en el panel del Desafío.
  - **Mejores partidas:** las 5 de más puntos (`f1_challenge_top`, sin repetir) en «Partidas anteriores», junto a la
    lista de partidas.

Fuera de MD9: la «Ingeniera astuta» de la maqueta (empezar con un agujero del reglamento), que llega con MD13.

## Probado en el juego

Tres pruebas en Chrome sin ventana, cada una con dos partidas seguidas jugando rondas rápidas con sus dilemas, eventos e
inviernos: la primera con el Haasta Luego sin desbloqueos, hasta el despido, y la segunda con el Vowlliams eligiendo al
empezar «Contable creativo» y el reto «Gafe».

| Prueba | Primera partida (sin nada) | Desbloqueó | Segunda partida (Contable + Gafe) |
|---|---|---|---|
| 1 | 6 temporadas, 54.550 puntos | 8 (Gafe incluido) | 3 temporadas, 45.046 puntos (×1,15); desbloqueó «Motor mimado» |
| 2 | 6 temporadas, campeón, 108.580 puntos | los 12 | 8 temporadas, 158.263 puntos (×1,15) |
| 3 | 3 temporadas, 25.130 puntos | 4 | 2 temporadas, 15.778 puntos (×1,15) |

En la prueba 3 la primera partida no llegó a las 5 temporadas: «Gafe» se añadió a mano a lo desbloqueado para poder
elegirlo. En todas, la segunda partida empezó con las dos cartas («Elegida al empezar la partida») y sus dos hitos de
pretemporada en la crónica; el fin de partida enseñó «Retos ×1,15 · Gafe» y el recuadro de lo desbloqueado; el menú,
«Desbloqueos: N de 12»; y «Partidas anteriores», las mejores partidas en orden. Sin desplazamiento horizontal en el
móvil.

Durante las pruebas se ajustaron dos cosas: con más de dos desbloqueos a la vez, el recuadro del fin de partida enseña
solo los nombres (con ocho no cabía); y en el móvil, la crónica de «Partidas anteriores» ya no deja un hueco bajo la
lista.

**Para decidir:** los umbrales de puntos salen generosos. Una partida buena de seis temporadas pasa de 50.000 puntos y,
con un título, lo desbloquea todo de una vez. Se pueden subir (por ejemplo, 25.000, 40.000, 50.000, 80.000 y 150.000)
si el usuario lo pide; cambiaría los números del caso 2 del test.

## Capturas

`docs/md9/` (de la prueba 3): el inicio con los desbloqueos elegidos, el fin de partida con lo desbloqueado, el menú y
las mejores partidas, en escritorio y en móvil.
