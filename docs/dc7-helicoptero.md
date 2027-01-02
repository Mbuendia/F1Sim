# Sprint 22, DC7: un helicóptero de verdad

Contrato aprobado el 01/01/2027 («Sí, apruébalo»), con las tres opciones recomendadas: los planos de helicóptero de la televisión vuelan igual,
el horizonte va nivelado y vibra poco. Propuesta y cifras de antes: `docs/design/dc7-helicoptero/propuesta.md`. Pruebas: `helicoptero-dc7`,
`helicoptero-sitios-dc7` y `helicoptero-sitios-2-dc7` (30 comprobaciones).

## Cómo vuela (`src/scene3d/helicopter.ts`)

- **El piloto** sigue su propia línea: la del coche promediada unos segundos antes y después. Así ataja las curvas, llega antes a la frenada y se
  queda atrás en la recta.
- **El lado** desde el que se ve el coche sale de un plan de la vuelta hecho de antemano, uno por circuito y velocidad (`heliPlan.json`, 1,3 KB
  comprimidos). Entre una velocidad y otra se mezclan los dos planes vecinos.
- **El operador** sabe a qué velocidad va el coche, con 0,3 s de retraso, y corrige más deprisa cuanto más se le va del centro.
- **La vibración** son tres senos sumados, del mismo tamaño en píxeles a cualquier distancia, velocidad y zoom. Con «reducir movimiento» o en
  calidad baja, ni vibración ni balanceo (`director.still`).
- **Con un coche parado** se queda en el aire y se balancea a los lados. Otro piloto a menos de 150 m: vuela hasta él; más lejos, corte.
- **En la televisión** es el mismo vuelo, desde el lado fijo que dice el guion (`tvPlan.ts`, que no cambia).
- No usa el azar ni toca el motor de la carrera.
- **Los nombres de los coches** se leen hasta 140 m. Como ahora sube con la velocidad de la carrera, ese tope crece con él (`director.labelReach`).

## El plan de cada circuito (`scripts/build-helicopter.mjs`)

Hay que repetirlo si cambia un trazado o los edificios de un circuito; `helicoptero-sitios-dc7` falla si se olvida y algo queda en medio. Prueba
varios pesos, mide cada vuelo y se queda con el mejor: tarda un minuto y medio con los 23 circuitos. Mónaco y Monza llevan ajustes propios
(`HELI_STYLE_BY`).

## Medido

| Vuelta tipo, 23 circuitos | Antes | Ahora |
|---|---|---|
| Aceleración el 95 % del tiempo, a ×1 | 4,1 a 6,4 g | 1,2 a 1,8 g |
| Edificios que tapan el coche a ×1, de media | 0,7 % | 1,2 % |
| Edificios que tapan el coche a ×8, de media | 27 % | 1,5 % |
| Altura libre sobre lo que tiene debajo, a las cuatro velocidades | atraviesa edificios en Las Vegas a ×8 | 16 m o más |

- En los planos de la televisión los edificios tapan el coche casi igual que antes (Bakú a ×1, lo que más sube: del 0 al 6 % de esos planos).
- Cuesta 0,09 ms por fotograma, y 2,4 ms al entrar en la cámara. El paquete principal sigue en su límite de 85 KB.

### Con carreras de verdad

- Con el motor del juego (formación, parrilla y primeras vueltas): de 1,2 a 2,4 g el 95 % del tiempo y picos de hasta 6,4 g en Las Vegas a ×2. En
  Mónaco a ×1 los edificios tapan el coche el 7,6 % del tiempo, sin contar el túnel.
- En el juego compilado, en Mónaco: sin errores, el coche a 0,37 del centro como mucho en la cámara Helicóptero, y de 50 a 58 fotogramas por segundo en un
  Chrome sin ventana. No hay cifra de antes con la que comparar.
- **Memoria en el iPhone simulado (02/01/2027): DC7 no la sube.** La misma carrera de 3 vueltas en Mónaco, con la misma semilla y la cámara TV, dos veces con
  cada versión y cada vez en un perfil limpio:

| MB | Antes de DC7 (9fedf8b) | Con DC7 |
|---|---|---|
| En uso en la carrera, tras vaciar lo que sobra | 585 y 593 | 586 y 586 |
| En uso al llegar a meta, tras vaciar lo que sobra | 637 y 641 | 638 y 632 |
| Máximo que se ha visto | 888 y 926 | 918 y 930 |

- El máximo con DC7 sale en la parrilla, antes de que vuele el helicóptero. Como a mitad de carrera se vacía la memoria a mano, lo de después sale más bajo que en un juego normal.
- Sin vaciarla, otra pasada dio 1.106 MB, y una segunda carrera en la misma pestaña, 1.426 MB (aviso en 1.500; iOS cierra hacia 2.048). Código y datos sumaban 583 y 954 MB,
  cuando lo que está en uso son unos 175: lo más probable es que casi todo sea memoria ya usada que el navegador aún no había soltado. Un iPhone la suelta a su ritmo, y eso solo se ve en el de verdad.
- **En el móvil no hay cámara «Helicóptero»** (UX6, decisión del 24/10/2026): allí DC7 solo se ve en los planos de helicóptero de la TV.
- **Sin probar:** un teléfono de verdad.

## Trampas

- Cuando el avance del coche se congela en la parrilla, su sitio en la vuelta salta unos metros. El piloto lo tomaba por velocidad y daba un tirón de 27 g
  en Mónaco: por eso su ritmo no puede pasar de 1,5 veces lo que se ha movido el coche.
- Al pasar de ×4 a ×1 tarda unos diez segundos en bajar, porque baja como un helicóptero.

- En la vuelta de formación el reloj de la carrera está parado, y el coche avanza a un ritmo fijo de vueltas, también en las curvas lentas. El ritmo
  se saca de lo que avanza (`TV_ROLL_LAPS`), como en la tele, y se redondea al más cercano de los cuatro: entre dos planes puede haber un edificio.
- Al colocarse en la parrilla `trackT` no cambia aunque el coche avance unos 400 m. `HeliCourse.fraction` busca su sitio de verdad en el trazado.
- Las torres finas se cuelan entre puntos de muestra separados: el plan mira todo lo que hay a 24 m a la redonda, en cuadros de 4 m.
- La vuelta tipo no enseña nada de esto: `scratch/dc7/real.mjs <circuito> <velocidad>` sigue a un coche del motor de verdad, de la formación a la carrera.
