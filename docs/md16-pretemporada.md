# MD16 — Pretemporada

*Sprint 17 · 29/11/2026*

## Decisión

El 29/11/2026 el usuario aprueba el alcance y el contrato de la opción A («Sí, adelante»). Cada área de test hace algo
distinto apoyándose en lo que ya existe: la fiabilidad y el ritmo del coche, los libres y el desarrollo. La presentación
de la temporada ya enseñaba el coche del año, así que la «presentación del coche» de la tarea ya estaba hecha.

Solo es del Desafío. La carrera profesional no tiene pretemporada.

## Qué hay

- **La pantalla** (`src/components/PreseasonScreen.tsx`): sale al empezar cada temporada del Desafío, también la
  primera, después de la presentación y antes de la primera carta de evento. Solo aparece con la temporada sin empezar,
  es decir, antes del primer Gran Premio.
- **El reparto:** 6 días de test entre cuatro áreas. Cada área explica lo que se busca, sin cifras. «Empezar los test»
  solo se puede pulsar con los 6 días repartidos.
- **Lo que hace cada área** (`src/simulation/Preseason.ts`), solo en los 4 primeros Grandes Premios:
  - **Fiabilidad:** el coche se rompe menos, hasta +0,002 de fiabilidad por día.
  - **Rendimiento:** algo más de ritmo, hasta +0,0003 de fuerza por día. Con los 6 días se parece a una ventaja rara.
  - **Neumáticos:** en los libres, la vida estimada de cada neumático sale con menos margen: una vuelta menos por cada
    2 días. El margen nunca baja de una vuelta.
  - **Correlación del túnel:** con 2 días o más, el primer proyecto de desarrollo de la temporada tarda un Gran Premio
    menos en investigarse. Vale una sola vez y solo si el proyecto empieza en esos 4 Grandes Premios.
- **El azar:** cada área sale entre el 50 % y el 150 % de lo que daría, según la semilla de la partida y el año. Nunca
  se enseña cuánto.
- **Los tiempos de test:** una tabla con el mejor tiempo de los 10 equipos. Cada rival esconde parte de su ritmo, más
  cuanto mejor es su coche. Tu equipo no esconde nada, así que se ve mejor de lo que está frente a los rivales.
- **Los rumores:** 3 frases del paddock sobre rivales distintos y con frases distintas. Siempre hay al menos una
  cierta y una falsa. Si es cierta se decide con los datos reales: si ese rival esconde más que la mitad de la
  parrilla, si es de los menos fiables, si tiene el mejor coche o si va mejor de lo que dice la tabla.
- **Lo que se guarda:** el reparto va en la partida del Desafío, con el año de la temporada (`preseason`). Al año
  siguiente toca otra pretemporada. Las partidas de antes cargan sin pretemporada. Con la misma semilla salen los
  mismos efectos, tiempos y rumores.

## Lo que dicen los tests (test MD16)

- **Tiempos de test:** en 400 casos, el orden de la tabla no coincide con el real el 100 % de las veces. Aun así, el
  coche más rápido sale entre los 5 primeros el 93 %.
- **Rumores:** en 200 pretemporadas siempre salen 3, sobre rivales distintos, con al menos uno cierto y uno falso y sin
  marcas reales.
- **Efectos:** en cada área, 6 días dan más que 3 y 3 más que ninguno. Desde el 5.º Gran Premio no cambia nada.
- **Neumáticos en los libres:** el margen pasa de 2 a 1 vuelta en un fin de semana normal y de 4 a 3 o 2 en uno sprint.

## Probado en el juego

Empecé un Desafío nuevo con el MonyGramo Haasta Luego en 2023:

- **Después de la presentación** sale «Pretemporada 2023». Repartí 2 días a fiabilidad, 2 a rendimiento, 1 a neumáticos
  y 1 a correlación.
- **Tras «Empezar los test»** salen los tiempos de los 10 equipos y 3 rumores. El Haasta Luego, que tiene el peor coche,
  sale 7.º, porque los rivales esconden ritmo.
- **Con «Ir a la temporada»** sigue la carta de evento de inicio de temporada y después la sede, con la temporada sin
  empezar.
- **En el móvil** no hay desplazamiento horizontal.

## Capturas

`docs/md16/`: el reparto de los días (`reparto-escritorio.png`), los tiempos y los rumores en escritorio
(`pretemporada-escritorio.png`) y en móvil (`pretemporada-movil.png`).
