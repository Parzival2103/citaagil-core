# Flujo de hallazgos: auditar, clasificar, planear y orquestar — diseño

> **For agentic workers:** herramienta de desarrollo, no del producto. No cambia la app, el schema ni `docs/funciones/`. Aprobado en chat el 2026-11-12 (entrada por chat, orquestador bajo demanda, aprobación antes de ejecutar, rama propia sin PR con agrupación de pequeños, umbral + reserva de tokens, Enfoque A). Reglas del repo: `AGENTS.md`. Proceso: `docs/agent/playbook.md`. Primer caso de prueba: el clic en un día ocupado del calendario (CA-H2). Ajustado el 2026-11-12, con aprobación del usuario, a lo que quedó implementado tras las revisiones: reauditoría completa, dependencias contra `publicado`, contrato de sesiones de la app, `simular` que cuenta sus propios lanzamientos y validación del script.

**Goal:** que el usuario escriba en el chat, en un párrafo, un error o un cambio que encontró usando la app, y que un flujo de agentes lo audite en el repo, lo clasifique (prioridad, tamaño, lote), escriba brief y plan, y lo ejecute en una rama propia cuando el usuario lo apruebe, en paralelo si no choca con otro lote y solo si la ventana de tokens lo permite.

**Architecture:** dos skills de Claude Code (`/hallazgo`, `/orquestar`) y tres subagentes (`auditor`, `clasificador`, `planificador`) en `.claude/`. El estado vive en archivos Markdown bajo `.bandeja/`, que Git ignora. Las decisiones deterministas (IDs, choques entre lotes, vigencia) las calcula `scripts/agent/bandeja.mjs`, no el modelo. Cada lote aprobado se ejecuta en una sesión propia de la app de escritorio, con worktree y rama `cursor/lote-…`.

## Decisiones (usuario, 2026-11-12)

| Pregunta | Respuesta |
|---|---|
| ¿Dónde se escribe un hallazgo? | En el chat, con `/hallazgo <párrafo>`. El skill lo guarda. |
| ¿Cómo corre el orquestador? | Bajo demanda: `/orquestar`. Procesa la cola y se detiene al llegar al tope de tokens o al vaciarse. |
| ¿Cuándo aprueba el usuario? | Antes de ejecutar. Auditoría, clasificación, brief y plan corren solos. |
| ¿Cómo queda una ejecución? | Rama propia `cursor/lote-…` con commit, sin PR ni merge. Se publica con `publicar.sh` cuando el usuario lo dice (playbook, «Publicar y desplegar»). |
| ¿Se agrupan hallazgos? | Sí. Los pequeños o los que comparten archivos van en un mismo lote, con un solo plan y una sola rama, incluidos hallazgos anteriores cuyo lote aún no se aprueba. |
| ¿Regla de tokens? | Umbral + reserva: no se lanza nada si la ventana de 5 h quedaría arriba de 70% con el costo estimado del paso, o si la semanal pasa de 80%. |
| ¿Enfoque? | A: skills + subagentes dentro de la sesión del orquestador; solo las ejecuciones son sesiones propias. |

## 1. Piezas

| Pieza | Archivo | Tipo | Modelo | Herramientas |
|---|---|---|---|---|
| Entrada | `.claude/skills/hallazgo/SKILL.md` | skill | el de la sesión | Bash (`bandeja.mjs`), Write |
| Auditor | `.claude/agents/auditor.md` | subagente | `sonnet` | Read, Grep, Glob; Write y Edit (solo su auditoría en `.bandeja/auditorias/` y el `estado` del hallazgo); Bash de solo lectura (`git log`, `git grep`, `git show`, `git diff`, `git rev-parse`, `ls`) |
| Clasificador | `.claude/agents/clasificador.md` | subagente | `haiku` | Read, Glob; Write y Edit (solo bajo `.bandeja/lotes/` y el frontmatter de los hallazgos); Bash (`bandeja.mjs`, `git merge-base`) |
| Planificador | `.claude/agents/planificador.md` | subagente | `sonnet` | Read, Grep, Glob, Bash; Write y Edit (solo `plan.md` y el brief de su lote, bajo `.bandeja/lotes/`) |
| Orquestador | `.claude/skills/orquestar/SKILL.md` + `costos.md` | skill | el de la sesión | Agent, uso del plan (`get_usage`), sesiones (`start_session`, `list_sessions`, `get_session`, `list_events`), AskUserQuestion, Bash |
| Ejecutor | sesión de la app con worktree | sesión | `sonnet` para XS/S, `opus` para M/L (Opus solo si `/orquestar` corre en Opus: la app ignora un modelo superior al de la sesión que lanza) | las de la sesión; sigue `subagent-driven-development` |
| Script | `scripts/agent/bandeja.mjs` + `scripts/agent/bandeja.test.mjs` | Node sin dependencias | — | — |

Los subagentes nunca editan código, `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, el spec ni el plan maestro. Solo el ejecutor edita código, y solo en su worktree.

## 2. Bandeja (`.bandeja/`)

Carpeta en la raíz del checkout principal, en `.gitignore`. Los worktrees la leen por ruta absoluta; el orquestador pasa esa ruta en el brief de cada ejecución.

```
.bandeja/
  hallazgos/H-0007.md        texto del usuario + estado
  auditorias/H-0007.md       resultado del auditor
  lotes/L-0003/brief.md      resultado del clasificador
  lotes/L-0003/plan.md       resultado del planificador
  registro.md                bitácora del orquestador
```

Cada archivo de hallazgo y de lote empieza con frontmatter YAML. IDs con cuatro dígitos, consecutivos, que no se reutilizan.

```yaml
# hallazgos/H-0007.md
id: H-0007
fecha: 2026-11-12
commit: dc0e4b4          # HEAD de main al registrarlo
estado: nuevo            # nuevo | auditado | en-lote
lote: null               # L-0003 cuando entra a un lote
```

```yaml
# lotes/L-0003/brief.md
id: L-0003
estado: clasificado      # ver §3
prioridad: pronto        # ahora | pronto | cuando-haya-tiempo
tamano: S                # XS | S | M | L
hallazgos: [H-0007, H-0009]
archivos: [src/app/(app)/calendario/page.tsx, ...]   # todos los que tocará, incluidas pruebas y docs
migracion: false
nucleo: false            # toca prisma/, src/lib/time, src/lib/authz o dinero
regla_producto: true     # cambia una regla del spec o de docs/funciones
depende_de: []           # lotes que deben terminar antes
commit_auditoria: dc0e4b4
rama: null               # cursor/lote-L0003-<slug> al lanzarse
sesion: null             # id de la sesión ejecutora
```

Las listas (`hallazgos`, `archivos`, `depende_de`) van siempre entre corchetes y en una sola línea; un valor suelto, como `archivos: src/x.ts`, deja el brief roto (§9). El cuerpo de cada archivo es Markdown libre con las secciones de §4.

## 3. Estados

```
hallazgo:  nuevo → auditado → en-lote
lote:      clasificado → planeado → aprobado → ejecutando → listo → publicado
                            ↘ pospuesto        ↘ bloqueado
                            ↘ descartado
           aprobado → clasificado        (reauditoría: main cambió sus archivos, §5 paso 7)
```

- Un lote en `clasificado` o `planeado` se puede reorganizar: el clasificador puede sumarle o quitarle hallazgos, y entonces el planificador lo vuelve a planear.
- Desde `aprobado`, el lote queda congelado. Un hallazgo nuevo que toque sus archivos va a otro lote con `depende_de` apuntando a él. La única vuelta atrás es la reauditoría: si `bandeja.mjs vigente` encuentra cambios en `main`, el lote se reaudita, vuelve a `clasificado`, se planea otra vez y pide aprobación en el siguiente `/orquestar`.
- Un lote con `depende_de` solo se lanza cuando todos sus predecesores están en `publicado`. `listo` no basta: el ejecutor parte de `main`, y una rama `listo` todavía no está ahí.
- `pospuesto` vuelve a la cola en el siguiente `/orquestar` solo si el usuario lo pide. `descartado` no vuelve.
- `listo` = rama con commit y pruebas verdes según el reporte del ejecutor, esperando que el usuario la pruebe. `publicado` lo marca el orquestador en el paso 2 de §5 cuando `git branch --merged main` incluye la rama.
- `bloqueado` = la ejecución falló o se detuvo. Guarda el reporte y no frena a otros lotes, salvo a los que dependen de él.

## 4. Contratos de cada agente

### 4.1 `/hallazgo`

- Recibe uno o varios párrafos. Si el mensaje trae varios hallazgos claramente separados (lista o párrafos distintos), crea uno por cada uno.
- Guarda el texto tal cual, sin resumir ni corregir. No pregunta nada.
- Responde con los IDs creados y cuántos hallazgos hay en `nuevo`.

### 4.2 Auditor (un hallazgo por llamada)

Entrada: el hallazgo y la ruta del repo. Salida en `auditorias/H-xxxx.md`:

1. **Comportamiento actual**, con `archivo:línea`.
2. **Dónde cae el cambio**: lista exacta de archivos por tipo (código, prueba, doc, spec).
3. **Reglas afectadas**: § del spec, `CAL-RN-xx` u otros IDs de `docs/funciones/`, `D-xx`, `CA-xx`. Si **cambia una regla de producto**, lo dice explícitamente.
4. **Capas**: UI, consulta, servicio, caso de uso, schema o migración, worker.
5. **Qué puede romper**: otros flujos, enlaces, pruebas unitarias y E2E que dependen de la conducta actual.
6. **Tamaño**: XS (≤ 2 archivos, sin lógica nueva), S (≤ 5 archivos, una capa), M (varias capas o cambio de regla), L (migración o más de 10 archivos).
7. **Preguntas abiertas**: decisiones que solo el usuario puede tomar, cada una con una opción recomendada.

Si no encuentra con certeza dónde vive el comportamiento, marca la auditoría como `incierta` y lo dice en las preguntas abiertas. No propone código.

El `commit` de la auditoría es `git rev-parse --short main`, porque `vigente` compara contra `main`. Si el prompt termina en `Reauditoría.`, sobrescribe su auditoría y no cambia el estado del hallazgo (ya está `en-lote`).

### 4.3 Clasificador (una llamada por ciclo)

Entrada: auditorías con hallazgo en `auditado`, lotes en `clasificado` o `planeado`, y lotes en `aprobado`, `ejecutando` o `listo` (solo para dependencias). Salida: `brief.md` de cada lote nuevo o cambiado, y el campo `lote` de cada hallazgo.

**Prioridad**

- `ahora`: fechas, dinero o datos incorrectos, o algo que impide una tarea diaria.
- `pronto`: molesta en el uso diario, pero hay forma de hacerlo.
- `cuando-haya-tiempo`: cosmético o mejora.

**Agrupación**

- Dos hallazgos van al mismo lote si comparten algún archivo, o si los dos son XS/S del mismo módulo (`src/modules/<m>` o la misma carpeta de `src/app`).
- Un lote no pasa de tamaño M.
- Un hallazgo con migración va solo.
- Nada entra a un lote en `aprobado` o posterior.
- Si lotes que comparten archivos se separan (por ejemplo, porque juntos pasarían de M), el posterior lleva al anterior en `depende_de`.
- La prioridad de un lote es la más alta de sus hallazgos.

**Brief** (cuerpo): qué cambia y por qué, en lenguaje llano; hallazgos incluidos; archivos; tamaño; prioridad; lotes con los que puede correr en paralelo (según `bandeja.mjs choques`); preguntas abiertas unidas de sus auditorías.

### 4.4 Planificador (un lote por llamada)

Entrada: brief y auditorías del lote. Salida: `plan.md` con el formato de `writing-plans`, más estas reglas:

- Escribe `plan.md` y, en el brief, solo cambia `estado` a `planeado`.
- Usa solo los archivos y reglas de la auditoría. Si necesita otro archivo, lo agrega él mismo a `archivos` del brief y lo dice en su respuesta.
- No fija la rama: el plan remite a la que da el brief de la sesión, que fija el orquestador al lanzar (§5 paso 7).
- Si `regla_producto: true`, la primera tarea actualiza el spec, la regla en `docs/funciones/`, el manual y los casos de QA afectados, y cierra con `pnpm docs:check`.
- Cada tarea cita sus `R-xx`, `CA-xx` o IDs de regla (AGENTS.md, «Inicio y cierre de cada tarea»).
- Cada pregunta abierta sin respuesta va al plan con la opción recomendada, marcada como **supuesto**.
- La última tarea es verificar: prueba del riesgo, `typecheck`, `lint`, `build` si aplica y, si hay pantalla de negocio, revisión renderizada en 390 y 1280 (D-25).

## 5. Ciclo de `/orquestar`

1. **Estado y ventana.** Lee `.bandeja/` (`bandeja.mjs estado`) y el uso del plan. Si la ventana de 5 h está en 70% o más, o la semanal en 80% o más, informa a qué hora se reinicia y termina. Antes de cada lanzamiento posterior repite la comprobación de §6.
2. **Lotes en curso.** Para cada lote en `ejecutando`, consulta su sesión: `get_session` dice si terminó su turno (solo da metadatos) y `list_events` trae su reporte. Si ya terminó, aplica el paso 8. Tras `git fetch origin`, cada lote en `listo` cuya rama aparece en `git branch --merged origin/main` pasa a `publicado`.
3. **Auditar.** Cada hallazgo en `nuevo` va al auditor, hasta 3 en paralelo.
4. **Clasificar.** Si hubo auditorías nuevas, una llamada al clasificador.
5. **Planear.** Cada lote en `clasificado` va al planificador.
6. **Aprobar.** Muestra los lotes en `planeado`, por prioridad, con su brief resumido (tamaño, archivos, paralelo con, preguntas abiertas). Para cada uno el usuario elige: aprobar, posponer o descartar, y contesta las preguntas abiertas. Si una respuesta contradice un supuesto del plan, el planificador lo corrige antes de marcarlo `aprobado`.
7. **Ejecutar.** Toma los lotes `aprobado` cuyos `depende_de` están todos en `publicado` (§3), en orden de prioridad y luego de antigüedad. Para cada uno:
   - `bandeja.mjs vigente L-xxxx`: si alguno de sus archivos cambió en `main` desde `commit_auditoria` (código 1), se reaudita. El auditor corre otra vez por cada hallazgo (`Reauditoría.`); el orquestador pone en el brief `commit_auditoria` = `main`, `archivos` = la unión de las auditorías nuevas, `tamano` recalculado y `migracion`, `nucleo` y `regla_producto` en `true` si alguna auditoría nueva lo tiene; el lote vuelve a `clasificado`, el planificador lo planea y pide aprobación en el siguiente `/orquestar`. Con código 2 (brief roto), el lote queda en cola y se muestra el error.
   - `bandeja.mjs choques`: solo se lanza si cumple §7 con los lotes en `ejecutando`. Con código 2, queda en cola.
   - Comprobación de tokens (§6), sumando el costo de los lotes ya lanzados en este ciclo.
   - Lanza una sesión con `start_session` (`context: "fresh"`, worktree desde `main` actualizado): `prompt` = el brief de la sesión, con la ruta absoluta del plan, la del brief, este extracto de reglas (AGENTS.md, §8 de este documento) y lo que debe devolver; `background` = un párrafo de al menos 80 caracteres con el objetivo del lote; `branch_name` = solo el slug (`lote-L0003-<slug>`), porque la app le pone su propio prefijo y sufijo; la rama `cursor/lote-L0003-<slug>` la crea el ejecutor con el primer paso de su brief. Modelo según tamaño (§1).
   - Marca el lote `ejecutando` con `rama` y `sesion`.
   - Lo que no cabe queda en `aprobado` (la cola).
8. **Al terminar una ejecución** (aviso de la app o paso 2): lee el reporte con `list_events` y, si trae otra rama, corrige `rama` en el brief; compara `git diff --name-only main...<rama>` con `archivos` del brief y lista los que quedaron fuera de alcance; revisa que el reporte traiga comandos de prueba corridos con su resultado; marca `listo` o `bloqueado`; anota en `registro.md`; si la ventana alcanza, vuelve al paso 7.
9. **Cierre.** Resume al usuario: lotes `listo` con su rama, `bloqueado` con su motivo, en cola, pospuestos y el uso actual. No hace commit en `main`, no abre PR ni hace merge ni deploy.

El orquestador no edita código ni hace las tareas de los subagentes él mismo.

**`/orquestar simular`** corre los pasos 1 a 6 igual, pero en el paso 7 no lanza sesiones, no marca lotes `ejecutando` y no actualiza `main` (solo avisa si está atrás): muestra qué lanzaría, con qué modelo, qué queda en cola y por qué (choque, tope de ejecuciones o tokens). Cada lanzamiento simulado cuenta como si estuviera en `ejecutando` para los candidatos que siguen: choques, tope de ejecuciones y suma de costos. Sirve para revisar antes de gastar y para probar CA-H4 y CA-H5.

## 6. Tokens

- Fuente: la herramienta de uso del plan de la app de escritorio (ventana de 5 h y semanal, con porcentaje y hora de reinicio).
- Regla: se lanza un paso solo si `uso_5h + costo_estimado < 70` y `uso_semanal < 80`. Al lanzar ejecuciones, `costo_estimado` incluye el de los lotes ya lanzados (o simulados) en el mismo ciclo, porque su gasto aún no aparece en la lectura.
- Costos estimados iniciales (`costos.md`, en % de la ventana de 5 h): auditar 2, clasificar 1, planear 3, ejecutar XS 4, S 8, M 20, L 35.
- `registro.md` anota, por paso, fecha, lote o hallazgo, uso antes y uso después. Los costos los ajusta el usuario a mano con esos datos; no se recalibran solos, porque con sesiones en paralelo la medición sale mezclada.
- Si la herramienta dice que el uso no está disponible, el orquestador pregunta al usuario antes de seguir. Si dice que no aplica (clave de API), sigue sin tope y lo avisa.

## 7. Paralelo o cola

Dos lotes pueden estar en `ejecutando` a la vez solo si:

1. sus listas `archivos` no comparten ninguno;
2. ninguno tiene `migracion: true` (AGENTS.md: un integrador toca schema y migraciones);
3. ninguno tiene `nucleo: true`;
4. no hay ya 2 ejecuciones en curso (tope por plan Pro, en `costos.md`).

`bandeja.mjs choques` aplica las reglas 1 a 3 sobre los frontmatter; el orquestador aplica la 4.

## 8. Reglas para el ejecutor

- Rama propia `cursor/lote-…`, la que da el brief de la sesión, desde `main` actualizado. No toca `main`, no abre PR, no hace merge ni deploy.
- Sigue el plan tarea por tarea. Un archivo fuera de `archivos` se puede tocar solo si el plan no se puede cumplir sin él, y se reporta.
- No edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, el plan maestro ni `.bandeja/`.
- Commit al final en su rama, con `feat|fix|test|docs(scope): …` y el ID del lote en el cuerpo.
- Devuelve: archivos tocados, comandos de prueba corridos con su resultado, implementado vs verificado, pendientes y supuestos aplicados.

## 9. `scripts/agent/bandeja.mjs`

Node sin dependencias. Solo lee `.bandeja/` y Git; no escribe nada (los archivos los escriben los skills y subagentes). Ruta de la bandeja por `--bandeja` o, por defecto, `<raíz del checkout principal>/.bandeja` (la raíz sale de `git rev-parse --git-common-dir`, para que funcione desde un worktree).

| Comando | Hace |
|---|---|
| `ruta` | Ruta absoluta de la bandeja. |
| `nuevo-id hallazgo\|lote` | Siguiente ID libre. |
| `estado` | Tabla de hallazgos y lotes con su estado, prioridad y tamaño. |
| `choques [L-a L-b …]` | Pares de lotes que no pueden correr juntos y por qué (reglas 1 a 3 de §7). Sin argumentos, todos los `aprobado` y `ejecutando`. |
| `vigente L-xxxx` | Archivos del lote que cambiaron en `main` desde `commit_auditoria`. Sale con código 1 si hay alguno. |

Códigos de salida: `0` bien; `1` `estado` con archivos rotos o `vigente` con cambios; `2` uso incorrecto o error.

Validación: un archivo con frontmatter mal formado, o un lote cuyo `archivos`, `depende_de` o `hallazgos` no es una lista, va a `errores` y el lote se omite. `estado` muestra esos errores y sale con 1. `choques` y `vigente` no deciden sobre una bandeja incompleta: si hay errores, los imprimen y salen con 2. `commit_auditoria` debe ser un hash (`[0-9a-f]`, de 4 a 40 caracteres); otro valor es un error, para que no llegue a Git como opción.

Pruebas con `node --test scripts/agent/*.test.mjs` sobre una bandeja temporal: IDs consecutivos y sin reutilizar, choques por archivo, migración y núcleo, vigencia con un repo Git temporal, `commit_auditoria` no válido, listas escritas como valor suelto y frontmatter mal formado (error claro, sin tirar el proceso).

## 10. Documentación

- `.gitignore`: `.bandeja/`.
- `docs/agent/playbook.md`: sección «Hallazgos» de pocas líneas que dice cuándo usar `/hallazgo` y `/orquestar` y enlaza a este documento. No copia las reglas.
- `docs/agent/README.md`: una fila para la bandeja.
- `pnpm docs:check` en verde.

## 11. Criterios de aceptación

- **CA-H1** `/hallazgo` con dos párrafos crea `H-0001` y `H-0002` en `nuevo`, con el texto idéntico al del mensaje.
- **CA-H2** El auditor, con el hallazgo del calendario («si un día tiene una sola reserva, al tocarlo abrir esa reserva»), llega por sí solo a: el `href` de la celda en `src/app/(app)/calendario/page.tsx`; que el «Volver» de `src/app/(app)/eventos/[id]/event-header.tsx` lleva a `?dia=` y por eso el cambio no puede ir en el manejo de `dia`; que un día con solo un bloqueo debe seguir abriendo la hoja; la pregunta sobre eventos que vienen del día anterior; y que cambia spec §7.2 y `CAL-RN-04`. Tamaño M con `regla_producto: true`.
- **CA-H3** Dos hallazgos XS que tocan el mismo archivo quedan en un solo lote. Un hallazgo nuevo que toca archivos de un lote en `aprobado` crea otro lote con `depende_de`.
- **CA-H4** Con dos lotes aprobados sin archivos en común, `/orquestar` lanza dos sesiones. Con archivos en común, lanza uno y deja el otro en cola.
- **CA-H5** Con la ventana de 5 h en un valor tal que `uso + costo ≥ 70`, `/orquestar` no lanza el paso e informa la hora de reinicio.
- **CA-H6** Al terminar una ejecución, el lote queda `listo` con su rama, y el resumen lista los archivos que quedaron fuera de `archivos`, si los hay.
- **CA-H7** `node --test scripts/agent/*.test.mjs` en verde.

## 12. Fuera de alcance

- Ejecución sin aprobación, programada o en bucle (`/loop`, tareas programadas). Se puede añadir después sobre el mismo estado.
- Issues de GitHub u otra entrada que no sea el chat.
- Recalibración automática de costos.
- Uso desde Cursor: los archivos de `.bandeja/` son Markdown y Cursor los puede leer, pero los skills y subagentes son de Claude Code.
