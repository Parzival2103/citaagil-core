# V8 Onboarding — diseño

> **For agentic workers:** diseño aprobado por el usuario en conversación el 2026-10-29. El parche del spec §7.2 se aplica con su aprobación. No incluye el «pulido móvil» de V8, que va aparte.

**Goal:** que el Propietario de una instalación nueva deje lista la empresa y haga su primera operación real sin ayuda, y cerrar CA-11.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §7.2 (onboarding), D-22, D-23, D-24 (plan por instalación), D-25, CA-11. Diseño de planes: `docs/superpowers/specs/2026-10-28-planes-por-instalacion-design.md`.

## Decisiones

1. **Mínimo obligatorio.** Empresa, Salón y Políticas son obligatorios antes de usar la app. Lo demás se hace después, en cualquier orden.
2. **Asistente a pantalla completa** en `/empezar/*`, fuera del shell: sin barra ni menú, un paso por pantalla, Atrás y Continuar fijos abajo, barra de progreso segmentada. En escritorio, la misma columna centrada.
3. **Paso corto.** Cada paso pide lo mínimo con valores de fábrica precargados; el resto queda en Configuración.
4. **Pasos por plan.** Starter: Empresa → Salón → Políticas (horas de apartado) → Listo. Plus y Max: Empresa → Salón → Políticas → Catálogo → Equipo → Listo.
5. **Paso 6 = hitos reales.** Primer cliente, aparta una fecha y registra un abono. Se marcan solos con datos reales. Sin tour y sin datos de ejemplo (D-22).
6. **Checklist en Inicio.** Una franja compacta con el avance y el siguiente pendiente. Al tocarla se despliega ahí mismo la tarjeta completa, con un botón por pendiente. Arranca plegada y desaparece cuando todo está hecho. Solo la ve el Propietario.
7. **Nada se descarta.** No hay «No lo necesito» ni «Ocultar guía». Catálogo y Equipo llevan «Hacerlo después» en el asistente y vuelven a la lista.
8. **Progreso deducido más dos marcas.** El servidor guarda cada paso al confirmarlo; si el dueño se desconecta, retoma donde iba.

## Contenido de cada paso

| Paso | Pide | Queda en Configuración | Plan |
|---|---|---|---|
| Empresa | Nombre comercial, zona horaria (sugerida `America/Tijuana`, aviso «Se fija al apartar la primera fecha»), logo opcional, color principal, claro/oscuro. Vista previa viva | Razón social, RFC, dirección, teléfono, correo | Todos |
| Salón | Nombre, capacidad, cómo se renta (si es por turnos, los turnos). Sin montaje ni limpieza en día completo (el salón nuevo queda con 0 y los minutos ya guardados se conservan); plegados solo si el salón ya existía con otro modo | Anticipo propio del salón | Todos |
| Políticas | Starter: horas de apartado. Plus y Max: además anticipo, días para liquidar y descuento máximo del vendedor. Precargadas | Contrato automático | Todos |
| Catálogo | Uno o varios renglones de nombre y precio. «Hacerlo después» | Edición y archivo | Plus, Max |
| Equipo | Nombre, correo, rol, salón y contraseña temporal. Muestra «N de MAX_USERS usuarios». «Hacerlo después» | Teléfono de aviso, comisión | Plus, Max |
| Listo | Hitos pendientes e «Ir a Inicio» | — | Todos |

## Flujo

- `(app)/layout` consulta el progreso. Si al Propietario le falta lo obligatorio, toda ruta del shell, Configuración incluida, lo manda a `/empezar`, que abre el primer obligatorio pendiente.
- Lo obligatorio cuenta como hecho para el desvío cuando están las dos marcas y existe o existió un salón, aunque esté archivado. Si archiva su único salón, la lista vuelve a pedir Salón, pero no se le fuerza al asistente.
- Cada paso tiene su URL (`/empezar/empresa`, `/salon`, `/politicas`, `/catalogo`, `/equipo`, `/listo`).
- Continuar guarda en el servidor y avanza solo cuando el servidor confirma. Si falla, el error aparece en el campo y el paso no avanza.
- Atrás vuelve a un paso hecho y deja editarlo. Un dueño que ya terminó puede abrir `/empezar/<paso>` y editar sin que se le fuerce.
- Administrador y Vendedor nunca ven `/empezar`; si entran a esa ruta, van a Inicio.
- Botones de la lista: Catálogo y Equipo abren su paso y regresan a Inicio. Primer cliente abre Clientes con el alta abierta. Aparta una fecha abre Nueva reserva. Registra un abono abre el evento apartado más reciente; sin ninguno se lee «Tras apartar» y no es un botón.

## Datos

**Migración (una).** `Company.onboardingConfirmedAt` y `Settings.policiesConfirmedAt`, `timestamptz` nulas. La misma migración llena las dos fechas donde ya existe un salón activo, para que las instalaciones en uso no caigan en el asistente.

**Cuándo un paso está hecho**

| Paso | Hecho cuando |
|---|---|
| Empresa | `Company.onboardingConfirmedAt` no es nulo |
| Salón | Hay al menos un salón activo |
| Políticas | `Settings.policiesConfirmedAt` no es nulo |
| Catálogo | Hay al menos un paquete o servicio activo |
| Equipo | Hay al menos un usuario activo que no es Propietario |
| Primer cliente | Existe al menos un cliente |
| Apartado | Existe un evento en `HOLD`, `CONFIRMED`, `COMPLETED` o `EXPIRED` |
| Abono | Existe al menos un `Payment`, en cualquier estado |

## Piezas

- `src/modules/onboarding/domain.ts`: `buildProgress(plan, facts)` puro. Devuelve los pasos del plan con su estado, el siguiente pendiente, `requiredDone` y `allDone`.
- `src/usecases/onboarding-progress.ts`: junta los conteos desde el `queries.ts` de cada módulo dueño (settings, venues, catalog, auth-access, customers, events, payments). Si falta una función de conteo, se agrega una chica.
- El servicio de `settings`: `updateCompany` y la actualización de políticas reciben una opción `confirmOnboarding` que pone la marca en la misma transacción.
- Los pasos reutilizan los servicios de Configuración: empresa, apariencia, salones, políticas, catálogo y alta de usuario. Misma validación, mismos permisos y mismos topes del plan.
- `src/app/(onboarding)/empezar/*`: layout propio y formularios cortos nuevos. Las pantallas de Configuración no se tocan.
- `OnboardingStrip` en Inicio, arriba de las cifras. Es componente de cliente: plegado y desplegado con estado local que no se guarda.
- UI: primitivas actuales, tokens semánticos, táctil ≥ 44 px y etiqueta además del color.

## Zona horaria (D-23)

El paso Empresa muestra el aviso de que la zona se fija al apartar. Si ya está fija, se ve como texto con la razón. El servidor ya rechaza el cambio con `TIMEZONE_LOCKED`.

## Pruebas

- Unitarias: tabla de casos de `buildProgress` en Starter, Plus y Max (nuevo, a medias, todo hecho, salón archivado) y el desvío por rol.
- BD: las marcas se ponen en la misma transacción que el guardado; la migración llena las marcas solo donde hay salón; Administrador y Vendedor reciben `Forbidden` al confirmar.
- E2E, CA-11 completo a 390×844: desde una instalación vacía, el asistente, luego cliente → captura → apartar → abono → confirmación automática → contrato `READY`. La franja desaparece al final y todo se puede hacer con teclado. Una variante Starter corta.
- Revisión renderizada: 390 y 1280 de cada paso y de la franja plegada y desplegada, con carga, error y nombres largos (D-25).

## Documentación

Se actualizan `docs/funciones/configuracion.md`, `docs/manual/propietario.md` (sin «Planeado»), casos `QA-ONB-*` en `docs/qa/casos/` y `docs/tecnica/screen-guidelines.md`. El parche del spec §7.2 se aplica con la aprobación del usuario: pasos según el plan, orden libre después de lo obligatorio y hitos.

## Fuera de esta entrega

Pulido móvil de V8, `cli change-timezone` (v1.1), recordatorios por correo, tours, y descartar u ocultar pendientes.
