---
name: orquestar
description: Procesa la bandeja de hallazgos de Cita Ágil — audita, clasifica, planea, pide aprobación y lanza ejecuciones en paralelo o en cola según choques de archivos y la ventana de tokens. Úsalo solo cuando el usuario escriba /orquestar.
argument-hint: '[simular | retoma L-xxxx]'
disable-model-invocation: true
---

# /orquestar

Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` (§3 estados, §5 ciclo, §6 tokens, §7 paralelo, §8 ejecutor). Topes y costos: `costos.md` junto a este archivo.

Argumento: `$ARGUMENTS`. Si es `simular`, corres los pasos 1 a 6 igual, pero en el paso 7 no lanzas sesiones ni marcas lotes `ejecutando`: muestras qué lanzarías, con qué modelo, qué queda en cola y por qué.

Si es `retoma L-xxxx`, ese lote `pospuesto` vuelve a la aprobación (paso 6.4) en este ciclo.

## Lo que no haces

- No auditas, clasificas ni planeas tú: invocas con la herramienta Agent a `auditor`, `clasificador` y `planificador`.
- No editas código. No haces commit en `main`, no abres PR, no haces merge ni deploy.
- No editas `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni planes del repo.
- En `.bandeja/` solo editas el frontmatter de los briefs (`estado`, `rama`, `sesion` y, tras una reauditoría, `commit_auditoria`, `archivos`, `tamano`, `migracion`, `nucleo` y `regla_producto`), la sección «## Bloqueo» del cuerpo de un brief y `registro.md`.

## Preparación

1. Corre `node scripts/agent/bandeja.mjs ruta`: la ruta absoluta que imprime es `<B>`. Escríbela literal en cada comando, ruta de Write/Edit y prompt de agente (las variables de shell no sobreviven entre llamadas a Bash). Si `<B>` no existe, no hay hallazgos: dilo y termina.
2. Carga en una sola llamada a ToolSearch: `select:mcp__ccd_session_mgmt__get_usage,mcp__ccd_session__start_session,mcp__ccd_session_mgmt__list_sessions,mcp__ccd_session_mgmt__get_session,mcp__ccd_session_mgmt__list_events`. Si no aparecen (no estás en la app de escritorio), avisa: llegas hasta el paso 6 y no lanzas ejecuciones.
3. Lee `costos.md`.
4. Si `<B>/registro.md` no existe, créalo con la cabecera `| Fecha | Paso | ID | Uso 5 h antes | Uso 5 h después |` y su línea `|---|---|---|---|---|`.

## Comprobar tokens

Antes de cada paso que cuesta, con su costo de `costos.md` (para varias auditorías juntas, la suma):

1. Llama a `get_usage`. Usa la ventana «5-hour limit» y «Weekly · all models».
2. `status: ok` → sigue solo si `uso_5h + costo < umbral_5h` y `uso_semanal < umbral_semanal`. Si no, **termina el ciclo**: di el uso de cada ventana, qué paso no cupo y cuánto costaba, y `resetsIn` de la ventana que lo impide. Salta al paso 9.
3. `status: unavailable` → pregunta al usuario si sigue sin tope.
4. `status: not_applicable` → sigue sin tope y dilo una vez.
5. Anota una fila en `registro.md` con el uso antes. Cuando el paso termine (subagente que regresa o aviso de la sesión ejecutora), llena «Uso 5 h después» con una nueva lectura.

## Ciclo

### 1. Estado

`node scripts/agent/bandeja.mjs estado`. Si sale con código 1, muestra los errores al usuario y no toques los archivos rotos.

### 2. Lotes en curso

- Para cada lote en `ejecutando`, consulta su `sesion` con `get_session` para saber si ya terminó su turno (solo devuelve metadatos) y lee su reporte con `list_events` (`session_id` = `sesion`). Si ya terminó, aplica el paso 8.
- Para cada lote en `listo`: haz `git fetch origin` y, si `git branch --merged origin/main` incluye su `rama`, cambia `estado` a `publicado`.

### 3. Auditar

Cada hallazgo en `nuevo`, en grupos de hasta `max_auditorias_paralelo`: comprueba tokens con la suma y lanza en **un mismo mensaje** una llamada Agent por hallazgo, `subagent_type: auditor`, prompt `Bandeja: <B>. Hallazgo: H-xxxx.`

### 4. Clasificar

Si en este ciclo hubo auditorías nuevas, o hay hallazgos en `auditado`: comprueba tokens y lanza una llamada Agent, `subagent_type: clasificador`, prompt `Bandeja: <B>.`

### 5. Planear

Cada lote en `clasificado`: comprueba tokens y lanza Agent, `subagent_type: planificador`, prompt `Bandeja: <B>. Lote: L-xxxx. Respuestas del usuario: ninguna.` Los lotes que no dependen entre sí se pueden planear en un mismo mensaje.

### 6. Aprobar

Si no hay lotes en `planeado`, sigue al paso 7.

1. Para cada lote en `planeado`, ordenados por prioridad (`ahora`, `pronto`, `cuando-haya-tiempo`) y luego por ID, escribe en el chat un bloque corto sacado del brief: ID, prioridad, tamaño, hallazgos, «Qué cambia y por qué», número de archivos (y la lista si son 8 o menos), «Paralelo», «Preguntas abiertas» con su recomendado y la ruta del plan.
2. Pregunta con AskUserQuestion, hasta 4 preguntas por llamada, una por lote: «¿Qué hacemos con L-xxxx (<resumen de 5 palabras>)?», opciones «Aprobar», «Posponer», «Descartar». Las preguntas abiertas de los lotes que el usuario quiera aprobar van como preguntas aparte, con el recomendado como primera opción.
3. Aplica cada respuesta en el frontmatter del brief:
   - Aprobar sin respuestas distintas al recomendado → `estado: aprobado`.
   - Aprobar con alguna respuesta distinta al recomendado → comprueba tokens, vuelve a llamar al planificador con `Respuestas del usuario: <las respuestas>` y después `estado: aprobado`.
   - Posponer → `estado: pospuesto`. Descartar → `estado: descartado`.
4. Un lote `pospuesto` solo vuelve si el usuario lo pide (por ejemplo «/orquestar retoma L-0004»): pasa a `planeado` y entra a esta aprobación. Si `vigente` dice que cambió, antes se audita y planea otra vez (paso 7.3.1). Un lote `descartado` no vuelve.

### 7. Ejecutar

1. `git fetch origin` y `git rev-list --count main..origin/main`. Si `main` está atrás, pide permiso al usuario para `git pull --ff-only` en `main` antes de lanzar (en `simular`, solo avísalo). Si el checkout principal no está en `main`, dilo y no lances.
2. Candidatos: lotes en `aprobado` cuyos `depende_de` están todos en `publicado`, ordenados por prioridad y luego por ID. Un lote en `listo` aún no está en `main`, y la sesión del ejecutor parte de `main`.
3. Para cada candidato, en orden:
   1. `node scripts/agent/bandeja.mjs vigente L-xxxx`. Si sale con código 2, muestra el error y deja el lote en cola. Si sale con código 1, reaudita: comprueba tokens; llama otra vez al auditor por cada hallazgo del lote, con prompt `Bandeja: <B>. Hallazgo: H-xxxx. Reauditoría.`; en el brief pon `commit_auditoria: <git rev-parse --short main>`, `archivos` = la unión de los `archivos` de las auditorías nuevas, `tamano` con el criterio del auditor aplicado a esa unión, y `migracion`, `nucleo` y `regla_producto` en `true` si alguna de las auditorías nuevas lo tiene; pon `estado: clasificado` y llama al planificador. El lote vuelve a la aprobación (paso 6) en el siguiente `/orquestar`. Mientras tanto, sigue con el siguiente candidato.
   2. `node scripts/agent/bandeja.mjs choques L-xxxx <lotes en ejecutando>`. Si hay choque, se queda en cola. Anota el motivo. Si sale con código 2, muestra el error y deja el lote en cola.
   3. Si ya hay `max_ejecuciones` en `ejecutando`, se queda en cola.
   4. Comprueba tokens con `ejecutar <tamaño>` más el costo de los lotes que ya lanzaste (o simulaste) en este ciclo: su gasto todavía no aparece en `get_usage`.
   5. En `simular`: anota «lanzaría L-xxxx con <modelo>», agrégalo a la lista de lanzamientos simulados y sigue con el siguiente sin cambiar el estado. En los pasos 2 y 3 de los candidatos que siguen, cuenta esa lista como si sus lotes estuvieran en `ejecutando`.
   6. Lanza con `start_session`:
      - `initiation: "user_asked"`, `context: "fresh"`, `use_worktree: true`, `source_branch: main`, título `Lote L-xxxx · <resumen corto>`.
      - `prompt`: el brief de abajo. `background` (obligatorio con `fresh`, al menos 80 caracteres): un párrafo que diga que es un lote del flujo de hallazgos de Cita Ágil, el objetivo del lote tomado de «Qué cambia y por qué», y que termina en un commit en su propia rama, sin PR, merge ni deploy.
      - `branch_name`: solo el slug `lote-Lxxxx-<slug>` (la app añade su propio prefijo y un sufijo); el ejecutor crea `cursor/lote-Lxxxx-<slug>` con el paso 2 de su brief. La rama se forma así: `L-0003` → `cursor/lote-L0003-<slug>`, donde `<slug>` son de 2 a 4 palabras del «Qué cambia» del brief, en minúsculas, sin acentos y unidas con guiones (ejemplo: `cursor/lote-L0003-calendario-abrir-reserva`). Usa ese mismo nombre en el brief de la sesión y en el paso 7.3.7.
      - `model`: `sonnet` para XS/S; `opus` para M/L. La app ignora un modelo superior al de esta sesión: si esta sesión no está en Opus, díselo al usuario antes de lanzar un lote M/L.
      - Antes de la llamada escribe una línea en negritas con el título y una frase de qué hará.

      Brief de la sesión:

      ```text
      Ejecuta el lote L-xxxx de la bandeja de hallazgos de Cita Ágil.

      Plan: <B>/lotes/L-xxxx/plan.md
      Brief: <B>/lotes/L-xxxx/brief.md
      Reglas del ejecutor: docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md §8

      Antes de empezar:
      1. Lee AGENTS.md y el plan completo.
      2. Si tu rama no se llama cursor/lote-Lxxxx-<slug>, créala: git switch -c cursor/lote-Lxxxx-<slug>
      3. export PATH="$HOME/.local/node/bin:$PATH" && pnpm install --frozen-lockfile

      Ejecuta el plan con superpowers:subagent-driven-development.
      - No toques main, no abras PR, no hagas merge ni deploy.
      - Toca un archivo fuera de la lista «archivos» del brief solo si el plan no se puede cumplir sin él, y repórtalo.
      - No edites AGENTS.md, docs/status.md, docs/decisions.md, el plan maestro ni nada en <B>.
      - Un solo commit al final en tu rama, con "Lote: L-xxxx" en el cuerpo.

      Al terminar devuelve: nombre de tu rama, archivos tocados, comandos de prueba que corriste con su resultado, qué quedó implementado y qué verificado, pendientes y supuestos aplicados.
      ```

   7. Edita el brief: `estado: ejecutando`, `rama: cursor/lote-Lxxxx-<slug>`, `sesion: <id de la sesión que devolvió start_session>`.
4. Lo que no se lanzó queda en `aprobado`: esa es la cola.

### 8. Al terminar una ejecución

Llega como aviso de la app cuando la sesión termina su turno, o lo detectas en el paso 2.

1. Lee el reporte de la sesión con `list_events` (`session_id` = `sesion`). Si la sesión pregunta algo al usuario, no la marques: pásale la pregunta al usuario. Si el reporte trae una rama distinta de `rama` del brief, corrige `rama` con la del reporte antes de seguir.
2. `git diff --name-only main...<rama>` y compáralo con `archivos` del brief. Lista los archivos fuera de alcance.
3. El reporte debe traer comandos de prueba con su resultado y un commit en la rama (`git log --oneline main..<rama>`). Si los trae y las pruebas pasaron → `estado: listo`. Si no, o si falló → `estado: bloqueado` y copia el motivo al cuerpo del brief bajo «## Bloqueo».
4. Llena el «Uso 5 h después» en `registro.md`.
5. Si quedan lotes en cola, vuelve al paso 7.

### 9. Cierre

Resume en el chat:

- Lotes `listo` con su rama y los archivos fuera de alcance, si hubo.
- Lotes `bloqueado` con su motivo.
- Lotes en cola (`aprobado`) y por qué no se lanzaron.
- Lotes `ejecutando` que siguen corriendo.
- Pospuestos y hallazgos sin procesar.
- Uso actual de las dos ventanas y hora de reinicio.

Para probar una rama `listo`: `git worktree list` muestra dónde está. Se publica con el playbook («Publicar y desplegar») solo cuando el usuario lo dice.
