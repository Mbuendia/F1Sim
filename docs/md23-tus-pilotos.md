# MD23 — Tus pilotos, bien marcados

*Sprint 17 · 30/11/2026*

## Decisión

El 30/11/2026 el usuario elige la opción A («Sí, adelante»): tus pilotos van marcados en la torre de tiempos y en los
paneles del piloto que estás viendo, tanto en el anfitrión como en el invitado.

El origen es lo que dijo el 19/11/2026: «quiero que se marque claramente cuáles son tus pilotos».

## Qué hay

- **En la torre de tiempos** (`Leaderboard`):
  - tus dos filas llevan una franja ancha y el fondo tintado del color de tu equipo, aclarado para que se vea con
    cualquier equipo sobre el fondo oscuro;
  - llevan también la etiqueta «Tuyo», en el sitio de la bandera, para que no dependa solo del color;
  - arriba hay una cabecera fija, «Tus pilotos: ALB P10 · SAR P16», que se actualiza con el orden. Pulsando cada uno,
    lo sigues.
  - La cabecera va detrás de la lista en el código y arriba en pantalla, porque los tiempos se siguen leyendo empezando
    por el líder.
- **La marca** (`OwnTag`): «Tu piloto» con la franja de tu equipo, o «Rival» en gris. Lleva siempre texto, en claro
  sobre el fondo del panel.
- **En los paneles del piloto que estás viendo:**
  - la cabecera del detalle;
  - la telemetría («Tu piloto ALB» o «Rival LEC»);
  - el panel de velocidad y datos;
  - el muro. El de un rival dice «Rival» y que el muro solo lee tus coches.

  Las tarjetas de las órdenes, que son siempre de tus pilotos, llevan «Tuyo».
- **Dónde vale:**
  - en el anfitrión (la carrera profesional, la libre y el anfitrión del multijugador), con los coches de tu muro;
  - en el invitado, con los de su equipo. El espectador no ve ninguno marcado.
- **Lo que no cambia:** la carrera y el mapa.

## Lo que dicen los tests (test MD23)

- **La torre:** marca tus dos filas y ninguna más. Sin coches tuyos no hay marca ni cabecera. Está bien conectada en el
  anfitrión y en el invitado.
- **La cabecera:** enseña los dos con su puesto, cambia cuando cambia el orden y al pulsar selecciona al piloto. Los
  tiempos siguen empezando por el líder.
- **Los paneles:** la telemetría, el panel de velocidad y datos y el muro dicen «Tu piloto» o «Rival», en el anfitrión
  y en el invitado, y las órdenes dicen «Tuyo».
- **Se lee bien:**
  - siempre hay texto;
  - el contraste es de 17,4 para «Tu piloto» y de 5,9 para «Rival»;
  - en el móvil la cabecera se parte en líneas y sus botones miden lo que un dedo.
- **Nada más cambia:** la carrera no sabe nada de esto.
- **Lo que pedían otros tests:** la línea del muro del invitado que pide MJ3 sigue igual, y los tiempos siguen
  empezando por el líder, como pide N8.

## Probado en el juego

- **Anfitrión:** empecé un Desafío nuevo con el Williams y llegué a la parrilla del primer Gran Premio.
  - **La torre:** «Tus pilotos: ALB P10 · SAR P16», y las filas de Albonjour y Sargentón marcadas con «Tuyo».
  - **Con Albonjour seleccionado:** «Tu piloto ALB» en la telemetría y «Tuyo» en el muro y en las dos tarjetas de
    órdenes.
  - **Con Lecheking seleccionado:** «Rival LEC» en la telemetría, en el muro y en el panel de datos.
- **Invitado:** usé la página de revisión de la sala, con el detalle de un rival abierto. La torre muestra «Tus pilotos:
  VER P2 · LAW P10» con sus filas marcadas, y el detalle muestra «Rival RUS».
- **En el móvil:** no hay desplazamiento horizontal ni en el anfitrión ni en el invitado.

## Capturas

`docs/md23/` contiene:

- del anfitrión: la torre (`anfitrion-torre.png`), tu piloto en el detalle (`anfitrion-escritorio.png`), un rival
  (`anfitrion-rival.png`) y el móvil (`anfitrion-movil.png`);
- del invitado: el escritorio (`invitado-escritorio.png`) y el móvil (`invitado-movil.png`).
