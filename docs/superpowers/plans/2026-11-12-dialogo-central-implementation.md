# Diálogo central para avisos y confirmaciones — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [x]`). Lee primero `AGENTS.md`, `docs/status.md` y `docs/tecnica/ui-patterns.md`.

**Goal:** que todo aviso de «hecho» y toda pregunta «¿seguro?» salgan en un mismo contenedor flotante, centrado sobre la pantalla y con el fondo atenuado, en lugar de pintarse dentro del formulario y obligar a deslizar. El **aviso** se desvanece solo; la **confirmación** se queda hasta que la persona responde.

**Por qué (hallazgos del usuario, 2026-11-12):**

- Al archivar un salón, el botón «Archivar» se cambia en su sitio por el panel «¿Archivar X?»; al quitar una línea de precio, el botón «Quitar» se cambia por «¿Quitar esta línea?». El panel crece donde estaba el botón, empuja el contenido y, en una hoja larga, queda fuera de la vista.
- El aviso «Guardado como borrador» se pierde: es una pastilla `bg-card` con un anillo al 10 %, del mismo color que las tarjetas y las hojas.
- Un recorrido del código encontró siete confirmaciones con el mismo patrón (tabla de la Task 2).

**Architecture:**

- **`FloatingDialog`** (`src/components/ui/floating-dialog.tsx`): la carcasa común. Centrada (`fixed inset-0`, `place-items-center`), con el fondo atenuado con `bg-foreground/…`, panel con `border border-border-control bg-card shadow-lg` y por encima de las hojas (`z-[60]`; `Sheet` usa `z-40` y `z-50`). Solo tokens (D-25).
- **Modo aviso** (`NoticeView`): sustituye a `ToastView`. Dura `TOAST_MS` (4 s) en total; los últimos `TOAST_FADE_MS` son el desvanecido. Sin botones, `role="status"`, no bloquea (`pointer-events-none`) y su fondo es más tenue que el de la confirmación. Con «reducir movimiento» desaparece sin animación.
- **Modo confirmación** (`ConfirmDialog`): sobre `AlertDialog` de `@base-ui/react` (1.9, ya instalado). Modal, `role="alertdialog"`, foco inicial en el botón de cancelar, Esc y toque en el fondo cancelan. Mientras envía no se puede cerrar; si el servidor responde con error, el diálogo sigue abierto y lo muestra dentro.
- **Sin cambios de API para quien ya avisa:** `useToast()` y `withToast()` conservan su firma (unos 25 sitios).
- **Solo interfaz:** no cambia ninguna acción de servidor, regla de negocio, esquema ni migración.

**Tech Stack:** React 19 / Next 16 (ver la nota de `AGENTS.md`: lee la guía de `node_modules/next/dist/docs/` antes de tocar componentes cliente), `@base-ui/react` 1.9, Tailwind con tokens de `src/app/globals.css`, Vitest (`unit`, entorno `node`: componentes con `renderToStaticMarkup`) y Playwright para la interacción.

**Spec:**

- `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §7: «Reglas transversales» (confirmación con resumen en acciones irreversibles; foco, teclado y etiquetas accesibles; táctil ≥ 44 px; etiquetas textuales además de color; nunca éxito antes de confirmar; colores solo vía tokens) y §7.1 (D-25, DoD de pantalla: revisión renderizada en móvil y escritorio).
- Requisito: R-16 (sistema visual centralizado). Criterios: CA-25 (sin hex de marca en componentes) y la DoD de §7.1.
- **El spec no cambia:** el patrón queda documentado en `docs/tecnica/ui-patterns.md`. Si el usuario quiere fijarlo como decisión (D-32), el coordinador lo agrega con su aprobación.
- Versión: PARCHE (sin migración ni paso manual) → **1.1.1**, salvo que salga junto con funciones nuevas.

## Global Constraints

- **Rama** desde `docs/plan-dialogo-central` (el plan viaja en el mismo PR que la implementación, el #50):

  ```bash
  git fetch origin && git worktree add .worktrees/dialogo -b claude/dialogo-central origin/docs/plan-dialogo-central
  ```

- **Solo** `src/components/`, `src/app/globals.css`, los siete archivos de la Task 2, `tests/` y los documentos de la Task 4. No se tocan acciones de servidor, `prisma/`, `src/modules/`, `src/usecases/` ni `scripts/`.
- **Tokens, no hex** (CA-25): `bg-foreground/…`, `border-border-control`, `bg-card`, `text-foreground`. Verifica con `grep -rn "#[0-9A-Fa-f]\{6\}" src/components/ui/floating-dialog.tsx src/components/toast.tsx` (sin resultados).
- **Se conservan** los roles y los nombres que ya usan las pruebas y el manual: `role="status"` en el aviso; `role="alertdialog"` en la confirmación; los botones «Sí, archivar», «No, conservar», «Sí, quitar», «Sí, quitar bloqueo», «Sí, marcar realizada», «Sí, no asistió», «Sí, cancelar la cita». `PanelEscape` (`src/components/calendar/panel-escape.tsx`) deja que Esc cierre el panel del día salvo que haya un `[role="alertdialog"]`; ese contrato debe seguir.
- **Accesibilidad:** foco atrapado dentro de la confirmación y devuelto al botón de origen al cerrar; botones ≥ 44 px; texto del diálogo con `[overflow-wrap:anywhere]` (nombres largos); el aviso se anuncia otra vez aunque repita el texto (cambia de `key`).
- **Movimiento:** usa `@keyframes` en `globals.css` junto a `motion-fade-in` y `motion-fade-out`; el bloque `prefers-reduced-motion` ya existente lo apaga.
- **Componentes dentro de una `Sheet`:** `ArchiveVenueButton`, `access-form` y `catalog-forms` viven en hojas. Cerrar la confirmación no cierra la hoja; Esc cierra solo lo de arriba.
- **Commits** `feat(ui): …` / `test(ui): …` / `docs(ui): …` al final de cada tarea. Sin push ni PR salvo que el usuario lo pida.
- **Puerta antes de cerrar:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` y `pnpm docs:check`.

## Mapa de archivos

| Archivo | Cambio |
|---|---|
| `src/components/ui/floating-dialog.tsx` (nuevo) | `FloatingDialog` (carcasa), `NoticeView` y `ConfirmDialog` |
| `src/components/toast.tsx` | El controlador agrega la fase de desvanecido (`leaving`); `ToastView` pasa a pintar `NoticeView`. `useToast`, `withToast` y `TOAST_MS` no cambian |
| `src/app/globals.css` | Keyframes del aviso y de la confirmación |
| `src/app/(app)/(v0)/configuracion/salones/archive-venue-button.tsx` | Usa `ConfirmDialog` |
| `src/app/(app)/clientes/archive-customer-button.tsx` | Usa `ConfirmDialog` |
| `src/app/(app)/(v0)/configuracion/catalogo/catalog-forms.tsx` | Archivar paquete o servicio con `ConfirmDialog` |
| `src/app/(app)/(v0)/configuracion/equipo/access-form.tsx` | Archivar usuario con `ConfirmDialog` |
| `src/app/(app)/eventos/[id]/event-price-tab.tsx` | Quitar línea con `ConfirmDialog` |
| `src/app/(app)/calendario/remove-block-button.tsx` | Quitar bloqueo con `ConfirmDialog` |
| `src/app/(app)/citas/[id]/appointment-actions.tsx` | Cancelar cita (con «Motivo») y cerrar cita (realizada / no asistió) con `ConfirmDialog` |
| `tests/unit/toast.test.ts`, `tests/unit/floating-dialog.test.ts` (nuevo) | Controlador con desvanecido y marcado estático de los dos modos |
| `tests/e2e/dialogo-central.spec.ts` (nuevo); `tests/e2e/v5.5-front.spec.ts`, `tests/e2e/quick-capture.spec.ts`, `tests/e2e/v5-citas.spec.ts` | Interacción y ajustes de las pruebas existentes |
| `docs/tecnica/ui-patterns.md`, `docs/funciones/*`, `docs/manual/*`, `docs/qa/*`, `docs/glosario.md`, `CHANGELOG.md`, `docs/status.md` | Task 4 |

## Task 1 — Contenedor común y modo aviso

**Cumple:** R-16; D-25 (contraste y tokens); arregla el hallazgo «Guardado como borrador se pierde».

**Files:** `src/components/ui/floating-dialog.tsx` (nuevo), `src/components/toast.tsx`, `src/app/globals.css`, `tests/unit/toast.test.ts`, `tests/unit/floating-dialog.test.ts` (nuevo).

- [x] **Step 1: Prueba que falla (controlador).** En `tests/unit/toast.test.ts`, agrega: el aviso pasa a `leaving: true` en `TOAST_MS - TOAST_FADE_MS`, sigue en pantalla hasta `TOAST_MS` y desaparece justo en `TOAST_MS`; un aviso nuevo antes de terminar reinicia las dos fases; `dispose` limpia los dos temporizadores. Los casos existentes («lo quita a los 4 segundos», «el siguiente sustituye al anterior») siguen verdes sin cambios.
- [x] **Step 2:** Implementa en `toast.tsx`: `export const TOAST_FADE_MS = 700`; `type Toast = { id; message; leaving: boolean }`; el controlador programa dos temporizadores (inicio del desvanecido y retirada).
- [x] **Step 3: Prueba que falla (marcado).** En `tests/unit/floating-dialog.test.ts`, con `renderToStaticMarkup`: el aviso lleva `role="status"`, `aria-live="polite"`, `pointer-events-none`, `border-border-control` y no contiene ningún hex; con `leaving` lleva la clase de salida; sin aviso no pinta panel.
- [x] **Step 4:** Crea `FloatingDialog` (carcasa: fondo, centrado, panel, `z-[60]`) y `NoticeView`. `ToastView` delega en `NoticeView` (misma región viva fija, para que el lector de pantalla no pierda el anuncio). Fondo del aviso: `bg-foreground/15`, sin bloquear clics.
- [x] **Step 5:** `globals.css`: keyframes de entrada y de desvanecido del aviso; reutiliza `--motion-ease`. Verifica que `prefers-reduced-motion` los apaga.
- [x] **Step 6:** `pnpm typecheck && pnpm lint && pnpm exec vitest --project unit tests/unit/toast.test.ts tests/unit/floating-dialog.test.ts` en verde. `tests/e2e/quick-capture.spec.ts` y `v5-citas.spec.ts` siguen viendo `getByRole('status')` mientras el aviso está en pantalla.
- [x] **Step 7:** Commit `feat(ui): aviso centrado con borde y desvanecido`.

## Task 2 — Confirmación común y los siete sitios

**Cumple:** R-16; §7 «confirmación con resumen en acciones irreversibles», foco y teclado; arregla los hallazgos de «Archivar salón» y «Quitar línea de precio».

**Files:** `src/components/ui/floating-dialog.tsx`, los siete archivos de la tabla, `src/app/globals.css`.

**API (contrato):**

```tsx
<ConfirmDialog
  open={open}
  onOpenChange={setOpen}
  title="¿Archivar Salón Hoja?"      // [overflow-wrap:anywhere]
  description="…"                     // opcional: el resumen que ya existe en cada sitio
  confirmLabel="Sí, archivar"
  pendingLabel="Archivando…"
  cancelLabel="No, conservar"
  destructive                         // botón rojo; foco inicial siempre en «cancelar»
  pending={pending}                   // bloquea cerrar y muestra el estado del botón
  error={error}                       // FormError dentro del diálogo; no se cierra
  onConfirm={archive}                 // o `onSubmit` si lleva campos (children)
>
  {children /* p. ej. el campo «Motivo» de cancelar cita */}
</ConfirmDialog>
```

- **Sin `children`:** `onConfirm` se llama al pulsar el botón. **Con `children` y `onSubmit`:** el contenido se envuelve en un `<form>` y el botón es `type="submit"` (así `useSubmit`, con `onSubmit` y `error`, sirve tal cual).
- **Cierre:** el que llama pone `open=false` al tener éxito. Si el elemento desaparece de la lista (archivar), se cierra antes de desmontarse.
- **Disparador:** el botón original ya **no** se reemplaza; se queda donde estaba y solo abre el diálogo.

| Sitio | Archivo | Detalle |
|---|---|---|
| Archivar salón | `configuracion/salones/archive-venue-button.tsx` | Dentro de la hoja de edición |
| Archivar cliente | `clientes/archive-customer-button.tsx` | |
| Archivar paquete o servicio | `configuracion/catalogo/catalog-forms.tsx` | `confirmingArchive`, `updateState` y `archiveState` |
| Archivar usuario | `configuracion/equipo/access-form.tsx` | `confirmingArchive`; usa `useActionState` y `withToast` |
| Quitar línea de precio | `eventos/[id]/event-price-tab.tsx` | `confirmId` y `removingId` por línea; el Motivo (`reasonRequired`) se sigue pidiendo donde hoy se pide |
| Quitar bloqueo | `calendario/remove-block-button.tsx` | Conserva el resumen («¿Quitar este bloqueo?», salón, fecha y «La fecha queda libre para apartar.») |
| Cancelar cita / cerrar cita | `citas/[id]/appointment-actions.tsx` | Cancelar lleva «Motivo de la cancelación» (obligatorio, 3–500) como `children`; cerrar como realizada o no asistió pide «No se puede deshacer.» |

- [x] **Step 1: Prueba que falla (marcado estático).** `ConfirmDialog` cerrado no pinta nada; abierto lleva `role="alertdialog"`, el título, los dos botones con los nombres exactos y, con `error`, un `role="alert"`; con `destructive` el botón de confirmar usa el estilo destructivo; el botón de cancelar es el primero en el orden de foco inicial (`data-autofocus` o `initialFocus`, según la API de `@base-ui` 1.9; confírmalo en `node_modules/@base-ui/react/alert-dialog`).
- [x] **Step 2:** Implementa `ConfirmDialog` sobre `AlertDialog` de `@base-ui/react`: `Backdrop` (`bg-foreground/30`, igual que `Sheet`), `Popup` centrado con la carcasa, `Title`, `Description`, botones ≥ 44 px. `pending` desactiva Esc, el fondo y «cancelar».
- [x] **Step 3:** Migra los siete sitios, uno por commit pequeño si ayuda. Mantén los textos y los nombres de botones. Quita los `useState` de «confirmando» que ya no hacen falta, pero no los de `pending`/`error` que usan las acciones.
- [x] **Step 4:** Revisa dentro de una `Sheet` (salón, usuario, paquete): abrir y cerrar la confirmación deja la hoja abierta y sin perder lo escrito; Esc cierra la confirmación primero.
- [x] **Step 5:** Revisa `PanelEscape` en el calendario con «Quitar bloqueo»: con la confirmación abierta, Esc no cierra el panel del día.
- [x] **Step 6:** `pnpm typecheck && pnpm lint && pnpm test` y los e2e afectados (`v5.5-front`, `quick-capture`, `v5-citas`) en verde; si algún selector buscaba el panel «en línea», ajústalo a `getByRole('alertdialog')` (ya es ese rol).
- [x] **Step 7:** Commit `feat(ui): confirmaciones en un diálogo central`.

## Task 3 — Pruebas de interacción y revisión renderizada

**Cumple:** DoD de §7.1 (revisión renderizada en móvil y escritorio); CA-25 (sin hex).

**Files:** `tests/e2e/dialogo-central.spec.ts` (nuevo) y los e2e que ya tocan avisos.

- [x] **Step 1:** Escribe `tests/e2e/dialogo-central.spec.ts` (móvil y escritorio): (a) la confirmación de «Archivar salón» queda centrada en la ventana (la caja del `alertdialog` contiene el centro del viewport) y el botón «Archivar» sigue en su lugar; (b) Esc y el toque en el fondo cancelan y el salón sigue en la lista; (c) «Sí, archivar» archiva y aparece el aviso; (d) sin red, «Sí, archivar» deja el diálogo abierto con el error dentro y sin perder el estado; (e) el foco inicial está en «No, conservar» y, al cerrar, vuelve al botón «Archivar»; (f) un aviso («Guardado como borrador») está visible, se atenúa y desaparece antes de 5 s; (g) con una hoja abierta, el diálogo queda por encima de ella.
- [x] **Step 2:** Repite (a)–(c) para «Quitar línea de precio», «Quitar bloqueo» y «Cancelar cita» (este último con el campo «Motivo»: sin motivo no envía).
- [x] **Step 3: Revisión renderizada** a 390×844 y 1280×800, esquema claro y esquema oscuro (D-25): aviso y confirmación con capturas; contraste del borde y del texto contra el fondo atenuado; nombre de salón muy largo en el título; teclado abierto en «Motivo» (390): el diálogo no queda tapado; sin desborde horizontal. Anota el resultado en el registro de cierre.
- [x] **Step 4:** `pnpm test:e2e` completo en verde. Commit `test(ui): diálogo central`.

## Task 4 — Documentar lo que se hizo

**Cumple:** `docs/agent/playbook.md` → «Documentar una entrega» (puntos 1–8) y la regla de `AGENTS.md`: documentación del área actualizada y `pnpm docs:check` en verde. El ejecutor de la entrega edita su área; el coordinador revisa y es el único que toca `docs/status.md` y el spec.

**Files:** los de la tabla siguiente.

| Punto del playbook | Qué se hace |
|---|---|
| 2. Catálogo | En `docs/funciones/` ajusta las reglas que hoy describen la confirmación en el sitio del botón: `configuracion.md` (**CFG-RN-08** archivar salón; paquetes y servicios), `calendario-y-disponibilidad.md` (**CAL-RN-21** quitar bloqueo), `clientes.md` (archivar cliente), `eventos-y-cotizaciones.md` (quitar línea de precio), `citas.md` (cancelar y cerrar cita) y `acceso-y-equipo.md` (archivar usuario). Texto nuevo: «pide confirmación en una ventana al centro, con el fondo atenuado». No cambian los IDs ni la regla de negocio; es la misma regla con otra presentación. Fuente de reglas = el catálogo; no copies fórmulas |
| 3. Manual | `docs/manual/administrador.md` (§ quitar bloqueo, línea ~407), `propietario.md` (archivar salón, paquete, usuario; el aviso «al centro» que se va solo ya está descrito: añade que ahora se desvanece), `vendedor.md` si cancela o cierra citas. Describe lo que ve la persona: una ventana al centro y «No, conservar» o «Esc» para volver |
| 4. QA | `docs/qa/casos/configuracion.md` (casos de archivar salón, líneas ~167–188) y `calendario-y-disponibilidad.md` (quitar bloqueo, ~446–459): actualiza pasos y «Resultado esperado» («aparece una ventana al centro»). Caso nuevo **QA-INT-01 «Avisos y confirmaciones»**: matriz de los siete sitios + aviso (qué se ve, Esc, fondo, error sin red, hoja debajo), columna «Automatizado» con `tests/e2e/dialogo-central.spec.ts`. Anota la ejecución en `docs/qa/ejecuciones.md` |
| 5. Técnica | `docs/tecnica/ui-patterns.md`: sección nueva **«Aviso y confirmación»** (`FloatingDialog`, `NoticeView`, `ConfirmDialog`, la API de la Task 2, cuándo usar cada modo, que `useToast`/`withToast` no cambiaron, z-index respecto de `Sheet`, y la regla: **no** se pintan confirmaciones «¿seguro?» en línea reemplazando el botón). Ajusta la línea de `FormAlert` si sigue citando el éxito en texto. Si `docs/tecnica/interfaz.md` lista componentes, agrega los tres |
| 6. Producto | Sin cambio: no cambia lo que el producto hace para el cliente. Si el usuario quiere mencionarlo, necesita su aprobación |
| 7. Glosario | `docs/glosario.md`: **Aviso** (mensaje que se va solo) y **Diálogo de confirmación** (ventana que pide un «sí» o un «no») |
| 1. Etiquetas | Sin cambio de estado de módulos |
| Versión | `CHANGELOG.md`: sección `## Sin publicar` con `### Para el cliente`: «Los avisos y las preguntas de confirmación («¿Archivar…?», «¿Quitar…?») ahora salen en una ventana al centro de la pantalla, con el fondo atenuado; el aviso se desvanece solo y la pregunta espera tu respuesta.» Sin `### Migraciones` ni paso manual → PARCHE |

- [x] **Step 1:** Aplica la tabla anterior. Cada texto nuevo, en lenguaje llano; sin `src/`, rutas ni jerga en `docs/manual/` ni `docs/funciones/` (lo comprueba `docs:check`).
- [x] **Step 2:** `pnpm docs:check` y `node_modules/.bin/prettier --check` sobre los `.md` tocados, en verde.
- [x] **Step 3: Devuelve al coordinador** (el ejecutor no toca `status.md`): archivos tocados, pruebas ejecutadas con su salida, capturas de la Task 3, fallos y pendientes. El coordinador anota la fila de cierre en `docs/status.md` («implementado» ≠ «verificado») y marca las casillas del plan.
- [x] **Step 4:** Commit `docs(ui): avisos y confirmaciones en un diálogo central`.

## Fuera de alcance (decisión pendiente del usuario)

- **Mensajes** (reintentar, marcar enviado, reenviar): piden una nota escrita y se quedan en línea; sus avisos («Reintento programado…») siguen en la región de arriba de la lista.
- **Éxitos sin aviso** (agregar línea de precio, apartar, extender, cancelar evento, ajustar comisión, emitir contrato, reversar, reembolsar, pagar comisión, gasto, aceptar o rechazar abono, editar o reprogramar cita…): hoy no confirman nada.
- **Resultados dentro del formulario:** estado del comprobante («Comprobante listo»), enlace de recuperación de contraseña con «Copiado», aviso de revisión en Cobros.

Cada uno es un cambio chico que usa `useToast`; se decide después de ver el resultado de este plan.
