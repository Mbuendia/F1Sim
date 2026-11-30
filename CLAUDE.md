# Instrucciones del proyecto

Lee AGENTS.md: es la fuente común de las tres reglas de tests y de la política de cuota. Trabaja con un agente por defecto para completar la tarea del sprint solicitada. No actives automáticamente los cuatro roles. Delega solo subtareas concretas e independientes que justifiquen el contexto adicional; los delegados no crean agentes.

Reutiliza decisiones y evidencia, lee fragmentos relevantes y valida módulos afectados. No cambies tests acordados para obtener verde ni amplíes alcance, planificación o checks sin autorización. La autonomía no elimina el contrato previo de tests. Perfiles opcionales y límites en .ai/README.md.

## Uso de tokens: aplicar en cada tarea

Cada respuesta vuelve a leer toda la conversación, así que el coste crece con su longitud. Ahorrar nunca justifica saltarse el contrato de tests, la validación ni las capturas de prueba: si falta información para hacerlo bien, se lee.

**Arranque de una tarea (contexto suficiente sin historial previo):**
1. `git fetch`, `git status`, rama y PRs abiertos (otras sesiones trabajan en este checkout).
2. La nota de memoria del sprint en curso (estado, siguiente tarea, trampas de tests de texto exacto) y la línea de la tarea en `DASHBOARD.md`, buscada por su ID con grep.
3. `graphify query` para localizar el código; leer solo los fragmentos que señale.
4. El módulo de tests de la tarea o de sus vecinas (`tests/README.md`, grep del ID) y, si sirve de patrón, el `docs/` de una tarea parecida, solo las secciones útiles.

**Durante la tarea:**
- Una sesión por tarea. Tras el commit de una tarea, recomendar al usuario seguir en una sesión nueva (o `/clear`); si una tarea se alarga mucho, `/compact`.
- Juntar en un mismo mensaje las llamadas que no dependen entre sí.
- Leer con grep -n, offset/limit o `sed -n`; no leer enteros los archivos grandes ni volcar salidas largas: cortar con head/tail y contar con wc. No releer lo ya leído en la sesión.
- Tests por módulo (`--module`, `--task`). La suite completa, en segundo plano y leyendo solo las líneas FAIL y los totales.
- Navegador: preferir `read_page` o `get_page_text`; capturas solo las que prueban el resultado, con escala reducida, y sin reabrirlas.
- Búsquedas amplias en un agente auxiliar que devuelva conclusiones, no volcados.
- Mensajes al usuario breves y en castellano.

**Al cerrar la tarea:** actualizar la nota de memoria del sprint (estado, siguiente tarea, trampas nuevas) y dejar las decisiones en el `docs/` de la tarea, para que la siguiente sesión arranque sin reconstruir nada.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update src` to keep the graph current (AST-only, no API cost). The graph covers only `src/`: `graphify update .` would rebuild it over the whole repository (images, scratch, tests). A post-commit hook also rebuilds the changed files after each commit.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
