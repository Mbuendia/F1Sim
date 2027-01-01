# Sprint 22, DC7 · Un helicóptero de verdad

Propuesta del 01/01/2027, **aprobada ese mismo día** («Sí, apruébalo») con las tres opciones recomendadas. Cómo ha quedado: `docs/dc7-helicoptero.md`.

## Lo que pidió el usuario (01/01/2027)

- «También quiero que refines la cámara del helicóptero para que se vea más realista, es decir, que parezca un helicóptero, no que siga perfectamente al coche».

## Lo que se ha medido antes de escribir el contrato

Una vuelta tipo en los 23 circuitos, con sus edificios y su terreno. «Prototipo» es un vuelo de prueba desechable (`scratch/dc7/`), que no es el juego y sirve para saber qué se puede exigir.

| Qué | Hoy | Prototipo |
| --- | --- | --- |
| Dónde va a ×1 | Siempre detrás, con la misma trayectoria que el coche | Por delante, al lado y detrás, según el momento |
| Aceleración que lleva el 95 % del tiempo, a ×1 | 4,1 a 6,4 g | 1,3 a 2 g |
| Tirón más fuerte, a ×1 | 5,6 a 13,7 g, según el circuito | 1,7 a 5,1 g |
| Distancia al coche a ×8 | Hasta 670 m | Hasta 430 m |
| El coche se sale de la imagen | En 2 circuitos a ×1 y en 6 a ×8 | Nunca |
| Edificios que tapan el coche a ×8 | 27 % de la vuelta de media; 74 % en Las Vegas | 1,1 % de media |
| Edificios que tapan el coche a ×1 | 0,7 % de media; 1 % en Mónaco | 1,4 % de media; 3 % en Mónaco |
| Atraviesa edificios | Sí, en Las Vegas a ×8 | No |
| Vibración con el coche parado | Ninguna | 0,7 píxeles de media, 2 como mucho |

![El vuelo de hoy y el propuesto, en la primera parte de Monza](vuelo-monza.svg)

## Cómo queda

- **El piloto conoce el circuito.** Traza su propia línea: ataja las curvas, llega antes que el coche a la frenada y se queda atrás en la recta.
- **Cambia de lado.** Se le ve por delante, al lado y por detrás en cada vuelta, sin giros bruscos y buscando el lado desde el que no hay edificios en medio.
- **El operador va un poco tarde.** El coche se mueve por el centro de la imagen y a veces se adelanta al encuadre, pero nunca se pierde.
- **Vibra un poco**, lo mismo a ×1 que a ×8 y con el zoom puesto.
- **Con un coche parado**, se queda en el aire y se balancea despacio a su alrededor.
- **Al cambiar de piloto**, vuela hasta él si está cerca y corta si está lejos.
- **A ×2, ×4 y ×8** sube y se aleja, para que le dé tiempo a seguir al coche.
- **Con «reducir movimiento»**, sin vibración ni balanceo.
- No cambia nada de la carrera, ni hay modelos nuevos. En el móvil la cámara «Helicóptero» no existe, así que allí solo se nota en la televisión.

## Decisiones (la primera opción es la recomendada)

1. **Los planos de helicóptero de la televisión:** vuelan igual. Si no, la cámara «Helicóptero» se movería y la de la televisión seguiría clavada al coche. Alternativa: cambiar solo la cámara «Helicóptero» (se quita el punto 7).
2. **El horizonte:** siempre nivelado, como en las retransmisiones, que llevan la cámara estabilizada. Alternativa: que se incline un poco en los giros.
3. **Cuánto vibra:** poco, menos de 1 píxel de media. Alternativa: el doble, que se nota más pero cansa antes.

## Contrato de tests

### `helicoptero-dc7` (8)

1. **Vuela con inercia.** En los 23 circuitos a ×1, acelera 2,2 g como mucho el 95 % del tiempo y nunca más de 6. No pasa de 350 km/h ni sube o baja a más de 12 m/s.
2. **No va clavado.** En cada vuelta se le ve por delante, al lado y por detrás, al menos el 8 % del tiempo cada cosa. A ×1 va entre 20 y 140 m del coche y a 30 m de alto o más; a ×8, a 480 m como mucho.
3. **El operador corrige con retraso.** El coche se mueve por la imagen, pero siempre en la mitad central, a ×1, ×2, ×4 y ×8. Con el zoom al máximo tampoco se sale. La imagen no gira a más de 120 °/s el 95 % del tiempo a ×1.
4. **Vibra un poco.** Con el coche parado, entre 0,3 y 2,5 píxeles de media y 6 como mucho, en una imagen de 900 de alto. Igual a ×8 y con zoom. Con «reducir movimiento», ni vibración ni balanceo.
5. **Sin saltos.** Al entrar en la cámara, al pasar de ×1 a ×8, en pausa, al cambiar de piloto (cerca y lejos), en la vuelta de formación y con un coche que frena y se para.
6. **Siempre el mismo vuelo.** A 30, 60 y 144 fotogramas por segundo pasa por los mismos sitios, sin usar el azar de la carrera. Las otras siete cámaras enseñan exactamente lo de antes.
7. **La televisión.** Sus planos de helicóptero tampoco van clavados, y el coche sigue en la mitad central.
8. **Lo que cuesta.** Entrar en la cámara no para la imagen más de 50 ms, y luego cuesta 0,2 ms por fotograma como mucho.

### `helicoptero-sitios-dc7` y `helicoptero-sitios-2-dc7` (2, medio calendario cada uno)

9. **No toca nada.** Siempre 5 m o más por encima de lo que tiene debajo, a ×1, a ×8 y alrededor de un coche averiado en seis sitios de cada circuito.
10. **Se ve el coche.** Tapado el 7 % de la vuelta como mucho a ×1 y el 15 % a ×8 en cada circuito; de media, el 3 % y el 5 %. Los túneles no cuentan.

### Tests acordados que habría que cambiar

Ninguno. La posición de partida de la cámara (`helicopterView`) y el guion de la televisión se quedan como están, así que sus tests no se tocan. El paquete principal sigue en 85 KB como mucho, con el test que ya existe.

## Lo que se queda corto

- **A ×1, los edificios tapan el coche algo más que hoy** (1,4 % de la vuelta frente a 0,7 %), porque ahora se ve desde más lados. En Mónaco pasa del 1 % al 3 %. A ×8 es al revés: baja del 27 % al 1 %.

## Sin comprobar

- Cómo se ve en el juego. El prototipo solo da números: la primera imagen de verdad llegará al hacerlo.
- Vueltas del motor de la carrera, con adelantamientos y cambios de trazada. Lo medido es una vuelta tipo por el centro de la pista.
- Un móvil de verdad.
