# Planes por instalación — plan de revisión

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:verification-before-completion. Este plan lo corre el **mismo agente que ejecutó** `2026-10-28-planes-por-instalacion.md`, **después de la Task 7** y antes de declarar la entrega cerrada. No reescribe el plan original. Solo busca fugas, las corrige y las reporta.

**Goal:** Comprobar que el plan quedó completo en lo que el plan original no cubre o cubre a medias: arranque y despliegue, tope bajo concurrencia, lectores restantes de `enabledModules`, compuertas por área en todas las vías, pantallas en Starter y Plus, cambio de plan en caliente y documentación.

**Plan revisado:** `docs/superpowers/plans/2026-10-28-planes-por-instalacion.md`. **Diseño:** `docs/superpowers/specs/2026-10-28-planes-por-instalacion-design.md`.

## Reglas de la revisión

- Cada fuga se prueba primero (rojo), se corrige y se vuelve a probar (verde). Un commit por fuga: `fix(plan): …`, solo con los archivos de esa fuga. Sin mezclar cambios ajenos (Cobros, Comisiones, `scripts/dev/seed-local.ts`).
- Si una corrección exige migración, tocar el spec o cambiar el diseño, **detente y repórtalo**. No lo resuelvas aquí.
- No edites `docs/status.md`, `docs/decisions.md` ni el índice maestro: son del coordinador. Entrega el informe de la sección final.
- No despliegues a staging. Solo revisa que el despliegue **podría** funcionar (R1).
- Un paso no cuenta si no corriste el comando y leíste la salida. Pega la salida relevante en el informe.
- Gravedad: **Bloqueante** (rompe arranque, build, deploy, dinero o permisos), **Importante** (área accesible fuera del plan o dato mal contado), **Menor** (texto, doc, pulido).

---

### R0: Punto de partida

- [ ] `git status --short` y `git log --oneline -12`. Confirma que están los siete commits de las Tasks 1–7 y que no hay cambios sin commit de la entrega. Anota los ajenos sin tocarlos.
- [ ] `pnpm typecheck && pnpm lint` en verde antes de empezar. Si ya hay rojo, repórtalo como hallazgo y arréglalo antes de seguir.

---

### R1: Arranque, imagen y despliegue (Bloqueante si falla)

El plan solo editó `.env.example`, CI, Playwright y `install.sh`. `config.ts` evalúa `parseEnv(process.env)` al importarse.

- [ ] **Dockerfile.** Lee la etapa `build`. Debe definir `PLAN`, `MAX_VENUES` y `MAX_USERS` (Max 5/20) junto a `APP_MODE`, o `next build` no importa `config.ts` con éxito.
  Comprueba con: `env -i PATH="$PATH" HOME="$HOME" DATABASE_URL=postgresql://b:b@localhost:5432/b APP_URL=http://localhost:3000 APP_MODE=production FILES_DIR=/tmp/f WHATSAPP_PROVIDER=fake BETTER_AUTH_SECRET=build-secret-build-secret-build-secret-1234 BETTER_AUTH_URL=http://localhost:3000 pnpm next build`
  Esperado sin las tres variables: falla con `Configuración inválida`. Con ellas: exit 0. Si el Dockerfile no las trae, agrégalas.
- [ ] **ci-smoke.** `bash -n scripts/ops/ci-smoke.sh` y revisa que ambas llamadas a `install.sh` pasen las tres variables. Si hay Docker local, `bash scripts/ops/ci-smoke.sh` → exit 0; si no, anota «no ejecutado».
- [ ] **Staging.** `grep -n "PLAN\|MAX_VENUES\|MAX_USERS" scripts/ops/deploy-staging.sh`. El `.env` de `/docker/staging-citaagil` no las tiene; con el código nuevo la web no arranca y el script hace rollback. El script debe **detenerse antes de construir** si el `.env` remoto no trae las tres líneas, y decir cuáles faltan. Si no lo hace, agrégalo y prueba con `--dry-run`.
- [ ] **Validación en `rehearsal`.** `parseEnv` retorna antes para `APP_MODE=rehearsal`. Debe validar la tabla de topes antes de ese retorno. Prueba en `tests/unit/config.test.ts`: `{ ...base, APP_MODE: 'rehearsal', PLAN: 'plus', MAX_VENUES: '3', MAX_USERS: '10' }` lanza `/no cuadra/`, y `{ ...base, APP_MODE: 'rehearsal', PLAN: undefined }` lanza `/PLAN/`.
- [ ] **Otros procesos que cargan config.** `pnpm cli --help` y `pnpm worker` (cortar a los 5 s) arrancan con el `.env` actual. `grep -rn "PLAN" README.md docs/tecnica/operacion.md`: la instalación documenta las tres variables y qué pasa sin ellas.

---

### R2: Ningún lector de `enabledModules` autoriza

- [ ] Corre y pega la salida:

```bash
grep -rnE "enabledModules|parseEnabledModules|assertModule|getModules|setModules|setModulesAction|MODULE_DISABLED|Módulo apagado" src scripts \
  --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.sh' | grep -v '^src/generated/'
```

- [ ] Esperado: solo (a) el esquema/parseo en `src/modules/appearance/schemas.ts` si quedó exportado sin uso de pantalla, y (b) la etiqueta `MODULE_DISABLED` en `templates.ts`. **Todo lo demás es fuga.** El plan original no listaba estos, y deben estar resueltos:
  - `src/app/(app)/(v0)/configuracion/layout.tsx`
  - `src/app/(app)/(v0)/configuracion/page.tsx`
  - `src/app/(app)/(v0)/configuracion/apariencia/page.tsx` y `actions.ts` (`setModulesAction`)
  - `src/app/(app)/citas/[id]/page.tsx`
  - `src/app/(app)/comisiones/page.tsx`
  - `src/app/(app)/eventos/[id]/page.tsx`
  - `src/app/(app)/(prototipo)/prototipo/despues/page.tsx`
  - `src/modules/appearance/queries.ts` (`getModules`)
- [ ] Mismo grep sobre `tests/`: los únicos usos permitidos son helpers que escriben el JSON sin que autorice. Revisa en particular `tests/db/appearance-schema.test.ts`, `tests/db/appointments-queries.test.ts` (`setNotifications(false)`) y `tests/helpers/appointments-seed.ts`. Un test que apaga un módulo y espera un efecto es un test muerto: reescríbelo contra el plan o bórralo.
- [ ] `grep -rn "Módulos" "src/app/(app)/(v0)/configuracion/apariencia"`: no queda la sección ni el `fieldset`.

---

### R3: Topes de salones y usuarios

- [ ] **Usuarios: orden.** `authAccess.createUser` debe rechazar por tope **antes** de `auth.api.signUpEmail` (conteo rápido) y volver a comprobar dentro de la transacción. Si falla dentro de la transacción, la fila de Better Auth recién creada se borra. Comprueba que existe ese `try/catch` alrededor de `withTx` (el plan lo daba por hecho y el código original no lo tiene).
- [ ] **Concurrencia.** Con `READ COMMITTED` un conteo sin candado deja pasar dos altas a la vez. Debe haber un candado de la transacción (`pg_advisory_xact_lock` con una clave fija por recurso) antes de contar, para salones y para usuarios. Prueba en `tests/db/plan-caps.test.ts`:
  - llena hasta `tope − 1` vigentes;
  - `Promise.allSettled([create(a), create(b)])` en paralelo;
  - esperado: **exactamente un** `fulfilled` y un rechazo con el texto del tope; `count` final igual al tope. Repite 5 veces para ver estabilidad.
- [ ] **Vías alternas.** `grep -rn "venue.create(\|user.create(\|signUpEmail" src scripts --include='*.ts' | grep -v generated`. Hoy: `venuesService.create`, `authAccess.createUser` y `src/cli/commands/create-owner.ts`. El CLI no necesita tope (primer propietario) pero debe seguir funcionando con `PLAN=starter`: pruébalo.
- [ ] **No hay desarchivar.** `grep -rn "archivedAt: null" src/modules/venues/service.ts src/modules/auth-access/service.ts`: ninguna función pone `archivedAt` en `null` en un registro archivado. Si existe una (o aparece una nueva), debe respetar el tope.
- [ ] **Texto.** Los dos mensajes salen idénticos al diseño con el número del archivo, y la pantalla de Salones y Equipo los muestra como error de formulario (no 500). Pruébalo a mano en Starter (R5).

---

### R4: Compuerta por área en cada vía

Para cada fila, el área debe estar cerrada en **la acción, la consulta y la ruta**. Primero detecta huecos con esto (cada línea que imprime es un hueco a investigar):

```bash
chk() { area="$1"; shift; for f in "$@"; do
  [ -e "$f" ] || { echo "NO EXISTE: $f"; continue; }
  grep -qE "assertArea|areaOn|notificationsOn|assertDocumentsOn" "$f" || echo "[$area] SIN COMPUERTA: $f"
done; }
chk documents src/usecases/document-access.ts src/usecases/issue-document.ts src/usecases/issue-contract.ts src/usecases/issue-statement.ts "src/app/api/documents/[id]/route.ts"
chk appointments src/usecases/schedule-appointment.ts src/usecases/reschedule-appointment.ts src/usecases/cancel-appointment.ts src/usecases/update-appointment.ts src/usecases/close-appointment.ts src/usecases/change-appointment-seller.ts "src/app/(app)/citas/page.tsx" "src/app/(app)/citas/nueva/page.tsx" "src/app/(app)/citas/[id]/page.tsx"
chk cobros src/usecases/register-refund.ts src/usecases/void-refund.ts src/usecases/accept-payment.ts src/usecases/reject-payment.ts src/usecases/stage-payment-proof.ts src/usecases/open-payment-proof.ts src/app/api/payment-proofs/route.ts "src/app/api/payment-proofs/[paymentId]/route.ts" "src/app/(app)/cobros/page.tsx"
chk expenses src/usecases/register-expense.ts src/usecases/void-expense.ts
chk commissions src/usecases/pay-commission.ts src/usecases/void-commission-payment.ts src/usecases/adjust-commission.ts "src/app/(app)/comisiones/page.tsx"
chk reports src/modules/reports/queries.ts src/modules/reports/export.ts "src/app/api/exports/[report]/route.ts" "src/app/(app)/reportes/page.tsx"
chk whatsapp src/usecases/notifications-module.ts src/usecases/poll-reminder.ts src/usecases/send-reminder.ts src/usecases/retry-message.ts src/usecases/update-message-template.ts "src/app/(app)/mensajes/page.tsx" "src/app/(app)/(v0)/configuracion/plantillas-whatsapp/page.tsx"
chk catalog src/modules/catalog/service.ts src/usecases/quote-event-line.ts "src/app/(app)/(v0)/configuracion/catalogo/page.tsx"
```

Un archivo de la lista que no imprime nada no está probado: solo tiene la palabra. Para cada hallazgo decide si de verdad le toca el plan (p. ej. `void-refund` anula una devolución ya existente: criterio del diseño → bloquear en Starter, que no tiene devoluciones) y anótalo.

Casos que el plan original **no** cerraba y que debes confirmar uno por uno, con test en `tests/db/plan-gates.test.ts`:

- [ ] **Emisión de documentos, un solo punto.** `autoIssueContractInTx`, `issueReceiptInTx` y `reissueReceiptInTx` se llaman desde `post-payment`, `accept-payment`, `reject-payment` y `confirm-without-deposit`. En Starter, **ninguna** de esas vías crea `IssuedDocument`. La compuerta va dentro de `issue-document.ts`, no en cada llamador. Prueba: Starter + `confirmWithoutDeposit` → sin documento.
- [ ] **Cobros tras bajar de plan.** Un abono `PENDING_REVIEW` creado en Max: en Starter, `acceptPayment`, `rejectPayment` y la descarga de comprobante rechazan con `Tu plan no incluye Cobros`. Las rutas `api/payment-proofs/*` también.
- [ ] **Citas.** En Starter: `/citas`, `/citas/nueva` y `/citas/[id]` dan 404. La ficha del cliente (`src/app/(app)/clientes/[id]/page.tsx`) no muestra «Nueva cita» (hay tres enlaces) ni la lista de citas. Inicio no muestra «Agendar cita» ni próximas citas.
- [ ] **Comisión.** En Starter, un abono no crea asiento de comisión. En Plus tampoco. Prueba: contar `commission_entries` tras `registerPayment`.
- [ ] **Confirmación automática.** En Starter, un abono que cubre el anticipo **no** pasa el evento de `HOLD` a `CONFIRMED`. En Plus sí. Confirmar a mano (P/A) funciona en ambos.
- [ ] **Exportes y descargas.** `api/exports/[report]` en Plus responde con el rechazo del plan (no 500). `api/documents/[id]` en Starter, igual, y vuelve a descargar al subir a Plus.
- [ ] **Worker.** Con `PLAN=plus`: el cron `reminders.poll` no revisa nada; un `reminders.send` que despierta deja el mensaje `CANCELLED` con motivo `PLAN` y la etiqueta «Tu plan no incluye avisos de WhatsApp» en Mensajes de Max.
- [ ] **Mensaje de error.** En cada rechazo anterior el texto empieza por `Tu plan no incluye` y el error es `FORBIDDEN` (HTTP 403 en rutas), nunca `Módulo apagado` ni 500.

---

### R5: Pantallas en Starter y Plus (revisión renderizada, D-25 / CA-25)

El e2e corre en Max, así que Starter y Plus no tienen cobertura de pantalla. Levanta el servidor con el plan por variable de entorno (la del shell gana sobre el `.env`):

```bash
PLAN=starter MAX_VENUES=1 MAX_USERS=3 pnpm dev        # luego PLAN=plus MAX_VENUES=3 MAX_USERS=8
```

Usa el navegador integrado, a **390×844** y **1280×800**, con Propietario, Administrador y Vendedor. Para cada combinación confirma que la navegación no muestra el destino **y** que abrir la URL a mano da 404 o el rechazo del plan.

| Plan | Debe verse | No debe verse (ni por URL) |
|---|---|---|
| Starter | Inicio (fecha, eventos del mes, próximos eventos, apartado vencido con abono), Calendario, Clientes, evento con un precio y abonos, Configuración: Empresa, Apariencia (sin módulos), Políticas (solo horas), Salones, Equipo | Cobros, Citas, Reportes, Mensajes, Comisiones, Catálogo, Plantillas, pestaña Documentos, devolución, gasto, «Liquidar antes del…», aviso de anticipo insuficiente, «Nueva cita» en ficha |
| Plus | Lo de Starter más Citas, Cobros (sin gastos), Catálogo, anticipo/liquidación/descuento en Políticas, contrato automático en Empresa, Documentos, recibos, «Cobros del mes» y pendientes de revisión/PDF | Reportes, Mensajes, Comisiones, gastos, Plantillas de WhatsApp, «Flujo neto», «Pendiente a 30 días» |

Por cada pantalla de la tabla revisa **carga, error, vacío y contenido extenso**, sin desbordes a 390. Además:

- [ ] Starter, Vendedor: guarda «Precio del evento» (un solo renglón, sin selector de catálogo ni descuento). Cambia el importe sin abonos (reemplaza el renglón; queda uno vigente). Con un abono cobrado, el cambio pide P/A y motivo.
- [ ] Starter: abono por transferencia sin comprobante queda `POSTED`; en borrador se rechaza; P/A lo anula.
- [ ] Plus: el mismo abono pide comprobante y nace `PENDING_REVIEW`.
- [ ] Starter: crear el segundo salón y el cuarto usuario muestra el mensaje de tope sin 500, en 390.
- [ ] Apariencia: «Guardar» y «Restablecer» no tocan `enabledModules` (`select enabled_modules from settings` antes y después).
- [ ] Captura las pantallas en `.superpowers/planes/revision/` (git-ignorado) y lista cuáles viste. Lo no revisado se declara **no verificado**.

---

### R6: Cambio de plan en caliente

Con el servidor de desarrollo y la base local, en este orden (reinicia entre cada plan):

- [ ] **Max → Starter.** Crea en Max: 2 salones, 5 usuarios, un evento apartado con abono por transferencia pendiente de revisión, un abono aceptado con recibo y contrato emitidos, un gasto, una comisión pagada y una cita con avisos programados. En Starter:
  - los 2 salones y 5 usuarios siguen operando y el salón extra acepta una reserva; el alta de otro se rechaza;
  - los PDF existentes no se descargan (rechazo del plan);
  - los avisos pendientes se cancelan con `PLAN` al despertar;
  - ninguna fila se borró: `select count(*)` de `payments`, `issued_documents`, `expenses`, `commission_entries`, `appointments`, `messages` antes y después.
- [ ] **Starter → Plus → Max.** El dinero de los abonos `POSTED` de Starter aparece en el saldo, el `BASE` se conserva y, al volver a Max, reaparecen documentos, gastos, comisiones y citas anteriores.
- [ ] **Configuración inválida.** Con `PLAN=plus MAX_USERS=10` el proceso **no** arranca y el mensaje nombra la combinación. Sin las variables, igual.

---

### R7: Suite completa y barreras de la entrega

- [ ] `pnpm check:versions`, `pnpm typecheck`, `pnpm lint`.
- [ ] `pnpm test` y `pnpm test:db`. Pega los totales. Lista los archivos de prueba borrados o reescritos en la Task 4 y confirma que cada `it` borrado tiene su reemplazo en `plan-gates.test.ts` o `starter-account.test.ts`.
- [ ] `pnpm build` (con el `.env` en Max) y `pnpm test:e2e`. Si el e2e rompe por el cambio de navegación, repara la prueba, no la compuerta.
- [ ] `git diff main -- prisma package.json pnpm-lock.yaml` vacío (sin migración ni dependencias).
- [ ] `pnpm docs:check` verde.

---

### R8: Documentación y trazabilidad

Según `docs/agent/playbook.md` → «Documentar una entrega». Revisa y completa lo que falte (no inventes reglas fuera del diseño):

- [ ] `grep -rniE "módulos? habilitados?|enabledModules|apaga(r|do) (el )?módulo|interruptores? de módulo|Módulo apagado" docs README.md AGENTS.md | grep -v '^docs/superpowers/'`: sin frases viejas que digan que el Propietario enciende o apaga áreas.
- [ ] Mencionan el plan: `docs/funciones/` (configuración, pagos-y-saldo, documentos, citas, comisiones, caja-gastos-cobros, mensajes-whatsapp, panel-y-reportes), `docs/manual/` (Propietario y Vendedor: qué ve cada plan), `docs/qa/` (preparación con las tres variables y casos Starter/Plus/Max), `docs/tecnica/` (`modulos.md`, `operacion.md`, `arquitectura.md`: `src/lib/plan.ts`, variables, tabla de topes) y `docs/producto/`.
- [ ] El spec de producto: D-24 sustituido, la fila de no-objetivos ajustada, fila r9 en la historia. Además de lo que listaba la Task 7, busca y reporta (**no edites** sin aprobación) las líneas que siguen diciendo lo viejo: §2.1 (módulos habilitados), §5.1 (`enabledModules` en `Settings`), §7.2 (navegación y Configuración), §8.1.1 (`notifications` y `MODULE_DISABLED`), §10 (demo) y la tabla de decisiones.
- [ ] Trazabilidad: la entrega no cita `R-xx` ni `CA-xx`. Propón al coordinador el requisito y el criterio nuevos (planes y topes; compuerta de áreas; Starter sin comprobante) y su prueba.
- [ ] El índice maestro no lista esta entrega. Repórtalo.

---

### R9: Informe al coordinador

Entrega, sin editar `docs/status.md`, una tabla con una fila por hallazgo:

| ID | Sección | Gravedad | Qué se encontró | Prueba que lo reproduce | Commit del arreglo o «sin arreglar» y por qué |
|---|---|---|---|---|---|

Y debajo, tres listas:

1. **Corrido y verde:** comando → resultado.
2. **No corrido o no verificado:** qué y por qué (Docker, staging, un rol, un viewport, modo oscuro).
3. **Para decidir:** correcciones que piden migración, cambio de spec o de diseño.

Una entrega no se da por cerrada con hallazgos **Bloqueantes** sin arreglo.
