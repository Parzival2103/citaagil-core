# Cómo contribuir

Una entrega de Cita Ágil sigue un ciclo corto: contrato, alcance, plan, ejecución, revisión y cierre. Esta página lo resume y dice dónde está cada pieza; las reglas normativas viven en [`AGENTS.md`](../../AGENTS.md) y los procesos repetidos, en el [playbook](../agent/playbook.md). No se copian aquí.

Revisado: 2026-10-21 contra `45a6282`.

## El ciclo de una entrega

1. **Spec (contrato).** El [spec del producto](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md) fija decisiones, invariantes, permisos y criterios de aceptación. Solo cambia con aprobación del usuario; un hallazgo se corrige en el spec o en el plan afectado, no en un tercer documento.
2. **Alcance.** Cada entrega (V0, V1…) tiene un documento de alcance en `docs/superpowers/plans/` (`…-scope.md`) con las decisiones acordadas, el modelo de datos y las reglas de dominio. Las decisiones que precisan o se apartan del spec se marcan `[spec]` y el coordinador las lleva al spec con aprobación.
3. **Plan.** Con el alcance aprobado se escribe el plan ejecutable (`…-implementation.md`) con la skill `writing-plans`: tareas pequeñas, cada una con los requisitos y criterios que cubre (`R-xx`, `CA-xx`, `D-xx`), los archivos y los pasos de prueba primero.
4. **Ejecución con SDD (`subagent-driven-development`).** El coordinador despacha una tarea a la vez a un ejecutor, entregándole las reglas de `AGENTS.md`, la tarea y los extractos del spec. El ejecutor solo hace su tarea; no edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el plan maestro, y devuelve archivos tocados, pruebas corridas y pendientes.
5. **Revisión.** El coordinador revisa el resultado de cada tarea (y una revisión final de la entrega) antes de darla por buena.
6. **Cierre.** El coordinador anota en `docs/status.md`: cambios reales, pruebas **ejecutadas** (comando y resultado), qué está implementado y qué está verificado, y pendientes o desviaciones. Una pantalla de negocio no se declara verificada sin revisarla en móvil y escritorio.

Reglas que conviene tener presentes:

- Una migración por tarea; no se editan las ya aplicadas.
- Todo cambio de código parte de una tarea del plan. No se empieza una entrega si su predecesora no está integrada.
- Los commits se hacen solo cuando el usuario lo pide, con mensajes `feat|fix|test|chore|docs(scope): …` y sin secretos.
- No se descartan cambios pendientes ni trabajo a medias de otra sesión.

Dónde mirar al empezar una sesión: [`AGENTS.md`](../../AGENTS.md#al-empezar-una-sesión), `docs/status.md` y `docs/agent/compilacion.md`, y contrastarlo con `bash scripts/agent/contexto.sh`.

## Verificar un cambio

Los comandos están en [«Comandos de verificación» de `AGENTS.md`](../../AGENTS.md#comandos-de-verificación). Terminar una tarea de código significa: la prueba del riesgo presente, en rojo antes y en verde después; más `typecheck`, `lint` y `build` cuando aplique; más el registro de cierre. No hay meta de cobertura.

Dónde va cada prueba:

- `tests/unit` (`pnpm test`): reglas puras, sin base de datos (dinero, tiempo, saldo, asientos, permisos).
- `tests/db` (`pnpm test:db`): casos de uso y restricciones contra PostgreSQL real; incluye carreras entre conexiones con las ayudas de `tests/helpers`.
- `tests/e2e` (`pnpm test:e2e`): recorridos completos en el navegador con Playwright. Compila antes de cada corrida; con `E2E_REUSE_BUILD=1` reutiliza el `.next` que ya existe (solo si no cambió el código desde ese build).

La documentación tiene su propia verificación: `node scripts/docs/check.mjs` revisa enlaces, cabeceras de estado, secciones del catálogo, identificadores y secretos.

## Documentar una entrega

Cada entrega actualiza la documentación de las áreas que toca (etiquetas de estado, catálogo de funciones, manual, QA, técnica, producto y glosario) y corre el verificador antes de cerrar. La lista de verificación completa se instalará en el [playbook](../agent/playbook.md) al cierre de la entrega de documentación, en la sección «Documentar una entrega»; hasta entonces se describe en el [spec de la documentación §8](../superpowers/specs/2026-10-21-documentacion-design.md#8-mantenimiento).

Para esta carpeta, cambia lo que cambie el código: módulos y casos de uso en [módulos](modulos.md), tablas en [datos](datos.md), colas y comandos en [trabajos](trabajos.md), variables, scripts o la imagen en [operación](operacion.md), y el lenguaje visual en [interfaz](interfaz.md) ([identidad](visual-identity.md), [patrones](ui-patterns.md), [pantallas](screen-guidelines.md)).

## Convenciones al escribir código

- **Server Action**: lee los campos del formulario, llama a `requireCtx()` y delega en un caso de uso o en el servicio de un módulo; devuelve un `Result`. Ver [arquitectura](arquitectura.md).
- **Casos de uso**: autorizan, abren la transacción con `withTx`, bloquean el evento, aplican idempotencia y auditan en la misma transacción. Las llamadas externas van fuera de la transacción.
- **Módulos**: cada tabla tiene un solo escritor (su `service.ts`) y los servicios no se importan entre módulos; lo que cruza módulos va en `src/usecases`.
- **Dinero y tiempo**: solo con `src/lib/money.ts` y `src/lib/time.ts`.
- **Interfaz**: textos en español, tokens semánticos de color (sin colores de marca fijos en los componentes), destinos táctiles de 44 px o más y etiquetas además de color. Identidad, patrones y decisiones por pantalla: [interfaz](interfaz.md). Una prueba (`tests/unit/no-brand-hex.test.ts`) vigila los colores.
- **Next.js**: esta versión tiene cambios incompatibles con lo habitual. Antes de tocar rutas, caché o `proxy.ts`, lee la guía correspondiente en `node_modules/next/dist/docs/` ([AGENTS.md](../../AGENTS.md#this-is-not-the-nextjs-you-know)).
