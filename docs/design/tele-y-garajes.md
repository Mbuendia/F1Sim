# La tele en la vuelta de formación y el suelo de los garajes

Estado: contrato aprobado por el usuario el 31/12/2026 («Sí, con el agua») y hecho en código; va en la PR 63, con AV9. Pruebas: `tele-formacion-tf1` y `garajes-suelo-gs1`, `-gs2` y `-gs3` (los 23 circuitos, a tercios).

Capturas: [la tele en Monza](tele-y-garajes/tele-antes-y-despues.jpg) y [los garajes](tele-y-garajes/garajes-antes-y-despues.jpg).

## Causas

| Qué se veía | Por qué |
|---|---|
| En la vuelta de formación, la cámara «TV» se quedaba en una fachada de Monza | La tele cambia de cámara cuando pasan 3 s del reloj de carrera, y ese reloj está parado hasta que se apaga el semáforo. Pasaba en los 23 circuitos, y también al seguir de largo tras la meta |
| Aunque la cámara siguiera al coche, no se veía | En ordenador, los paneles de la vuelta de formación tapan el centro de la imagen, donde va el coche |
| Hierba, grava o arena en 161 garajes de 17 circuitos | El suelo del garaje era recto y la fachada curva; la solera se cortaba si el carril quedaba a más de 10 m; y en cuesta el terreno asomaba por encima |
| Garajes doblados (el azul de Interlagos y otros 9) | La línea del edificio hacía nudos donde el carril gira más cerrado que el fondo del edificio |
| Agua en los garajes 37 a 43 de Zandvoort | El mapa trae una balsa de 718 m² y el juego pone ahí su edificio de boxes |

## Qué se ha hecho

| Dónde | Cambio |
|---|---|
| `scene3d/cameras.ts`, `director3d.ts` | Con el reloj parado, la tele cuenta el tiempo por lo que avanza el coche. En carrera, los planos son los de siempre |
| `scene3d/freeFrame.ts` (nuevo), `RaceScene3D.ts`, `RaceCanvas.tsx`, `FormationPanel.tsx` | Mientras algo marcado con `data-covers-view` tapa la imagen por abajo, el encuadre sube y el coche queda en el medio de la franja libre. En el móvil el panel va debajo y no se mueve nada |
| `scene3d/world/pitFloor.ts`, `construct.ts` | La línea del edificio se redondea solo donde hacía nudos; el terreno baja también bajo la solera |
| `scene3d/world/bigParts.ts` | Suelo y solera a tiras con los mismos cortes; la solera llega hasta el carril (26 m como mucho) y no pisa la pista; ningún equipo se queda sin garaje de su color |
| `scene3d/scenery.ts` | La balsa que queda entera bajo el edificio y su solera no se pone. Solo afecta a una, la de Zandvoort |

## Contrato

1. **Tele, vuelta de formación, 23 circuitos.** A ×1: al menos 5 cambios de cámara, ningún plano de más de 25 s, el coche nunca a más de 520 m ni fuera de la imagen. A ×8: lejos la cuarta parte del tiempo como mucho.
2. **Tras la meta:** al menos 4 cambios por vuelta, ningún plano de más de 25 s, lejos el 2 % del tiempo como mucho.
3. **Coche quieto en la parrilla:** ningún cambio en un minuto.
4. **En carrera:** los mismos planos que antes a ×1, ×2, ×4 y ×8 (huella).
5. **Con los paneles encima,** el coche queda en el medio de la franja libre; sin ellos, donde siempre.
6. **Garajes, 23 circuitos.** Desde el carril no se ve hierba, grava, arena ni agua en el suelo de ningún garaje ni entre su puerta y el carril (o en los primeros 5 m, si el carril no queda delante). La solera no se mete más de medio metro en el carril ni en la pista. Ningún garaje sale doblado. Cada equipo conserva un garaje de su color.
