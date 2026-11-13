# Playbook — procesos repetidos

No dupliques el spec. Cada paso dice qué archivo leer y qué archivo escribir.

## Empezar una sesión

1. Lee `AGENTS.md`, `docs/status.md` y `docs/agent/compilacion.md`.
2. Corre `bash scripts/agent/contexto.sh`.
3. Si `docs/status.md` y Git no coinciden, anótalo en el cierre. No reescribas el historial para que “cuadre”.
4. El trabajo a medias se deja o se incorpora. No hagas `reset --hard` ni borres archivos sin que el usuario lo pida.
5. Si la compilación dice que el siguiente paso es ejecutar un plan, lee solo la tarea que toca, no el plan entero.

## Ejecutar un plan (SDD)

1. El plan y su alcance están nombrados en `compilacion.md`.
2. Una tarea a la vez. El ejecutor no edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el plan maestro.
3. Una migración nueva por tarea. No se editan migraciones ya aplicadas.
4. Al cerrar la tarea, el coordinador escribe una fila en `docs/status.md`: implementado, verificado, comando corrido y resultado. No escribas “debería pasar”.
5. Una decisión de producto que no esté en el plan se anota en el plan o en el spec, no solo en el chat. Si es un fallo del plan, se corrige ahí.

## Verificar

Desde la raíz del repo, con `pnpm` en el `PATH` (`$HOME/.local/node/bin`):

- `pnpm test` — Vitest, sin base de datos
- `pnpm test:db` — Vitest contra PostgreSQL
- `pnpm test:e2e` — Playwright
- `pnpm typecheck` · `pnpm lint` · `pnpm build`

Una pantalla de negocio no se declara verificada sin recorrerla en móvil (390×844) y escritorio (≥1280): carga, error, vacío y contenido largo.

## Documentar una entrega

Al cerrar cada Vn (antes del merge), actualiza la documentación del área:

1. Cambia las etiquetas de estado (`Disponible` / `En construcción` / `Planeado`) según `docs/status.md` y Git.
2. Catálogo (`docs/funciones/`): reglas nuevas, cambiadas o retiradas (`retirada en Vn`, sin reutilizar el ID).
3. Manual: tareas nuevas por rol.
4. QA: casos nuevos y matriz de permisos.
5. Técnica: módulos, datos y trabajos si cambiaron.
6. Producto: solo si cambia lo que el producto hace para el cliente, con aprobación del usuario.
7. Glosario.
8. `pnpm docs:check` en verde.

## Publicar y desplegar

El ciclo completo (commit, pull request, merge y deploy) solo corre cuando el usuario dice que una sección ya está terminada y no va a pedir más cambios. Mientras se itera, se prueba en local. No se publica ni se despliega “para ir dejando limpio”, ni al cerrar un ajuste suelto, ni porque el árbol tenga cambios.

Deploy no corre salvo que el usuario lo pida con esas palabras (deploy, publicar en staging, subir a staging). Tarda unos diez minutos y corta el trabajo seguido. Un “haz el commit” o “abre el PR” no incluye el deploy.

Cuando el usuario avisa que esa sección ya quedó:

1. `bash scripts/ops/publicar.sh --yes --branch cursor/nombre --message "feat(scope): …"`
   Hace el commit de lo pendiente (no incluye `.env`), el push, el pull request, el merge a `main` y deja el repo en `main` actualizado. La rama debe empezar por `cursor/`. Este script no despliega.
2. `bash scripts/ops/deploy-staging.sh --yes HEAD`
   Solo en ese aviso explícito. Sube ese `main` a https://staging.citaagil.com. No revierte migraciones si hay que volver atrás: `scripts/ops/deploy-staging.sh --rollback`.

Antes del primero: la sección «Documentar una entrega» y `pnpm docs:check` en verde. El mensaje del commit es el título del pull request.

## Hallazgos

Errores o cambios que aparecen al usar la app, fuera de una entrega.

1. `/hallazgo <párrafo>` guarda el texto tal cual en `.bandeja/` (fuera de Git). No investiga.
2. `/orquestar` audita, clasifica en lotes, planea y pide aprobación. Cada lote aprobado corre en su sesión, con rama `cursor/lote-…` y sin PR. `/orquestar simular` muestra qué lanzaría sin lanzar.
3. Estado rápido: `node scripts/agent/bandeja.mjs estado`.
4. Una rama en `listo` se prueba en local y se publica con «Publicar y desplegar» cuando el usuario lo dice.

Reglas y estados: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md`. Topes de tokens: `.claude/skills/orquestar/costos.md`.

## Compactar

Hazlo cuando el chat pese, antes de que se resuma solo, o cuando el usuario diga «compila» o «cierra la sesión».

1. Lo que ya está en el spec, en `docs/decisions.md` o en un plan no se copia. Se enlaza.
2. Reescribe `docs/agent/compilacion.md` de cero, con esta forma y sin pasar de unas 80 líneas:
   - Fecha y último commit (`git rev-parse --short HEAD`)
   - Dónde vamos (una frase)
   - Hecho que no hay que rehacer
   - Decisiones de esta etapa que el plan ya fija (enlace a la sección, no el texto)
   - Qué no reabrir
   - Siguiente paso, con el archivo del plan y el número de tarea si aplica
3. Si el estado de la entrega cambió, actualiza `docs/status.md` en el mismo cierre.
4. No pegues contraseñas, tokens ni el contenido de `.env`.
5. La compilación vieja se reemplaza. El historial queda en Git.
