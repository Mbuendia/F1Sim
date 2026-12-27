# Móvil, Prioridad 0 (26/12/2026)

Diez fallos del recorrido en móvil (402 px, vertical). Prueba: `tests/modules/movil-p0.mjs` (22 comprobaciones, aprobada el 26/12/2026).

## Decisiones del usuario

- **Recargar:** vuelve directo al menú, sin portada (marca `f1sim.abierto` en `sessionStorage`, solo esa pestaña).
- **Pausa automática:** con el menú de carrera o el aviso de salir abiertos. No con las órdenes del muro ni la radio, ni en salas con invitados.
- **Plan que no llega:** aviso junto a «Ir a la parrilla», sin predicción de puesto, y deja salir.
- **Aviso «Carrera en pausa» cerrado:** no vuelve hasta abrir el juego otra vez o dejar otra carrera a medias.

## Qué se hizo

| Punto | Causa | Arreglo |
|---|---|---|
| 1. «Jugar» | Abrir el juego ocupaba el hilo antes de que el botón cambiara; la barra se animaba con retraso | El botón pasa a «Cargando» antes de abrir nada; la portada sigue hasta que el juego está pintado (`Root.tsx`); el avance cuenta los archivos que pide App (`bootProgress.ts`) |
| 2. Coche en vertical | La cámara del escenario era la de escritorio y empezaba a oscuras | `presentationShot`: distancia según la proporción del recuadro; retrato del coche hasta que llega el 3D |
| 3. Aviso de pausa | Franja fija sobre los botones | En móvil ocupa su sitio arriba (64 px) y se puede cerrar |
| 4. Tablas | 466 px en un hueco de 374 | Se ocultan «Equipo» (y «Vueltas» en resultados), con punto de color; desplazables si aún no caben |
| 5. Plan inicial | `defaultPlan` no miraba el desgaste: 64 de 69 casos no llegaban | `startPlan` (`PlanChart.ts`): la mejor estrategia que llega con el neumático montado y los juegos que quedan |
| 6. Pausa | La orden de velocidad también reanudaba | `keepPaused` en la orden; `menuPause.ts` decide cuándo parar y cuándo seguir |
| 7. Mapa en la formación | El panel (507 px) tapaba el lienzo (716 px) | En móvil el panel va debajo del mapa |
| 8. Cerrar sala | Siempre volvía al inicio de la partida | `afterLeaving`: de una sala, al menú |
| 9. Libres | La sesión se guardaba como hecha al empezar | `practiceShown`: la que está en pista no cuenta como hecha |
| 10. Botones mudos | Sin respuesta visible | «Proteger datos» y «Versión» contestan; «Radio del muro» ya no parece un botón |

## Límites

- El paquete principal queda en 85,27 KB (el límite, redondeado, es 85). No cabe nada más en portada, `Root` o pantalla de carga sin quitar algo.
- La pantalla de carga pesa 3.054 de 3.072 bytes.
- Comprobado en Chrome con tamaño de móvil. Safari y un teléfono real no se pueden probar desde aquí, ni una sala real (esta copia no tiene la clave de Firebase).

## Pruebas (26/12/2026)

- `movil-p0`: 22 de 22. Batería completa: los fallos eran de la copia de trabajo (sin capturas ni `react-colorful`); repetidos en una copia completa, pasan.
- Quedan en rojo, a la espera del usuario: `plan-gp4` (espera que Barcelona abra con una parada) y `strategy-screen-es10` (espera leer «El medio no llega a la vuelta 30» en esa misma apertura). Ninguna estrategia de una parada llega allí a la meta.
- Paquete principal: 85 KB (límite 85).
