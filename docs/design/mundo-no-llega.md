# La ciudad que no llega y el plan de una vuelta

Estado: aprobada por el usuario el 27/12/2026 y hecha en código, sin subir. Prueba: `tests/modules/mundo-no-llega.mjs` (9 comprobaciones, todas en verde).

Sale de dos capturas del usuario en una copia local: Mónaco sin edificios y el plan de carrera descolocado.

## Causas

| Qué se ve | Por qué |
|---|---|
| Mónaco solo con arena, mar y farolas | `addWorld` sigue sin decir nada si no llegan los archivos de `public/world/`. Reproducido bloqueándolos |
| Sigue así aunque el archivo ya esté | Si falta un archivo, el servidor contesta con la portada del juego y un «todo bien» (200, HTML). La copia sin red (`swCore.ts`) la guarda como si fuera la ciudad y ya no vuelve a preguntar, ni al recargar ni con una versión nueva. Comprobado en Chrome (`scratch/movil/m3-guardado.mjs`): solo Ctrl+Mayús+R trae la ciudad, y solo esa vez |
| Y en la misma visita | `data.ts` también se queda con esa portada en memoria |
| Plan con una vuelta: «1 vueltas», V0, ventana fuera del gráfico | `stopLaps` pone la parada en la vuelta 0. Ninguna carrera del juego baja de 11 vueltas: solo pasa en copias acortadas |

No está comprobado que la copia del usuario pasara por ahí: no se ha encontrado en el PC.

## Decisiones aprobadas

1. **La portada no vale como archivo**, ni en el juego ni en la copia sin red; quien ya la tenga guardada se cura solo.
2. **Tres intentos** por archivo, con una pausa corta: la carga se alarga unos 2 segundos como mucho, y solo si falla.
3. **Aviso** si no llega: «El decorado de este circuito no ha llegado. La carrera sigue sin él; vuelve a entrar para intentarlo de nuevo.» Dura 8 segundos, como el de las nubes.
4. **Con una vuelta**, plan sin paradas, deslizador apagado y «1 vuelta». Con dos o más, igual que siempre.

El motor de carrera no se toca. No cambia ninguna prueba acordada.

## Qué se ha hecho

| Dónde | Cambio |
|---|---|
| `src/offline/swCore.ts` | `ok` rechaza una respuesta HTML para lo que no es una página: ni se guarda ni se da por buena si estaba guardada. Vale para todos los archivos, no solo la ciudad |
| `src/scene3d/world/data.ts` | `fetchOk` rechaza la portada; `insist` hace hasta tres intentos con 0,7 s entre ellos, y al repetir se salta lo que guarde el navegador |
| `RaceScene3D.ts` y `RaceCanvas.tsx` | `worldMissing` y su aviso, una vez por escena. Espera a que acaben el plan, la carga y la previa, porque la escena se monta detrás. En el móvil va al pie de la pista: arriba tapaba el cartel de la vuelta de formación y «Saltar» |
| `racePlan.ts` y `RacePlanScreen.tsx` | Con una vuelta, sin paradas y con el deslizador apagado; «1 vuelta» también en las tandas; la regla del gráfico no pinta la V0 |

Comprobado en Chrome (`scratch/movil/m3-guardado.mjs` y `m4-aviso.mjs`): la portada ya no se queda y quien la tenía recibe la ciudad; el aviso dura 8 s en escritorio (1902 px) y en móvil (402 px); con la ciudad en su sitio, no sale. No probado en Safari ni en un teléfono.

## Visto de paso, fuera de este arreglo

Los archivos que se guardan al usarlos (`world/`, `previa/`, `plan/`…) no se renuevan si cambian sin cambiar de nombre: quien ya los tenga seguirá con los viejos. En `world/` aún no ha pasado (solo se ha publicado una vez), pero hay que tenerlo en cuenta al retocar texturas (AV9).
