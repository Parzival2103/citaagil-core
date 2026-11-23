# Cotización rápida en la página pública — plan de implementación

> **Para agentes ejecutores:** usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Los pasos usan casillas (`- [ ]`). Lee `AGENTS.md`, el spec y este plan antes de empezar. No reescribas este plan ni el spec del diseño: si algo no cuadra con el código, repórtalo.

**Objetivo:** que el visitante de la página pública arme en su navegador una cotización con un paquete y servicios del catálogo que el Propietario marcó como públicos, vea un subtotal estimado y abra WhatsApp con la selección ya escrita.

**Arquitectura:** dos columnas nuevas `is_public` (`Package`, `Service`; falso por omisión) que solo cambia el servicio del catálogo con `catalog.manage` y auditoría. Una lectura pública nueva junto a `landingQueries.getPublished()` entrega `{ id, nombre, precio }` de lo marcado y no archivado (solo con el área `catalog`). Un componente de cliente guarda la selección en memoria, suma en `bigint` con una función pura y arma el enlace de WhatsApp con otra. Sin ruta nueva, sin cookies, sin guardar nada.

**Tecnología:** Next.js 16 con `cacheComponents` (la página `/` ya es dinámica por `connection()`), React 19, Prisma 7.10.0 exacto, PostgreSQL, Zod, Vitest (`--project unit|db`), Playwright, Tailwind con tokens semánticos.

**Spec:** `docs/superpowers/specs/2026-11-23-cotizacion-publica-design.md` (decisiones D-1 a D-5, §4 arquitectura, §5 reglas, §6 casos límite, §7 pruebas, §8 documentación). Contrato que se edita en la Tarea 1: D-20 y D-31 de `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`.

**Requisitos y criterios:** PUB-RN-16 a PUB-RN-19 y CFG-RN-22 (ver «Numeración de reglas»); D-20, D-31, D-24 (plan por instalación), D-25 y CA-25 (revisión renderizada); I-06 intacta (lo cotizado copia el precio; esto no toca eventos).

## Preparación (una vez, antes de la Tarea 1)

El trabajo de implementación va en **una rama propia, nunca en `main`**, y sin PR hasta que el usuario lo pida.

```bash
git fetch origin
git checkout -b cursor/cotizacion-publica origin/main
# Si el spec y este plan todavía no están en main, tráelos de la rama de diseño:
git checkout docs/cotizacion-publica -- \
  docs/superpowers/specs/2026-11-23-cotizacion-publica-design.md \
  docs/superpowers/plans/2026-11-23-cotizacion-publica-implementation.md
export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"
pnpm install --frozen-lockfile        # un worktree nuevo no trae node_modules
cp ../citaagil-single/.env .env       # solo si el worktree no tiene .env (TEST_DATABASE_URL, DATABASE_URL)
pnpm db:up                            # PostgreSQL local
```

`pnpm` no está en el PATH: el `export` de arriba es obligatorio en cada terminal. La rama debe empezar por `cursor/` (lo exige `scripts/ops/publicar.sh`).

## Restricciones globales (valen para todas las tareas)

- **Una instalación = una empresa.** Sin `tenant_id`, sin feature flags, sin permisos nuevos (se reutiliza `catalog.manage`, solo Propietario) y sin CA nuevo (spec §8).
- **Nada es público por omisión.** `isPublic Boolean @default(false) @map("is_public")`; una migración **aditiva**, sin recalcular nada (spec §4.1). Una migración por tarea; no se edita una migración aplicada.
- **Dinero:** `bigint` en centavos; viaja al navegador **como cadena**; formato con `formatMoney` / `<Amount>`. Prohibido `number` para importes.
- **Lectura pública:** sin `ctx`, solo `{ id, nombre, precio }` de lo marcado y **no archivado**, en orden de nombre; nada más del catálogo sale (ni fechas, ni conteos, ni la marca misma) (spec §4.3). Sin el área `catalog` (`areaOn(plan, 'catalog')`, Starter) o sin ningún paquete público, el bloque no se pinta y no hay mensaje vacío.
- **Sin rastro (PUB-RN-10, PUB-RN-18):** el bloque guarda la selección solo en memoria de React: sin `localStorage`, sin cookies, sin `fetch`, sin analítica.
- **Cantidad de servicios:** de 0 a 99; 0 equivale a no elegirlo. Un solo paquete a la vez. Sin paquete elegido no hay subtotal, ni servicios ofrecidos, ni botón de WhatsApp.
- **Leyenda exacta junto al subtotal:** «Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.»
- **Mensaje de WhatsApp** (función pura nueva, sin la plantilla del operador), una línea por renglón:
  - `Hola, quiero cotizar con <Empresa>:`
  - `• <Paquete> — $X`
  - `• 2 × <Servicio> — $Y` (una por servicio con cantidad mayor que 0)
  - `Subtotal estimado: $Z`
  - `¿Me confirman disponibilidad y el precio final?`
  - El enlace se arma con `enlaceWhatsapp` (`src/modules/landing/domain/whatsapp.ts`).
- **Capas:** Server Action → `requireCtx()` → servicio del módulo → `Result<T>`. `src/modules/<m>` no importa el `service.ts` de otro módulo. La lectura pública vive en `landingQueries`, que ya lee `venue` y `company` por la misma razón (D-31).
- **Interfaz (D-25):** español; táctil ≥ 44 px; etiqueta además del color; tokens semánticos, sin hex; `overflow-wrap` en nombres; nunca éxito antes de que el servidor confirme. La página pública usa los colores del salón.
- **Prettier:** correr `prettier --write` sobre lo tocado antes del cierre (la CI falla por formato).
- **Prohibido:** tocar `../crmsalones` y `../villanovenasur`; instalar dependencias; editar `AGENTS.md`, `docs/status.md` ni `docs/agent/*` (el coordinador anota el cierre en `docs/status.md`).
- **`commit_auditoria` no aplica** a este trabajo.
- **Un solo commit**, al final de la implementación (Tarea 8). Las tareas 1 a 7 dejan los cambios sin confirmar en el árbol de la rama. Mensaje: `feat(publica): cotización rápida en la página pública`, con la línea `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Numeración de reglas (verificada contra `main` en `dbb35c2`)

`docs/funciones/pagina-publica.md` llega hasta **PUB-RN-15**, así que los números provisionales del spec quedan como definitivos: **PUB-RN-16, 17, 18 y 19** son libres (`grep -rn "PUB-RN-1[6-9]" docs` solo los encuentra en el spec del diseño). **CFG-RN-22** ya existe y se amplía. El primer caso de QA libre de página pública es **QA-PUB-02** y el de configuración es **QA-CFG-21**. Si al ejecutar otra rama ya tomó alguno, usa el siguiente libre y corrige el diseño de ser necesario (anótalo en el cierre).

## Mapa de archivos

**Crear**

- `prisma/migrations/20261123120000_catalogo_publico/migration.sql` — dos `ALTER TABLE … ADD COLUMN` aditivos (T2). Si en `main` ya hay una migración con marca de tiempo mayor, usa un valor mayor.
- `src/modules/landing/domain/cotizacion.ts` — tipos, `acotarCantidad`, `cotizar`, `mensajeCotizacion`, `enlaceCotizacion` (puro, T4).
- `src/components/landing/cotizador.tsx` — el bloque «Arma tu cotización» (T7).
- `src/app/(app)/(v0)/configuracion/catalogo/public-toggle.tsx` — interruptor accesible «Mostrar en la página pública» (T6).
- `docs/versiones/1.3.0.md` — notas de la versión (T1).
- Pruebas:
  - `tests/db/catalog-public-column.test.ts` (T2)
  - `tests/db/catalog-public.test.ts` (T3)
  - `tests/unit/landing-cotizacion.test.ts` (T4)
  - `tests/db/landing-catalogo-publico.test.ts` (T5)
  - `tests/db/catalog-public-action.test.ts` (T6)
  - `tests/unit/landing-cotizador.test.ts` (T7)
  - `tests/e2e/cotizacion-publica.spec.ts` (T8)

**Modificar**

- `prisma/schema.prisma` — `Package` (líneas 247-256) y `Service` (258-267): `isPublic` (T2).
- `src/modules/catalog/service.ts` — `setPackagePublic`, `setServicePublic` (T3).
- `src/modules/landing/queries.ts` — `getPublicCatalog()` (T5).
- `src/app/(app)/(v0)/configuracion/catalogo/actions.ts` — `setCatalogItemPublicAction` (T6).
- `src/app/(app)/(v0)/configuracion/catalogo/page.tsx` — el interruptor en cada fila (T6).
- `src/components/landing/landing-page.tsx` — prop `cotizacion`, sección y orden de bandas (T7).
- `src/app/page.tsx` — lee el catálogo público y lo pasa (T7).
- Documentación (T1): `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`, `docs/decisions.md`, `docs/funciones/pagina-publica.md`, `docs/funciones/configuracion.md`, `docs/manual/propietario.md`, `docs/qa/casos/pagina-publica.md`, `docs/qa/casos/configuracion.md`, `docs/qa/permisos.md`, `docs/tecnica/pagina-publica.md`, `docs/tecnica/datos.md`, `docs/README.md`, `CHANGELOG.md`.

**No se toca** (y por qué): `src/modules/catalog/queries.ts` y `schemas.ts` (la marca no viaja en el formulario de editar; `catalogItemSchema` no cambia), `src/lib/authz.ts` (sin acción nueva), `src/components/landing/paquetes.tsx` (las tarjetas del operador no cambian, D-4), `src/modules/landing/schemas.ts`, el asistente de arranque (spec §3, «No entra»).

## Orden y paralelismo

Todo va en **una sola rama y un solo árbol de trabajo**; los agentes que corran en paralelo deben tocar archivos disjuntos (la tabla de arriba lo garantiza) y **no corren `pnpm test:db` a la vez** contra la misma base (`citaagil_test` es compartida y `fileParallelism` está apagado): si dos van en paralelo, a uno se le da otro `TEST_DATABASE_URL`.

```text
Ola 1 (paralelo):   T1 documentación   ·   T2 migración y modelo   ·   T4 lógica pura
Ola 2 (paralelo):   T3 servicio del catálogo (necesita T2)   ·   T5 lectura pública (necesita T2 y T4)
Ola 3 (paralelo):   T6 interruptor (necesita T3)   ·   T7 componente y montaje (necesita T4 y T5)
Ola 4:              T8 E2E, revisión renderizada, puertas y commit (necesita todo)
```

T1 se puede ejecutar en cualquier momento antes de T8 (solo describe el comportamiento aprobado). Si se prefiere un solo ejecutor en serie, el orden es T2, T4, T3, T5, T6, T7, T1, T8.

## Qué corre en cada puerta

En cada terminal: `export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"`.

| Puerta                          | Comandos                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Por tarea                       | la prueba que la tarea nombra (`pnpm exec vitest run --project unit <archivo>` o `--project db <archivo>`), `pnpm typecheck` y `eslint` de lo tocado |
| Tarea 1 (solo docs)             | `node scripts/docs/check.mjs` (o `pnpm docs:check`) y `prettier --check` de lo tocado                                                            |
| Cierre (Tarea 8, en este orden) | `pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm test:db` · `pnpm build` · `pnpm docs:check` · `pnpm exec prettier --check .` · `pnpm test:e2e` |

`pnpm check:versions` no cambia (no hay dependencias nuevas). `pnpm test:e2e` compila (`pnpm build`) y levanta dos servidores (Max en 3100, Starter en 3101); no corras dos E2E a la vez.

---

## Tarea 1: Reglas y documentación (D-20, D-31; spec §8)

**Requisitos:** PUB-RN-16 a PUB-RN-19, CFG-RN-22; playbook «Documentar una entrega»; `pnpm docs:check` en verde.

**Files:**

- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (**requiere aprobación del usuario ya dada para este diseño**, 2026-11-23, spec del diseño, §8)
- Modify: `docs/decisions.md`
- Modify: `docs/funciones/pagina-publica.md`, `docs/funciones/configuracion.md`
- Modify: `docs/manual/propietario.md`
- Modify: `docs/qa/casos/pagina-publica.md`, `docs/qa/casos/configuracion.md`, `docs/qa/permisos.md`
- Modify: `docs/tecnica/pagina-publica.md`, `docs/tecnica/datos.md`, `docs/README.md`
- Modify: `CHANGELOG.md`
- Create: `docs/versiones/1.3.0.md`

**Interfaces — Produces:** los IDs `PUB-RN-16..19`, `QA-PUB-02` y `QA-CFG-21`, que citan las demás tareas y el cierre. Los nombres de archivo de prueba que aparecen en estas páginas son los de este plan; si una tarea cambia uno, corrige la página.

Fecha de los encabezados «Revisado»: `2026-11-23` contra el hash corto que dé `git rev-parse --short HEAD` en el momento de editar (el verificador exige 7 a 40 caracteres hexadecimales).

- [ ] **Paso 1: spec contractual (ya aprobado por el usuario para este diseño).** En `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` haz estas seis ediciones, cada una con `Edit` y su texto exacto:

1. Línea 3 (estado). Sustituye `Estado: **r24 —` por:

```text
Estado: **r25 — la cotización rápida de la página pública suma la marca «público» al catálogo (D-20, D-31); r24 —
```

2. Tabla de revisiones: **después** de la fila `| r24 | …` y antes de `| r3.1 | …`, agrega la fila (mismo formato que r22 a r24):

```text
| r25 | 2026-11-23 | Cotización rápida en la página pública, aprobada por el usuario el 2026-11-23 con `docs/superpowers/specs/2026-11-23-cotizacion-publica-design.md`. Precisa D-20 (paquetes y servicios ganan la marca «Mostrar en la página pública», `isPublic`, apagada por omisión, que solo enciende el Propietario con `catalog.manage`) y D-31 (la página suma «Arma tu cotización»: paquete y servicios con cantidad del catálogo marcado como público y un subtotal estimado que se calcula en el navegador, sin guardar nada). Agrega `isPublic` a `Package` y `Service` en §5.1 y amplía la excepción de lectura sin sesión de §6.4 a esos paquetes y servicios (solo `id`, nombre y precio). No agrega D-xx, permisos ni CA-xx. |
```

3. D-20 (línea 79). Después de `No se revela ninguna actividad fuera del alcance del usuario.` agrega, en la misma viñeta:

```text
 La marca `isPublic` («Mostrar en la página pública», apagada por omisión) de cada paquete y servicio la enciende solo P; solo lo marcado y no archivado sale en la cotización rápida de la página pública (D-31, r25).
```

4. D-31 (línea 89). Sustituye `sin depender de un chat (diseño \`2026-11-07-landing-design.md\`).` por:

```text
sin depender de un chat (diseño `2026-11-07-landing-design.md`). La página suma «Arma tu cotización» (r25): el visitante elige un paquete y servicios con cantidad entre los que P marcó como públicos y ve un subtotal estimado que se calcula en su navegador; no se guarda, imprime ni descarga nada, y un botón abre WhatsApp con la selección (diseño `2026-11-23-cotizacion-publica-design.md`).
```

5. §5.1 (línea 318). Sustituye `` `Landing` (una fila: contenido, versión, `publishedAt`; D-31), `Package`, `Service`, `` por:

```text
`Landing` (una fila: contenido, versión, `publishedAt`; D-31), `Package` y `Service` (con `isPublic`, falso por omisión; D-20, D-31),
```

6. §6.4. En la viñeta «Excepción D-31», sustituye `los salones que este lista y el estado ocupado, parcial o disponible de un día.` por:

```text
los salones que este lista, el estado ocupado, parcial o disponible de un día y, con el área de catálogo encendida, `id`, nombre y precio de los paquetes y servicios marcados como públicos y no archivados (r25).
```

Verifica cada sustitución con `grep -n "r25" docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (deben salir 5 líneas: estado, fila, D-20, D-31 y §6.4; la de §5.1 no lleva «r25»).

- [ ] **Paso 2: `docs/decisions.md`.** Cuatro ediciones:

1. Encabezado: `Spec: \`docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md\` (r20).` pasa a `(r25).`
2. Fila D-20: sustituye `fuera de alcance no se revela nada (B-07). | Evita precios inventados y fugas por conteos. | §4.2–4.3 |` por:

```text
fuera de alcance no se revela nada (B-07). Solo P marca qué paquetes y servicios son públicos (apagado por omisión); solo eso sale en la cotización de la página pública (D-31, r25). | Evita precios inventados y fugas por conteos. | §4.2–4.3, §5.1 |
```

3. Fila D-31: sustituye ``La carga el operador con `pnpm cli landing load` (r17). |`` por:

```text
La carga el operador con `pnpm cli landing load` (r17). Suma una cotización rápida con el catálogo marcado como público, calculada en el navegador sin guardar nada (r25). |
```

4. La fila D-31 cita ya `§6.4`; no cambies sus otras columnas.

- [ ] **Paso 3: `docs/funciones/pagina-publica.md`.** Ediciones:

1. Encabezado `> Estado:`: cambia el principio a `Estado: En construcción (página pública, sin versión asignada; sale en la 1.1.0 junto con el importador); En construcción (cotización rápida, sale en la 1.3.0)`, y `Revisado: 2026-11-23 contra \`<hash>\``. Agrega al final de `Fuente:` `, D-20, [diseño de la cotización pública](../superpowers/specs/2026-11-23-cotizacion-publica-design.md)`.
2. «Qué resuelve»: agrega un párrafo nuevo **después** del primero (el que empieza «Cada instalación puede tener…») y antes de «La página usa los colores…»:

```text
Además, el visitante puede armar una cotización rápida: elige un paquete y, si quiere, servicios con cantidad entre los que el Propietario decidió mostrar, y ve un subtotal estimado al instante. No se guarda nada; si quiere seguir, escribe por WhatsApp con su selección ya redactada.
```

3. Tabla «Quién puede hacerlo»: agrega estas dos filas al final:

```text
| Marcar un paquete o servicio del catálogo como público (Configuración → Catálogo) | Sí | No | No | No | No |
| Armar la cotización y abrir WhatsApp con la selección | Sí | Sí | Sí | Sí | Sí |
```

   y debajo de la tabla, después del párrafo «La carga usa un actor de sistema…», agrega: `La marca pública usa la acción \`catalog.manage\` del catálogo (solo Propietario, plan Plus o Max); no hay acción nueva.`

4. PUB-RN-02: sustituye `consulta de fecha, espacios, paquetes, amenidades,` por `consulta de fecha, espacios, paquetes, «Arma tu cotización» (solo si el Propietario marcó paquetes como públicos), amenidades,`.
5. PUB-RN-13: sustituye `Los precios de los paquetes son «Desde» y los escribe el operador, no salen del catálogo de la aplicación.` por `Los precios «Desde» de las tarjetas de paquetes los escribe el operador y no salen del catálogo de la aplicación; los precios de «Arma tu cotización» sí salen del catálogo (PUB-RN-16).`
6. Reglas nuevas, después de PUB-RN-15:

```text
- **PUB-RN-16** Quién decide qué se cotiza. «Arma tu cotización» ofrece solo los paquetes y servicios del catálogo que el Propietario marcó con «Mostrar en la página pública» y que no están archivados. Por omisión nada es público: al actualizar, todo lo que ya había queda sin marca. Archivar un paquete o un servicio lo saca de la página aunque conserve la marca. Solo salen el nombre y el precio. Sin el área de catálogo (plan Starter) o sin ningún paquete público, el bloque no se pinta y no hay mensaje de vacío. Fuente: D-20, D-31, diseño de la cotización pública §4.1 a §4.3.
- **PUB-RN-17** Qué calcula. Un paquete y, si el visitante quiere, servicios con una cantidad de 0 a 99, a los precios que tenía el catálogo cuando se abrió la página (recargar muestra los vigentes). El subtotal estimado es el paquete más cada servicio por su cantidad. No incluye impuestos, descuentos ni anticipo, no depende de la fecha ni del salón y no aparta nada: la página lo dice («Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.»). Un precio de 0 se muestra y suma igual. Sin paquete elegido no hay subtotal ni se ofrecen servicios. Fuente: D-31, diseño §4.4 y §6.
- **PUB-RN-18** Sin rastro. La cotización vive solo en la pantalla del visitante: se calcula en su navegador, no se guarda, no se imprime ni se descarga, y la aplicación no registra qué cotizó. «Empezar de nuevo» y recargar la página la dejan en blanco, a propósito. Se suma a PUB-RN-10. Fuente: D-31, diseño §4.4.
- **PUB-RN-19** Contacto. «Cotizar por WhatsApp» (dentro de la cotización) abre WhatsApp con un mensaje que lleva el paquete, cada servicio con su cantidad, el subtotal estimado y la pregunta por disponibilidad y precio final; no usa la plantilla de mensaje del operador. Solo existe con un paquete elegido. Es un enlace, como el resto (PUB-RN-08). Fuente: D-31, diseño §4.4.
```

7. «Límites actuales»: reemplaza la viñeta «Sin pantalla de edición.» por `- **Sin pantalla de edición.** Cambiar cualquier texto, foto o tarjeta de paquete es una nueva carga del operador. El Propietario todavía no puede editarla; solo decide qué paquetes y servicios del catálogo salen en «Arma tu cotización».` y agrega al final:

```text
- **Dos listas de paquetes.** Las tarjetas con «Desde» (texto del operador) y «Arma tu cotización» (catálogo) pueden decir cosas distintas; quien arma el contenido debe mantenerlas parejas.
- **La cotización es estimada y de un solo paquete.** Sin impuestos, descuentos, anticipo, fecha ni salón; no se guarda, no se imprime y no se descarga. Necesita JavaScript: sin él, la página es la de siempre.
```

8. «Dónde se ve»: agrega `- «Arma tu cotización», debajo de los paquetes en \`/\`, si hay paquetes marcados como públicos. La marca se cambia en [Configuración → Catálogo](configuracion.md#reglas) (CFG-RN-22).`
9. «Referencias»: agrega `- [Diseño de la cotización pública](../superpowers/specs/2026-11-23-cotizacion-publica-design.md) y su [plan de implementación](../superpowers/plans/2026-11-23-cotizacion-publica-implementation.md). Caso de QA: [QA-PUB-02](../qa/casos/pagina-publica.md#qa-pub-02--marcar-paquetes-y-armar-una-cotización).`

- [ ] **Paso 4: `docs/funciones/configuracion.md`.** En el encabezado agrega `; En construcción (marca pública del catálogo, sale en la 1.3.0)` al `Estado:` y pon `Revisado: 2026-11-23 contra \`<hash>\``. En CFG-RN-22, **antes** de `Fuente: spec §4.2, §4.3, D-08, D-20; diseño V6.5.` inserta:

```text
Cada paquete y cada servicio lleva el interruptor «Mostrar en la página pública», apagado de fábrica, que solo el Propietario cambia. Encendido, su nombre y su precio salen en «Arma tu cotización» de la página pública (PUB-RN-16); apagado, o archivado, no salen, y un ítem archivado no vuelve a mostrarse aunque conserve la marca. El interruptor dice «Sí» o «No», avisa al centro «Se muestra en la página pública» o «Ya no se muestra en la página pública» solo cuando el servidor lo confirma, y cada cambio queda en la bitácora. Debajo del interruptor se lee «Los visitantes de tu página verán este nombre y precio.». Editar el nombre o el precio no cambia la marca.
```

   y en esa misma `Fuente:` agrega `, D-31; diseño de la cotización pública`.

- [ ] **Paso 5: `docs/manual/propietario.md`.** Después de la sección «Gestionar el catálogo» (termina en la línea «**Si algo sale mal:** una lista vacía dice…») y antes de «### Crear un salón», inserta:

```text
### Mostrar paquetes y servicios en la página pública

**Para qué:** que quien visita la página pública de tu salón arme una cotización rápida con tus paquetes y servicios y vea un subtotal estimado.
**Quién:** Propietario, en los planes Plus y Max (donde existe el catálogo).

1. Abre Más → Configuración y toca «Catálogo».
2. En cada paquete o servicio que quieras mostrar, toca el interruptor «Mostrar en la página pública».
3. Abre tu página pública (menú de la cuenta → «Vista pública») y baja a «Arma tu cotización».

**Al terminar ves:** un aviso al centro, «Se muestra en la página pública», y el interruptor dice «Sí». Para quitarlo, toca el interruptor otra vez: el aviso dice «Ya no se muestra en la página pública».
**Qué debes saber:** todo empieza apagado, así que al actualizar nada se publica solo. Los visitantes ven el nombre y el precio tal como están en el catálogo; si cambias un precio, lo ven al recargar la página. Un paquete o servicio archivado no se muestra aunque tenga el interruptor encendido. Si ningún paquete está encendido, el bloque no aparece. El visitante elige un paquete a la vez, más servicios con cantidad, y el subtotal es estimado: no incluye impuestos, descuentos ni anticipo. «Cotizar por WhatsApp» le abre el chat con su selección escrita; la aplicación no guarda nada de lo que cotizó ([reglas CFG-RN-22 y PUB-RN-16 a PUB-RN-19](../funciones/pagina-publica.md#reglas)).
```

   Actualiza el encabezado `Estado:` agregando `; En construcción (mostrar el catálogo en la página pública, sale en la 1.3.0)` y `Revisado` a `2026-11-23 contra \`<hash>\``.

- [ ] **Paso 6: QA.** En `docs/qa/casos/pagina-publica.md` agrega al final, y actualiza el encabezado `Estado:` y `Revisado` igual que arriba (suma `PUB-RN-16 a PUB-RN-19` a `Fuente:`):

```text
### QA-PUB-02 — Marcar paquetes y armar una cotización

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                     |
| Cubre        | [PUB-RN-16](../../funciones/pagina-publica.md#reglas) · [PUB-RN-17](../../funciones/pagina-publica.md#reglas) · [PUB-RN-18](../../funciones/pagina-publica.md#reglas) · [PUB-RN-19](../../funciones/pagina-publica.md#reglas) · [CFG-RN-22](../../funciones/configuracion.md#reglas)                                                      |
| Rol          | Propietario para los pasos 2 y 3; Visitante (sin sesión) para el resto                                                                                                                                                                                                                                                                   |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                                                                                                                                                                 |
| Automatizado | parcial: `tests/e2e/cotizacion-publica.spec.ts` (390 y 1280), `tests/db/catalog-public.test.ts`, `tests/db/landing-catalogo-publico.test.ts`, `tests/unit/landing-cotizacion.test.ts`, `tests/unit/landing-cotizador.test.ts`; la revisión visual con los colores del salón, el contenido extenso y la lectura con teclado no están automatizadas |

**Precondición:** una instalación local Plus o Max con la página publicada como en [QA-PUB-01](#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas) y, en Configuración → Catálogo, estos ítems con interruptor apagado: paquetes «Paquete básico» ($15,000.00), «Paquete plus» ($25,000.00) y «Paquete oculto» ($9,000.00); servicios «Mesa de dulces» ($1,800.00) y «Servicio oculto» ($500.00). La empresa tiene teléfono o el contenido trae `whatsapp`.

**Pasos:**

1. Sin sesión, abre `http://localhost:3000/` y busca «Arma tu cotización».
2. Como Propietario, en Configuración → Catálogo enciende «Mostrar en la página pública» en «Paquete básico», «Paquete plus» y «Mesa de dulces».
3. Revisa el aviso, el texto «Sí» junto al interruptor y que «Paquete oculto» y «Servicio oculto» siguen en «No». Recarga la pantalla.
4. Sin sesión, abre `/` y baja a «Arma tu cotización». Todavía no elijas nada.
5. Elige «Paquete básico». Después suma 2 de «Mesa de dulces» con el botón «+».
6. Sube la cantidad de «Mesa de dulces» a 99 con «+» y comprueba que el botón se apaga; baja a 0 con «−» y comprueba que el servicio deja de contar.
7. Con 2 mesas de dulces, toca «Cotizar por WhatsApp» y mira la dirección del enlace sin abrirlo (o ábrelo y lee el texto).
8. Toca «Empezar de nuevo». Elige otra vez un paquete y recarga la página.
9. Como Propietario, apaga «Paquete básico» y «Paquete plus» y recarga `/`. Después enciende «Paquete plus», archívalo y recarga `/`.
10. Repite los pasos 4 a 8 a 390×844 y a 1280 px.

**Resultado esperado:**

- Paso 1: sin nada marcado, la página no tiene «Arma tu cotización» ni ningún mensaje de vacío.
- Paso 2 y 3: aviso al centro «Se muestra en la página pública»; el interruptor queda en «Sí» solo después del aviso; los dos ítems ocultos siguen en «No».
- Paso 4: el bloque aparece debajo de las tarjetas de paquetes con «Paquete básico» y «Paquete plus» (con su precio) y no con «Paquete oculto»; no hay subtotal, ni servicios, ni botón de WhatsApp, y el texto dice «Elige un paquete para ver tu subtotal.». La leyenda «Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.» está a la vista.
- Paso 5: el subtotal dice $15,000.00 y, con 2 mesas de dulces, $18,600.00; aparecen los servicios marcados («Mesa de dulces») y no «Servicio oculto»; el botón «Cotizar por WhatsApp» existe.
- Paso 6: la cantidad no pasa de 99 ni baja de 0; con 99 el subtotal es $193,200.00 ($178,200.00 de mesas más $15,000.00 del paquete) y no se rompe el formato; con 0 el servicio sale del resumen.
- Paso 7: el enlace es `https://wa.me/52…?text=…` y el texto, decodificado, dice «Hola, quiero cotizar con <empresa>:», «• Paquete básico — $15,000.00», «• 2 × Mesa de dulces — $3,600.00», «Subtotal estimado: $18,600.00» y «¿Me confirman disponibilidad y el precio final?».
- Paso 8: «Empezar de nuevo» deja el bloque en blanco, y tras recargar tampoco queda nada elegido.
- Paso 9: sin paquetes encendidos el bloque desaparece; un paquete archivado no aparece aunque conserve la marca.
- Paso 10: a 390 px no hay desplazamiento horizontal, los botones se tocan sin esfuerzo (≥ 44 px) y el bloque usa los colores del salón.

**Negativos:**

- En la pestaña «Red» de las herramientas de desarrollo no sale ninguna petición al elegir paquete, cambiar cantidades o reiniciar.
- El HTML de `/` (ver código fuente) no contiene los nombres «Paquete oculto» ni «Servicio oculto».
- Con un servidor Starter, el bloque no aparece aunque haya ítems marcados en la base.
- El Administrador y el Vendedor no ven «Catálogo» en Configuración ([CFG-RN-01](../../funciones/configuracion.md#reglas)).
```

   En `docs/qa/casos/configuracion.md` agrega al final (`Estado`/`Revisado` al día, `Fuente` con CFG-RN-22):

```text
### QA-CFG-21 — Mostrar un paquete o servicio en la página pública

| Campo        | Valor                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                           |
| Cubre        | [CFG-RN-22](../../funciones/configuracion.md#reglas) · [PUB-RN-16](../../funciones/pagina-publica.md#reglas)   |
| Rol          | Propietario; Administrador y Vendedor para el negativo                                                         |
| Dispositivo  | Ambos                                                                                                          |
| Automatizado | parcial: `tests/db/catalog-public.test.ts`, `tests/db/catalog-public-action.test.ts`, `tests/e2e/cotizacion-publica.spec.ts` |

**Precondición:** Plus o Max, con un paquete «Paquete básico» y un servicio «Mesa de dulces» creados. Sesión del Propietario.

**Pasos:**

1. Abre Más → Configuración → «Catálogo» y mira cada fila.
2. Toca el interruptor «Mostrar en la página pública» de «Paquete básico».
3. Recarga la pantalla. Toca el mismo interruptor otra vez.
4. Con «Mesa de dulces» apagada, toca «Editar», cambia el precio y guarda.
5. Enciende «Mesa de dulces» y archívala.

**Resultado esperado:** Paso 1: cada paquete y servicio trae el interruptor apagado («No») con la etiqueta «Mostrar en la página pública» y el texto «Los visitantes de tu página verán este nombre y precio.». Paso 2: el aviso dice «Se muestra en la página pública» y el interruptor queda en «Sí» solo después de ese aviso. Paso 3: tras recargar sigue en «Sí»; al apagarlo, el aviso dice «Ya no se muestra en la página pública» y queda en «No». Paso 4: el precio cambia y la marca sigue como estaba. Paso 5: «Mesa de dulces» sale de la lista y de la página pública.

**Negativos:**

- El Administrador y el Vendedor no ven «Catálogo» en Configuración; si abren la dirección, ven «No tienes permiso para ver esto» ([CFG-RN-01](../../funciones/configuracion.md#reglas)).
- En un servidor Starter, `/configuracion/catalogo` responde «No encontramos esta página.».
- Cada cambio de la marca deja una entrada en la bitácora del paquete o servicio.
```

   Los espacios de las tablas los normaliza `prettier --write`.

   En `docs/qa/permisos.md`, en la tabla de «Configuración», después de la fila de «Configuración → WhatsApp: ver el estado del número…» (línea 51), agrega:

```text
| Configuración → Catálogo: «Mostrar en la página pública» de un paquete o servicio, si el plan es Plus o Max (En construcción, 1.3.0) | Permitido | Oculto | Oculto | CFG-RN-22, PUB-RN-16 |
```

   y en el encabezado `Estado:` agrega `; En construcción (marca pública del catálogo, 1.3.0)`.

- [ ] **Paso 7: técnica.** En `docs/tecnica/pagina-publica.md`:

1. Tabla «Dónde vive cada pieza»: agrega la fila `| Cotización rápida: lógica pura (\`cotizar\`, \`mensajeCotizacion\`, \`enlaceCotizacion\`), lectura \`getPublicCatalog\` y el bloque «Arma tu cotización» | \`src/modules/landing/domain/cotizacion.ts\`, \`src/modules/landing/queries.ts\`, \`src/components/landing/cotizador.tsx\` | Sí |`.
2. En «La excepción de lectura pública», primer viñeta: sustituye `(d) el estado de un día por salón.` por `(d) el estado de un día por salón; (e) con el área de catálogo encendida, el \`id\`, el nombre y el precio de los paquetes y servicios marcados como públicos y no archivados (\`getPublicCatalog()\`).` y, en la tercera viñeta, sustituye `las fechas de hoy y del tope, el WhatsApp y la plantilla del mensaje.` por `las fechas de hoy y del tope, el WhatsApp y la plantilla del mensaje, y el catálogo público (\`id\`, nombre y precio en centavos como cadena).`
3. Antes de «## SEO y navegador», agrega:

```text
## La cotización rápida

Reglas del producto: [PUB-RN-16 a PUB-RN-19](../funciones/pagina-publica.md#reglas). Diseño: [`2026-11-23-cotizacion-publica-design.md`](../superpowers/specs/2026-11-23-cotizacion-publica-design.md).

- **Datos.** `Package.isPublic` y `Service.isPublic` (`is_public`, falso por omisión; migración `20261123120000_catalogo_publico`). Solo `catalogService.setPackagePublic` y `setServicePublic` los cambian, con `catalog.manage`, el área `catalog` y una entrada de `AuditLog` (`package.publish`, `package.unpublish`, `service.publish`, `service.unpublish`); poner el mismo valor no escribe nada.
- **Lectura.** `landingQueries.getPublicCatalog()` no recibe `ctx`. Devuelve `null` sin el área de catálogo (Starter) o sin paquetes públicos; si no, `{ paquetes, servicios }` con `{ id, nombre, precio }` (precio en centavos como cadena), solo `isPublic = true` y `archivedAt = null`, por nombre. La llama `src/app/page.tsx` junto con la página publicada.
- **Cálculo.** `src/modules/landing/domain/cotizacion.ts` es puro: `cotizar` suma en `bigint` y devuelve `null` sin paquete; `mensajeCotizacion` y `enlaceCotizacion` arman el texto y el enlace (`enlaceWhatsapp`). No usa la plantilla del operador.
- **Pantalla.** `Cotizador` es un componente de cliente: la selección vive en `useState`; no hay `fetch`, cookies ni `localStorage`. Se monta en `LandingPage` justo después de `Paquetes`, y cuenta en el alternado de bandas.
- **Marca en la pantalla del Propietario.** `public-toggle.tsx` (interruptor `role="switch"`) llama a `setCatalogItemPublicAction`; el estado que se pinta es el que confirma el servidor al recargar la lista.
```

4. «Pruebas que lo cubren»: agrega a Unidad `tests/unit/landing-cotizacion.test.ts`, `tests/unit/landing-cotizador.test.ts`; a Base de datos `tests/db/catalog-public-column.test.ts`, `tests/db/catalog-public.test.ts`, `tests/db/catalog-public-action.test.ts`, `tests/db/landing-catalogo-publico.test.ts`; a E2E `tests/e2e/cotizacion-publica.spec.ts`. Actualiza `Revisado` a `2026-11-23 contra \`<hash>\``.

   En `docs/tecnica/datos.md`, sustituye la viñeta de `Package`, `Service` por:

```text
- **`Package`, `Service`**: catálogo mínimo (nombre y precio). Lo cotizado copia el precio, así que cambiar el catálogo no cambia eventos existentes. Cada uno lleva `isPublic` (falso por omisión; migración `20261123120000_catalogo_publico`): con `true` y sin archivar, su `id`, nombre y precio salen en la cotización de la página pública (D-31). Solo `catalogService.setPackagePublic` y `setServicePublic` lo cambian, con auditoría.
```

   En `docs/README.md` (línea 32) agrega al final del párrafo: ` Si el Propietario marca paquetes y servicios del catálogo como públicos, el visitante también arma una cotización rápida ([PUB-RN-16 a PUB-RN-19](funciones/pagina-publica.md#reglas), [QA-PUB-02](qa/casos/pagina-publica.md#qa-pub-02--marcar-paquetes-y-armar-una-cotización)).`

- [ ] **Paso 8: `CHANGELOG.md` y notas de versión.** En `CHANGELOG.md`, **antes** de `## 1.2.0 — 2026-11-21`, inserta:

```text
## 1.3.0 — sin publicar

### Para el cliente

**Página pública**

- «Arma tu cotización»: quien visita la página pública de tu salón elige un paquete y, si quiere, servicios con cantidad, y ve un subtotal estimado al instante. «Cotizar por WhatsApp» abre el chat con la selección y el subtotal ya escritos. No se guarda nada del visitante ni de lo que cotiza. El bloque va debajo de las tarjetas de paquetes y solo aparece si marcaste algo como público.
- Tú decides qué se muestra: en Configuración → Catálogo, cada paquete y servicio tiene el interruptor «Mostrar en la página pública», apagado de fábrica. Al actualizar, nada se publica solo. Archivar un ítem lo saca de la página.
- El subtotal es estimado: sin impuestos, descuentos ni anticipo; el salón confirma el precio y la fecha. Las tarjetas de paquetes con «Desde» no cambian.

### Para el operador

- **Hay 1 migración, por eso es una versión MENOR:** `catalogo_publico` agrega `is_public` (falso por omisión) a `packages` y `services`. Corre sola al actualizar y es aditiva. Sin variables nuevas ni scripts que subir.
- Plan Starter: no tiene catálogo, así que la página no muestra la cotización.

```

   Crea `docs/versiones/1.3.0.md` (mismo formato que `1.2.0.md`):

```text
# Cita Ágil 1.3.0 — Qué hay de nuevo

Este documento reúne lo que cambia en la 1.3.0. Cada sección es un cambio; las demás se suman al cortar la versión.

---

## Arma tu cotización en la página pública

- La página pública de tu salón tiene un bloque nuevo, «Arma tu cotización», debajo de las tarjetas de paquetes. El visitante elige un paquete y, si quiere, servicios con cantidad (de 0 a 99), y ve el subtotal estimado al instante.
- «Cotizar por WhatsApp» abre el chat con la selección y el subtotal escritos. El botón solo existe cuando hay un paquete elegido.
- No se guarda nada: ni lo que el visitante eligió ni quién es. Recargar la página deja el bloque en blanco.
- Los paquetes y servicios salen de tu catálogo, con el precio vigente. Las tarjetas con «Desde» que carga el operador no cambian.
- En **Configuración → Catálogo**, cada paquete y servicio trae el interruptor «Mostrar en la página pública». Todo empieza apagado: un paquete o servicio archivado no se muestra aunque tenga el interruptor encendido, y si ningún paquete está encendido el bloque no aparece.

### Qué debes saber antes de actualizar

- Al actualizar, **nada se publica solo**: tus paquetes y servicios quedan apagados hasta que los enciendas.
- Los visitantes verán el nombre y el precio tal como están en el catálogo. Revisa los nombres antes de encender un interruptor.
- El subtotal es estimado: no incluye impuestos, descuentos ni anticipo, y no aparta la fecha.
- Solo aplica en los planes Plus y Max. Con Starter la página es la de siempre.

### Qué entra, con referencia

| Cambio                                          | Dónde                                                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Marca pública en paquetes y servicios           | `prisma/migrations/20261123120000_catalogo_publico`; `src/modules/catalog/service.ts`; reglas CFG-RN-22; spec r25      |
| Interruptor en Configuración → Catálogo         | `src/app/(app)/(v0)/configuracion/catalogo/public-toggle.tsx`; regla CFG-RN-22                                         |
| Lectura pública del catálogo marcado            | `getPublicCatalog` en `src/modules/landing/queries.ts`; regla PUB-RN-16                                                |
| Cálculo, mensaje y bloque «Arma tu cotización»  | `src/modules/landing/domain/cotizacion.ts`; `src/components/landing/cotizador.tsx`; reglas PUB-RN-17, PUB-RN-18, PUB-RN-19 |
```

- [ ] **Paso 9: formato y verificación.**

```bash
export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"
prettier --write docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md docs/decisions.md \
  docs/funciones/pagina-publica.md docs/funciones/configuracion.md docs/manual/propietario.md \
  docs/qa/casos/pagina-publica.md docs/qa/casos/configuracion.md docs/qa/permisos.md \
  docs/tecnica/pagina-publica.md docs/tecnica/datos.md docs/README.md CHANGELOG.md docs/versiones/1.3.0.md
node scripts/docs/check.mjs
```

  Esperado: `docs:check OK`. Si el verificador reclama un enlace, una cabecera o una regla sin caso, corrige la página (no el verificador). Si `prettier` reescribe más de lo que tocaste en el spec, revisa con `git diff --stat` que el cambio sigue siendo el de este paso.

- [ ] **Paso 10:** no hagas commit (el único commit es el de la Tarea 8).

---

## Tarea 2: Migración y modelo (`isPublic`; spec §4.1)

**Requisitos:** PUB-RN-16 (por omisión nada es público); spec §4.1; una migración por tarea.

**Files:**

- Modify: `prisma/schema.prisma:247-267`
- Create: `prisma/migrations/20261123120000_catalogo_publico/migration.sql`
- Test: `tests/db/catalog-public-column.test.ts`

**Interfaces — Produces:** `prisma.package` y `prisma.service` con `isPublic: boolean` (leer, escribir y filtrar); columnas `packages.is_public` y `services.is_public` (`BOOLEAN NOT NULL DEFAULT false`).

> Marca de tiempo: debe ser posterior a la última migración de `main` (`ls prisma/migrations | tail -3`; hoy es `20261120120000_system_notifications`). Si hay una más nueva, usa un valor mayor y ajusta el nombre en toda la documentación.

- [ ] **Paso 1: prueba que falla**

```ts
// tests/db/catalog-public-column.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'

describe('catálogo: marca pública', () => {
  beforeEach(truncateAll)

  it('un paquete y un servicio nuevos no son públicos', async () => {
    const p = await prisma.package.create({ data: { name: 'Paquete', price: 100n } })
    const s = await prisma.service.create({ data: { name: 'Servicio', price: 100n } })
    expect(p.isPublic).toBe(false)
    expect(s.isPublic).toBe(false)
  })

  it('una fila escrita sin la columna (como las que ya existían) queda no pública', async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO packages (id, name, price, updated_at) VALUES ('p-viejo', 'Viejo', 100, now())`,
    )
    await prisma.$executeRawUnsafe(
      `INSERT INTO services (id, name, price, updated_at) VALUES ('s-viejo', 'Viejo', 100, now())`,
    )
    const p = await prisma.$queryRawUnsafe<{ is_public: boolean }[]>(
      `SELECT is_public FROM packages WHERE id = 'p-viejo'`,
    )
    const s = await prisma.$queryRawUnsafe<{ is_public: boolean }[]>(
      `SELECT is_public FROM services WHERE id = 's-viejo'`,
    )
    expect(p[0]?.is_public).toBe(false)
    expect(s[0]?.is_public).toBe(false)
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project db tests/db/catalog-public-column.test.ts` → FAIL (`column "is_public" does not exist` y `isPublic` indefinido).

- [ ] **Paso 3: el modelo.** En `prisma/schema.prisma`, en `Package` y en `Service`, agrega la línea **después** de `archivedAt` (misma alineación que las vecinas):

```prisma
  isPublic   Boolean   @default(false) @map("is_public")
```

- [ ] **Paso 4: la migración** (`prisma/migrations/20261123120000_catalogo_publico/migration.sql`):

```sql
-- Cotización rápida en la página pública (D-20, D-31): marca «público» en paquetes y servicios.
-- Aditiva: toda fila existente queda no pública, así que nada se publica solo al actualizar.
-- Sin cambios de datos. La versión anterior sigue funcionando sobre el esquema nuevo.

ALTER TABLE "packages" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "services" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;
```

- [ ] **Paso 5: cliente y verde.**

```bash
export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"
pnpm db:generate
pnpm exec vitest run --project db tests/db/catalog-public-column.test.ts
```

  Esperado: PASS (el `globalSetup` de la suite de BD corre `prisma migrate deploy`).

- [ ] **Paso 6: sin deriva entre esquema y migraciones.**

```bash
DATABASE_URL="$TEST_DATABASE_URL" pnpm exec prisma migrate diff \
  --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

  Esperado: salida 0 («No difference detected»). Si la versión de Prisma pide otro nombre de bandera, mira `pnpm exec prisma migrate diff --help`; el criterio es el mismo (sin diferencia).

- [ ] **Paso 7:** `pnpm typecheck`. Sin commit.

---

## Tarea 3: Servicio del catálogo — cambiar la marca (spec §4.2; D-20)

**Requisitos:** PUB-RN-16, CFG-RN-22; solo `catalog.manage` (Propietario), área `catalog`, transacción con auditoría.

**Files:**

- Modify: `src/modules/catalog/service.ts` (dentro de `catalogService`, después de `archiveService`)
- Test: `tests/db/catalog-public.test.ts`

**Interfaces — Consumes:** `isPublic` en el modelo (T2); `authorize`, `assertArea`, `currentPlan`, `withTx`, `audit.record`, `actorId`, `actorLabel`, `NotFoundError` (ya importados en el archivo).

**Interfaces — Produces:**

- `catalogService.setPackagePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void>`
- `catalogService.setServicePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void>`
- Auditoría: `package.publish` / `package.unpublish` (entidad `Package`) y `service.publish` / `service.unpublish` (entidad `Service`), con `before: { isPublic }` y `after: { isPublic }`.
- Comportamiento: archivado o inexistente → `NotFoundError` (`NOT_FOUND`); mismo valor → no escribe ni audita.

- [ ] **Paso 1: prueba que falla**

```ts
// tests/db/catalog-public.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: [] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

const auditOf = (entity: string, entityId: string) =>
  prisma.auditLog.findMany({ where: { entity, entityId }, orderBy: { at: 'asc' } })

describe('catálogo: cambiar la marca pública', () => {
  beforeEach(async () => {
    active.name = 'max'
    await truncateAll()
  })

  it('P enciende y apaga un paquete; cada cambio deja su entrada de auditoría', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)

    await catalogService.setPackagePublic(owner, id, true)
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    await catalogService.setPackagePublic(owner, id, false)
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)

    const rows = (await auditOf('Package', id)).filter((r) => /publish/.test(r.action))
    expect(rows.map((r) => r.action)).toEqual(['package.publish', 'package.unpublish'])
    expect(rows[0]).toMatchObject({ before: { isPublic: false }, after: { isPublic: true } })
    expect(rows[1]).toMatchObject({ before: { isPublic: true }, after: { isPublic: false } })
    expect(rows[0]!.actorLabel).toBeTruthy()
  })

  it('P enciende y apaga un servicio con su auditoría', async () => {
    const { id } = await catalogService.createService(owner, { name: 'Mesa de dulces', price: '1800.00' })
    await catalogService.setServicePublic(owner, id, true)
    await catalogService.setServicePublic(owner, id, false)
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
    const rows = (await auditOf('Service', id)).filter((r) => /publish/.test(r.action))
    expect(rows.map((r) => r.action)).toEqual(['service.publish', 'service.unpublish'])
  })

  it('poner el mismo valor no escribe ni audita', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    await catalogService.setPackagePublic(owner, id, false)
    await catalogService.setPackagePublic(owner, id, true)
    await catalogService.setPackagePublic(owner, id, true)
    const rows = (await auditOf('Package', id)).filter((r) => /publish/.test(r.action))
    expect(rows).toHaveLength(1)
  })

  it('el Administrador y el Vendedor reciben FORBIDDEN y la marca no cambia', async () => {
    const pkg = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    const svc = await catalogService.createService(owner, { name: 'Mesa de dulces', price: '1800.00' })
    for (const ctx of [admin, seller]) {
      await expect(catalogService.setPackagePublic(ctx, pkg.id, true)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      })
      await expect(catalogService.setServicePublic(ctx, svc.id, true)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      })
    }
    expect((await prisma.package.findUniqueOrThrow({ where: { id: pkg.id } })).isPublic).toBe(false)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: svc.id } })).isPublic).toBe(false)
  })

  it('un archivado o un id inexistente responde como si no existiera', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    await catalogService.archivePackage(owner, id)
    await expect(catalogService.setPackagePublic(owner, id, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(catalogService.setPackagePublic(owner, 'no-existe', true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    const svc = await catalogService.createService(owner, { name: 'Mesa de dulces', price: '1800.00' })
    await catalogService.archiveService(owner, svc.id)
    await expect(catalogService.setServicePublic(owner, svc.id, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('Starter no tiene catálogo: FORBIDDEN', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    active.name = 'starter'
    await expect(catalogService.setPackagePublic(owner, id, true)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('editar nombre o precio no cambia la marca', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete 100', price: '15000.00' })
    await catalogService.setPackagePublic(owner, id, true)
    await catalogService.updatePackage(owner, id, { name: 'Paquete 120', price: '17000.00' })
    const row = await prisma.package.findUniqueOrThrow({ where: { id } })
    expect(row).toMatchObject({ name: 'Paquete 120', price: 1700000n, isPublic: true })
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project db tests/db/catalog-public.test.ts` → FAIL (`setPackagePublic is not a function`).

- [ ] **Paso 3: implementar.** En `src/modules/catalog/service.ts`, dentro de `catalogService`, después de `archiveService` (antes del `}` que cierra el objeto) agrega:

```ts
  async setPackagePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Paquete')
      if (before.isPublic === isPublic) return
      await tx.package.update({ where: { id }, data: { isPublic } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: isPublic ? 'package.publish' : 'package.unpublish',
        entity: 'Package',
        entityId: id,
        before: { isPublic: before.isPublic },
        after: { isPublic },
      })
    })
  },
  async setServicePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Servicio')
      if (before.isPublic === isPublic) return
      await tx.service.update({ where: { id }, data: { isPublic } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: isPublic ? 'service.publish' : 'service.unpublish',
        entity: 'Service',
        entityId: id,
        before: { isPublic: before.isPublic },
        after: { isPublic },
      })
    })
  },
```

- [ ] **Paso 4: verde** — `pnpm exec vitest run --project db tests/db/catalog-public.test.ts tests/db/catalog.test.ts` → PASS (la segunda prueba confirma que lo existente no se rompió).

- [ ] **Paso 5:** `pnpm typecheck` y `pnpm exec eslint src/modules/catalog tests/db/catalog-public.test.ts`. Sin commit.

---

## Tarea 4: Lógica pura — subtotal y mensaje de WhatsApp (spec §4.4, §7; PUB-RN-17, PUB-RN-19)

**Requisitos:** PUB-RN-17, PUB-RN-19; casos límite del spec §6 (precio 0, cantidad 99, importes grandes, nombres largos).

**Files:**

- Create: `src/modules/landing/domain/cotizacion.ts`
- Test: `tests/unit/landing-cotizacion.test.ts`

**Interfaces — Consumes:** `formatMoney` de `@/lib/money`; `enlaceWhatsapp(telefono10: string, mensaje: string): string` de `./whatsapp`.

**Interfaces — Produces** (las usan T5 y T7; **no cambies los nombres**):

```ts
export const CANTIDAD_MAX = 99
export type ItemPublico = { id: string; nombre: string; precio: string } // precio: centavos como cadena
export type CatalogoPublico = { paquetes: ItemPublico[]; servicios: ItemPublico[] }
export type Seleccion = { paqueteId: string | null; cantidades: Record<string, number> }
export type LineaCotizada = { nombre: string; cantidad: number; importe: bigint }
export type Cotizacion = { paquete: LineaCotizada; servicios: LineaCotizada[]; subtotal: bigint }
export function acotarCantidad(n: number): number
export function cotizar(catalogo: CatalogoPublico, sel: Seleccion): Cotizacion | null
export function mensajeCotizacion(empresa: string, c: Cotizacion): string
export function enlaceCotizacion(telefono10: string, empresa: string, c: Cotizacion): string
```

Decisiones de esta tarea: el `importe` de un servicio es **precio × cantidad** y el mensaje imprime `N × Nombre — importe` también con N = 1; el paquete tiene cantidad 1 y se imprime sin «1 ×»; los servicios se listan en el orden del catálogo; un id que no existe en el catálogo se ignora.

- [ ] **Paso 1: prueba que falla**

```ts
// tests/unit/landing-cotizacion.test.ts
import { describe, expect, it } from 'vitest'
import {
  acotarCantidad,
  CANTIDAD_MAX,
  cotizar,
  enlaceCotizacion,
  mensajeCotizacion,
  type CatalogoPublico,
} from '@/modules/landing/domain/cotizacion'

const catalogo: CatalogoPublico = {
  paquetes: [
    { id: 'p1', nombre: 'Paquete básico', precio: '1500000' },
    { id: 'p2', nombre: 'Paquete plus', precio: '2500000' },
  ],
  servicios: [
    { id: 's1', nombre: 'Mesa de dulces', precio: '180000' },
    { id: 's2', nombre: 'Foto cabina', precio: '350000' },
  ],
}

describe('acotarCantidad', () => {
  it.each([
    [0, 0],
    [1, 1],
    [99, 99],
    [100, 99],
    [-3, 0],
    [2.9, 2],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('acota %s a %s', (entrada, salida) => {
    expect(acotarCantidad(entrada)).toBe(salida)
  })
  it('el tope es 99', () => {
    expect(CANTIDAD_MAX).toBe(99)
  })
})

describe('cotizar', () => {
  it('sin paquete elegido no hay cotización', () => {
    expect(cotizar(catalogo, { paqueteId: null, cantidades: { s1: 2 } })).toBeNull()
    expect(cotizar(catalogo, { paqueteId: 'no-existe', cantidades: {} })).toBeNull()
  })

  it('solo el paquete: el subtotal es su precio', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: {} })!
    expect(c.subtotal).toBe(1500000n)
    expect(c.servicios).toEqual([])
    expect(c.paquete).toEqual({ nombre: 'Paquete básico', cantidad: 1, importe: 1500000n })
  })

  it('paquete más servicios con cantidad', () => {
    const c = cotizar(catalogo, { paqueteId: 'p2', cantidades: { s1: 2, s2: 1 } })!
    expect(c.servicios).toEqual([
      { nombre: 'Mesa de dulces', cantidad: 2, importe: 360000n },
      { nombre: 'Foto cabina', cantidad: 1, importe: 350000n },
    ])
    expect(c.subtotal).toBe(2500000n + 360000n + 350000n)
  })

  it('cantidad 0 equivale a no elegirlo; un id desconocido se ignora', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 0, s2: 3, fantasma: 5 } })!
    expect(c.servicios.map((s) => s.nombre)).toEqual(['Foto cabina'])
    expect(c.subtotal).toBe(1500000n + 3n * 350000n)
  })

  it('cantidad 99 y una cantidad fuera de rango se acotan', () => {
    const a = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 99 } })!
    expect(a.servicios[0]).toMatchObject({ cantidad: 99, importe: 99n * 180000n })
    const b = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 150 } })!
    expect(b.servicios[0]!.cantidad).toBe(99)
  })

  it('el precio 0 se muestra y suma igual', () => {
    const gratis: CatalogoPublico = {
      paquetes: [{ id: 'p0', nombre: 'Cortesía', precio: '0' }],
      servicios: [{ id: 's0', nombre: 'Globos', precio: '0' }],
    }
    const c = cotizar(gratis, { paqueteId: 'p0', cantidades: { s0: 3 } })!
    expect(c.subtotal).toBe(0n)
    expect(c.servicios).toEqual([{ nombre: 'Globos', cantidad: 3, importe: 0n }])
  })

  it('suma en bigint sin perder precisión por encima de 2^53', () => {
    const grande: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Gran paquete', precio: '1' }],
      servicios: [{ id: 's', nombre: 'Gran servicio', precio: '9007199254740993' }], // 2^53 + 1
    }
    const c = cotizar(grande, { paqueteId: 'p', cantidades: { s: 99 } })!
    expect(c.subtotal).toBe(1n + 99n * 9007199254740993n)
    expect(c.subtotal.toString()).toBe('891712726219358308')
  })
})

describe('mensajeCotizacion', () => {
  it('con servicios: el formato del diseño, una línea por renglón', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 2 } })!
    expect(mensajeCotizacion('Salón Jardín', c)).toBe(
      [
        'Hola, quiero cotizar con Salón Jardín:',
        '• Paquete básico — $15,000.00',
        '• 2 × Mesa de dulces — $3,600.00',
        'Subtotal estimado: $18,600.00',
        '¿Me confirman disponibilidad y el precio final?',
      ].join('\n'),
    )
  })

  it('sin servicios: solo el paquete', () => {
    const c = cotizar(catalogo, { paqueteId: 'p2', cantidades: {} })!
    expect(mensajeCotizacion('Salón Jardín', c)).toBe(
      [
        'Hola, quiero cotizar con Salón Jardín:',
        '• Paquete plus — $25,000.00',
        'Subtotal estimado: $25,000.00',
        '¿Me confirman disponibilidad y el precio final?',
      ].join('\n'),
    )
  })

  it('una sola unidad también lleva «1 ×»', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s2: 1 } })!
    expect(mensajeCotizacion('X', c)).toContain('• 1 × Foto cabina — $3,500.00')
  })

  it('precio 0 y cantidad 99 salen con su formato', () => {
    const c = cotizar(
      { paquetes: [{ id: 'p', nombre: 'Cortesía', precio: '0' }], servicios: catalogo.servicios },
      { paqueteId: 'p', cantidades: { s1: 99 } },
    )!
    const m = mensajeCotizacion('X', c)
    expect(m).toContain('• Cortesía — $0.00')
    expect(m).toContain('• 99 × Mesa de dulces — $178,200.00')
    expect(m).toContain('Subtotal estimado: $178,200.00')
  })
})

describe('enlaceCotizacion', () => {
  it('abre wa.me con 52, el teléfono y el texto codificado', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: {} })!
    const href = enlaceCotizacion('6641234567', 'Salón Jardín', c)
    expect(href.startsWith('https://wa.me/526641234567?text=')).toBe(true)
    expect(href).not.toMatch(/[\s\n]/)
    expect(new URL(href).searchParams.get('text')).toBe(mensajeCotizacion('Salón Jardín', c))
  })

  it('acentos, & , # , % y comillas viajan intactos', () => {
    const raro: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Café & Música «VIP» 50% #1 ñandú', precio: '100' }],
      servicios: [{ id: 's', nombre: 'Piñata "estrella" & más', precio: '250' }],
    }
    const c = cotizar(raro, { paqueteId: 'p', cantidades: { s: 2 } })!
    const href = enlaceCotizacion('6641234567', 'Pasteles & Fiestas «Ñ»', c)
    const texto = new URL(href).searchParams.get('text')!
    expect(texto).toBe(mensajeCotizacion('Pasteles & Fiestas «Ñ»', c))
    expect(texto).toContain('Café & Música «VIP» 50% #1 ñandú')
    expect(texto).toContain('2 × Piñata "estrella" & más — $5.00')
  })

  it('una cotización con muchos servicios sigue siendo un enlace razonable', () => {
    const muchos: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Paquete', precio: '100' }],
      servicios: Array.from({ length: 20 }, (_, i) => ({
        id: `s${i}`,
        nombre: `Servicio número ${i} con un nombre bastante largo`,
        precio: '100',
      })),
    }
    const cantidades = Object.fromEntries(muchos.servicios.map((s) => [s.id, 1]))
    const href = enlaceCotizacion('6641234567', 'Salón', cotizar(muchos, { paqueteId: 'p', cantidades })!)
    expect(href.length).toBeLessThan(4000)
  })
})
```

  El valor `'891712726219358308'` sale de `node -e "console.log((1n + 99n*9007199254740993n).toString())"`; si cambias los datos de la prueba, recalcúlalo con esa orden.

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project unit tests/unit/landing-cotizacion.test.ts` → FAIL (módulo inexistente).

- [ ] **Paso 3: implementar**

```ts
// src/modules/landing/domain/cotizacion.ts
import { formatMoney } from '@/lib/money'
import { enlaceWhatsapp } from './whatsapp'

/** Cantidad máxima de un servicio en la cotización (0 equivale a no elegirlo). */
export const CANTIDAD_MAX = 99

/** Un paquete o servicio público: `precio` son centavos como cadena (nunca `number`). */
export type ItemPublico = { id: string; nombre: string; precio: string }
export type CatalogoPublico = { paquetes: ItemPublico[]; servicios: ItemPublico[] }

/** Lo que el visitante eligió: un paquete y la cantidad de cada servicio por su id. */
export type Seleccion = { paqueteId: string | null; cantidades: Record<string, number> }

export type LineaCotizada = { nombre: string; cantidad: number; importe: bigint }
export type Cotizacion = { paquete: LineaCotizada; servicios: LineaCotizada[]; subtotal: bigint }

/** Entero de 0 a `CANTIDAD_MAX`; lo que no es un número finito cuenta como 0. */
export function acotarCantidad(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(CANTIDAD_MAX, Math.max(0, Math.trunc(n)))
}

/**
 * Paquete más Σ(precio × cantidad), todo en `bigint`. Sin paquete elegido (o con un id que no
 * existe) no hay cotización. Un servicio con cantidad 0 o un id desconocido no cuentan.
 */
export function cotizar(catalogo: CatalogoPublico, sel: Seleccion): Cotizacion | null {
  const elegido = catalogo.paquetes.find((p) => p.id === sel.paqueteId)
  if (!elegido) return null
  const paquete: LineaCotizada = {
    nombre: elegido.nombre,
    cantidad: 1,
    importe: BigInt(elegido.precio),
  }
  const servicios = catalogo.servicios.flatMap((s): LineaCotizada[] => {
    const cantidad = acotarCantidad(sel.cantidades[s.id] ?? 0)
    if (cantidad === 0) return []
    return [{ nombre: s.nombre, cantidad, importe: BigInt(s.precio) * BigInt(cantidad) }]
  })
  const subtotal = servicios.reduce((total, l) => total + l.importe, paquete.importe)
  return { paquete, servicios, subtotal }
}

/** Texto del mensaje (diseño §4.4); no usa la plantilla del operador. */
export function mensajeCotizacion(empresa: string, c: Cotizacion): string {
  return [
    `Hola, quiero cotizar con ${empresa}:`,
    `• ${c.paquete.nombre} — ${formatMoney(c.paquete.importe)}`,
    ...c.servicios.map((s) => `• ${s.cantidad} × ${s.nombre} — ${formatMoney(s.importe)}`),
    `Subtotal estimado: ${formatMoney(c.subtotal)}`,
    '¿Me confirman disponibilidad y el precio final?',
  ].join('\n')
}

export function enlaceCotizacion(telefono10: string, empresa: string, c: Cotizacion): string {
  return enlaceWhatsapp(telefono10, mensajeCotizacion(empresa, c))
}
```

- [ ] **Paso 4: verde** — `pnpm exec vitest run --project unit tests/unit/landing-cotizacion.test.ts tests/unit/landing-whatsapp.test.ts` → PASS.

- [ ] **Paso 5:** `pnpm typecheck` y `pnpm exec eslint src/modules/landing/domain tests/unit/landing-cotizacion.test.ts`. Sin commit.

---

## Tarea 5: Lectura pública del catálogo marcado (spec §4.3; PUB-RN-16)

**Requisitos:** PUB-RN-16; D-31 (lectura sin `ctx`); la regla de plan (`areaOn(plan, 'catalog')`).

**Files:**

- Modify: `src/modules/landing/queries.ts` (imports arriba y un método nuevo en `landingQueries`)
- Test: `tests/db/landing-catalogo-publico.test.ts`

**Interfaces — Consumes:** `CatalogoPublico` (T4); `isPublic` (T2); `areaOn`, `currentPlan` de `@/lib/plan`.

**Interfaces — Produces:** `landingQueries.getPublicCatalog(): Promise<CatalogoPublico | null>` — `null` sin el área `catalog` o sin paquetes públicos; si no, `{ paquetes, servicios }` con **solo** `{ id, nombre, precio }` (`precio` = centavos como cadena), `isPublic = true` y `archivedAt = null`, por `name` ascendente. `servicios` puede ser `[]`.

- [ ] **Paso 1: prueba que falla**

```ts
// tests/db/landing-catalogo-publico.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { landingQueries } from '@/modules/landing/queries'
import { truncateAll } from '../helpers/db'

const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

type Extra = { isPublic?: boolean; archivedAt?: Date | null }
const paquete = (name: string, price: bigint, extra: Extra = {}) =>
  prisma.package.create({ data: { name, price, ...extra } })
const servicio = (name: string, price: bigint, extra: Extra = {}) =>
  prisma.service.create({ data: { name, price, ...extra } })

describe('landingQueries.getPublicCatalog', () => {
  beforeEach(async () => {
    active.name = 'max'
    await truncateAll()
  })

  it('por omisión nada es público: null', async () => {
    await paquete('Paquete A', 1500000n)
    await servicio('Mesa de dulces', 180000n)
    expect(await landingQueries.getPublicCatalog()).toBeNull()
  })

  it('devuelve solo lo marcado, con id, nombre y precio como cadena, por nombre', async () => {
    const b = await paquete('Paquete B', 2500000n, { isPublic: true })
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    await paquete('Paquete oculto', 900000n)
    const s = await servicio('Mesa de dulces', 180000n, { isPublic: true })
    await servicio('Servicio oculto', 50000n)

    const r = await landingQueries.getPublicCatalog()
    expect(r).toEqual({
      paquetes: [
        { id: a.id, nombre: 'Paquete A', precio: '1500000' },
        { id: b.id, nombre: 'Paquete B', precio: '2500000' },
      ],
      servicios: [{ id: s.id, nombre: 'Mesa de dulces', precio: '180000' }],
    })
  })

  it('solo salen id, nombre y precio: ni fechas, ni la marca, ni archivedAt', async () => {
    await paquete('Paquete A', 1500000n, { isPublic: true })
    await servicio('Mesa de dulces', 180000n, { isPublic: true })
    const r = (await landingQueries.getPublicCatalog())!
    for (const item of [...r.paquetes, ...r.servicios])
      expect(Object.keys(item).sort()).toEqual(['id', 'nombre', 'precio'])
    const json = JSON.stringify(r)
    for (const prohibido of ['createdAt', 'updatedAt', 'archivedAt', 'isPublic', 'is_public'])
      expect(json).not.toContain(prohibido)
  })

  it('un archivado con la marca no sale; desarchivarlo lo devuelve con la marca que tenía', async () => {
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    const b = await paquete('Paquete B', 2500000n, { isPublic: true, archivedAt: new Date() })
    const s = await servicio('Mesa de dulces', 180000n, { isPublic: true, archivedAt: new Date() })
    let r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes.map((p) => p.id)).toEqual([a.id])
    expect(r.servicios).toEqual([])

    await prisma.package.update({ where: { id: b.id }, data: { archivedAt: null } })
    await prisma.service.update({ where: { id: s.id }, data: { archivedAt: null } })
    r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes.map((p) => p.id)).toEqual([a.id, b.id])
    expect(r.servicios.map((x) => x.id)).toEqual([s.id])
  })

  it('servicios públicos sin ningún paquete público: null (no hay bloque)', async () => {
    await paquete('Paquete A', 1500000n)
    await servicio('Mesa de dulces', 180000n, { isPublic: true })
    expect(await landingQueries.getPublicCatalog()).toBeNull()
  })

  it('un paquete público sin servicios públicos: solo el paquete', async () => {
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    await servicio('Mesa de dulces', 180000n)
    expect(await landingQueries.getPublicCatalog()).toEqual({
      paquetes: [{ id: a.id, nombre: 'Paquete A', precio: '1500000' }],
      servicios: [],
    })
  })

  it('el precio 0 y los importes grandes viajan exactos', async () => {
    await paquete('Cortesía', 0n, { isPublic: true })
    await servicio('Gran servicio', 10n ** 13n, { isPublic: true })
    const r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes[0]!.precio).toBe('0')
    expect(r.servicios[0]!.precio).toBe('10000000000000')
  })

  it('la regla de plan: Starter no tiene catálogo, Plus y Max sí', async () => {
    await paquete('Paquete A', 1500000n, { isPublic: true })
    active.name = 'starter'
    expect(await landingQueries.getPublicCatalog()).toBeNull()
    active.name = 'plus'
    expect((await landingQueries.getPublicCatalog())?.paquetes).toHaveLength(1)
    active.name = 'max'
    expect((await landingQueries.getPublicCatalog())?.paquetes).toHaveLength(1)
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project db tests/db/landing-catalogo-publico.test.ts` → FAIL (`getPublicCatalog is not a function`).

- [ ] **Paso 3: implementar.** En `src/modules/landing/queries.ts`:

  Agrega a los imports de arriba:

```ts
import { areaOn, currentPlan } from '@/lib/plan'
import type { CatalogoPublico } from './domain/cotizacion'
```

  Y dentro de `landingQueries`, después de `hasPublished` y antes de `status`, agrega:

```ts
  /**
   * D-31 (cotización rápida): lectura pública sin ctx. Solo paquetes y servicios que el Propietario
   * marcó como públicos y que no están archivados, y de cada uno solo `id`, nombre y precio (en
   * centavos, como cadena). Sin el área de catálogo (Starter) o sin ningún paquete público, `null`:
   * el bloque no se pinta.
   */
  async getPublicCatalog(): Promise<CatalogoPublico | null> {
    if (!areaOn(currentPlan().name, 'catalog')) return null
    const where = { isPublic: true, archivedAt: null }
    const select = { id: true, name: true, price: true } as const
    const orderBy = { name: 'asc' } as const
    const [paquetes, servicios] = await Promise.all([
      prisma.package.findMany({ where, select, orderBy }),
      prisma.service.findMany({ where, select, orderBy }),
    ])
    if (paquetes.length === 0) return null
    const item = (r: { id: string; name: string; price: bigint }) => ({
      id: r.id,
      nombre: r.name,
      precio: r.price.toString(),
    })
    return { paquetes: paquetes.map(item), servicios: servicios.map(item) }
  },
```

- [ ] **Paso 4: verde** — `pnpm exec vitest run --project db tests/db/landing-catalogo-publico.test.ts tests/db/landing-load.test.ts tests/db/landing-module.test.ts` → PASS.

- [ ] **Paso 5:** `pnpm typecheck` y `pnpm exec eslint src/modules/landing tests/db/landing-catalogo-publico.test.ts`. Sin commit.

---

## Tarea 6: Interruptor en Configuración → Catálogo (spec §4.5; CFG-RN-22)

**Requisitos:** CFG-RN-22, D-25 (etiqueta visible, táctil ≥ 44 px, éxito solo tras confirmar el servidor), `docs/tecnica/ui-patterns.md` («Aviso y confirmación»: `useToast()` y `withToast()`).

**Files:**

- Modify: `src/app/(app)/(v0)/configuracion/catalogo/actions.ts`
- Create: `src/app/(app)/(v0)/configuracion/catalogo/public-toggle.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/catalogo/page.tsx`
- Test: `tests/db/catalog-public-action.test.ts`

**Interfaces — Consumes:** `catalogService.setPackagePublic` / `setServicePublic` (T3); `isPublic` en las filas de `catalogQueries.listPackages` / `listServices` (T2; las lecturas devuelven la fila entera).

**Interfaces — Produces:** `setCatalogItemPublicAction(_prev: Result<{ isPublic: boolean }> | null, fd: FormData): Promise<Result<{ isPublic: boolean }>>` (campos `kind` = `package|service`, `id`, `isPublic` = `'true'|'false'`); `<PublicToggle kind id name isPublic />`.

- [ ] **Paso 1: prueba de la acción que falla**

```ts
// tests/db/catalog-public-action.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setCatalogItemPublicAction } from '@/app/(app)/(v0)/configuracion/catalogo/actions'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => {
    if (!session.ctx) throw new Error('sin sesión de prueba')
    return session.ctx
  },
}))
const revalidatePath = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath }))

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe('setCatalogItemPublicAction', () => {
  beforeEach(async () => {
    session.ctx = owner
    revalidatePath.mockClear()
    await truncateAll()
  })

  it('el Propietario enciende y apaga un paquete y se refresca la lista', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete', price: '100.00' })
    const on = await setCatalogItemPublicAction(null, form({ kind: 'package', id, isPublic: 'true' }))
    expect(on).toEqual({ ok: true, data: { isPublic: true } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    expect(revalidatePath).toHaveBeenCalledWith('/configuracion/catalogo')

    const off = await setCatalogItemPublicAction(null, form({ kind: 'package', id, isPublic: 'false' }))
    expect(off).toEqual({ ok: true, data: { isPublic: false } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
  })

  it('un servicio también; cualquier valor que no sea «true» apaga', async () => {
    const { id } = await catalogService.createService(owner, { name: 'Mesa', price: '100.00' })
    await setCatalogItemPublicAction(null, form({ kind: 'service', id, isPublic: 'true' }))
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    const r = await setCatalogItemPublicAction(null, form({ kind: 'service', id, isPublic: 'quizá' }))
    expect(r).toEqual({ ok: true, data: { isPublic: false } })
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
  })

  it('el Vendedor recibe FORBIDDEN y nada cambia ni se refresca', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete', price: '100.00' })
    session.ctx = seller
    const r = await setCatalogItemPublicAction(null, form({ kind: 'package', id, isPublic: 'true' }))
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('un id que no existe responde NOT_FOUND', async () => {
    const r = await setCatalogItemPublicAction(
      null,
      form({ kind: 'package', id: 'no-existe', isPublic: 'true' }),
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project db tests/db/catalog-public-action.test.ts` → FAIL (la acción no está exportada).

- [ ] **Paso 3: la acción.** En `src/app/(app)/(v0)/configuracion/catalogo/actions.ts`, al final del archivo:

```ts
export async function setCatalogItemPublicAction(
  _prev: Result<{ isPublic: boolean }> | null,
  fd: FormData,
): Promise<Result<{ isPublic: boolean }>> {
  try {
    const ctx = await requireCtx()
    const kind = kindOf(fd)
    const id = String(fd.get('id') ?? '')
    const isPublic = fd.get('isPublic') === 'true'
    if (kind === 'package') await catalogService.setPackagePublic(ctx, id, isPublic)
    else await catalogService.setServicePublic(ctx, id, isPublic)
    revalidatePath(PATH)
    return ok({ isPublic })
  } catch (e) {
    return formError(e)
  }
}
```

  (`ok`, `Result`, `requireCtx`, `catalogService`, `formError`, `revalidatePath`, `PATH` y `kindOf` ya existen en el archivo.)

- [ ] **Paso 4: verde de la acción** — `pnpm exec vitest run --project db tests/db/catalog-public-action.test.ts` → PASS.

- [ ] **Paso 5: el interruptor.** Crea `src/app/(app)/(v0)/configuracion/catalogo/public-toggle.tsx`. Es un `<button role="switch">` dentro de un formulario: no cambia de aspecto por su cuenta, sino cuando el servidor confirma y la lista se vuelve a leer (`revalidatePath`). Mientras envía queda deshabilitado con `aria-busy`.

```tsx
'use client'

import { useActionState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { setCatalogItemPublicAction } from './actions'

type Kind = 'package' | 'service'

/**
 * «Mostrar en la página pública» (CFG-RN-22). Lo que se pinta es `isPublic`, que viene del
 * servidor: el cambio se ve cuando el servidor lo confirmó y la lista se recargó, nunca antes.
 * Etiqueta y estado («Sí» / «No») van en texto, además del color; el toque mide al menos 44 px.
 */
export function PublicToggle({
  kind,
  id,
  name,
  isPublic,
}: {
  kind: Kind
  id: string
  name: string
  isPublic: boolean
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(setCatalogItemPublicAction, toast, (result) =>
      result.ok
        ? result.data.isPublic
          ? 'Se muestra en la página pública'
          : 'Ya no se muestra en la página pública'
        : null,
    ),
    null,
  )
  const hintId = `${kind}-${id}-publico-ayuda`
  return (
    <form onSubmit={submitWithoutReset(action)} className="grid gap-1">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="isPublic" value={String(!isPublic)} />
      <button
        type="submit"
        role="switch"
        aria-checked={isPublic}
        aria-busy={pending || undefined}
        aria-label={`Mostrar en la página pública: ${name}`}
        aria-describedby={hintId}
        disabled={pending}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control text-left disabled:opacity-60"
      >
        <span className="text-sm font-medium">Mostrar en la página pública</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-sm text-muted-foreground">{isPublic ? 'Sí' : 'No'}</span>
          <span
            aria-hidden="true"
            className={cn(
              'relative inline-block h-7 w-12 rounded-full border-[1.5px] transition-colors motion-reduce:transition-none',
              isPublic ? 'border-primary bg-primary' : 'border-border-control bg-muted',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 left-0.5 size-5 rounded-full shadow-sm ring-1 ring-foreground/20 transition-transform motion-reduce:transition-none',
                isPublic ? 'translate-x-5 bg-primary-foreground' : 'bg-card',
              )}
            />
          </span>
        </span>
      </button>
      <p id={hintId} className="text-sm text-muted-foreground">
        Los visitantes de tu página verán este nombre y precio.
      </p>
      <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
    </form>
  )
}
```

- [ ] **Paso 6: la pantalla.** En `src/app/(app)/(v0)/configuracion/catalogo/page.tsx`:

  1. Agrega el import junto al de `CatalogItemActions`: `import { PublicToggle } from './public-toggle'`.
  2. En `CatalogSettings`, sustituye los dos `actions:` para que lleven el interruptor **encima** de «Editar / Archivar» (el `<li>` es una cuadrícula: un fragmento pone dos filas):

```tsx
              actions: (
                <>
                  <PublicToggle kind="package" id={p.id} name={p.name} isPublic={p.isPublic} />
                  <CatalogItemActions kind="package" id={p.id} name={p.name} price={p.price} />
                </>
              ),
```

```tsx
              actions: (
                <>
                  <PublicToggle kind="service" id={s.id} name={s.name} isPublic={s.isPublic} />
                  <CatalogItemActions kind="service" id={s.id} name={s.name} price={s.price} />
                </>
              ),
```

- [ ] **Paso 7: verificar.**

```bash
pnpm typecheck
pnpm exec eslint "src/app/(app)/(v0)/configuracion/catalogo" tests/db/catalog-public-action.test.ts
pnpm exec vitest run --project db tests/db/catalog-public-action.test.ts tests/db/catalog.test.ts
```

  Esperado: sin errores y PASS. La revisión del interruptor en pantalla (incluido su aspecto a 390 y 1280 px) se hace en la Tarea 8. Sin commit.

---

## Tarea 7: Componente «Arma tu cotización» y su montaje (spec §4.4; D-4, D-5)

**Requisitos:** PUB-RN-16 a PUB-RN-19; D-25 y CA-25; PUB-RN-10 (sin rastro); casos límite del spec §6.

**Files:**

- Create: `src/components/landing/cotizador.tsx`
- Modify: `src/components/landing/landing-page.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/unit/landing-cotizador.test.ts`

**Interfaces — Consumes:** de T4 `CatalogoPublico`, `Seleccion`, `cotizar`, `enlaceCotizacion`, `acotarCantidad`, `CANTIDAD_MAX`; de T5 `landingQueries.getPublicCatalog()`; de la página `banda`, `contenedor`, `Encabezado`, `botonPrimario`, `botonContorno`, `externo`, `WhatsAppIcono` (`./estilo`), `Amount` (`@/components/ui/amount`).

**Interfaces — Produces:**

- `Cotizador(props: { catalogo: CatalogoPublico; empresa: string; whatsapp: string | null; alterna?: boolean; inicial?: Seleccion }): JSX.Element`. `inicial` es el estado de arranque (la página no lo pasa; sirve a las pruebas). `whatsapp` es el teléfono de 10 dígitos o `null` (sin él no se pinta el botón y el subtotal sigue funcionando).
- `LandingPage` gana la prop opcional `cotizacion?: CatalogoPublico | null`.

- [ ] **Paso 1: prueba que falla** (HTML estático del estado inicial y del estado con selección; la interacción real la cubre el E2E de la Tarea 8):

```ts
// tests/unit/landing-cotizador.test.ts
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Cotizador } from '@/components/landing/cotizador'
import type { CatalogoPublico, Seleccion } from '@/modules/landing/domain/cotizacion'

const catalogo: CatalogoPublico = {
  paquetes: [
    { id: 'p1', nombre: 'Paquete básico', precio: '1500000' },
    { id: 'p2', nombre: 'Paquete plus', precio: '2500000' },
  ],
  servicios: [{ id: 's1', nombre: 'Mesa de dulces', precio: '180000' }],
}
const LEYENDA =
  'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.'

const html = (
  over: { catalogo?: CatalogoPublico; whatsapp?: string | null; inicial?: Seleccion } = {},
) =>
  renderToStaticMarkup(
    createElement(Cotizador, {
      catalogo: over.catalogo ?? catalogo,
      empresa: 'Salón Jardín',
      whatsapp: over.whatsapp === undefined ? '6641234567' : over.whatsapp,
      ...(over.inicial ? { inicial: over.inicial } : {}),
    }),
  )

describe('Cotizador', () => {
  it('sin paquete elegido: lista los paquetes, no hay subtotal, servicios ni botón', () => {
    const h = html()
    expect(h).toContain('Arma tu cotización')
    expect(h).toContain('Paquete básico')
    expect(h).toContain('Paquete plus')
    expect(h).toContain('Elige un paquete para ver tu subtotal.')
    expect(h).toContain(LEYENDA)
    expect(h).not.toContain('Subtotal estimado')
    expect(h).not.toContain('Mesa de dulces')
    expect(h).not.toContain('Cantidad de')
    expect(h).not.toContain('wa.me')
  })

  it('con paquete elegido: subtotal, servicios con cantidad y el botón de WhatsApp', () => {
    const h = html({ inicial: { paqueteId: 'p1', cantidades: { s1: 2 } } })
    expect(h).toContain('Subtotal estimado')
    expect(h).toContain('$18,600.00')
    expect(h).toContain('Mesa de dulces')
    expect(h).toContain('Cantidad de Mesa de dulces')
    expect(h).toContain('Cotizar por WhatsApp')
    const href = /href="(https:\/\/wa\.me\/526641234567\?text=[^"]+)"/.exec(h)?.[1]
    expect(href).toBeTruthy()
    const texto = new URL(href!).searchParams.get('text')!
    expect(texto).toContain('Hola, quiero cotizar con Salón Jardín:')
    expect(texto).toContain('• Paquete básico — $15,000.00')
    expect(texto).toContain('• 2 × Mesa de dulces — $3,600.00')
    expect(texto).toContain('Subtotal estimado: $18,600.00')
  })

  it('sin WhatsApp no se pinta el botón y el subtotal sigue', () => {
    const h = html({ whatsapp: null, inicial: { paqueteId: 'p2', cantidades: {} } })
    expect(h).toContain('$25,000.00')
    expect(h).not.toContain('wa.me')
    expect(h).not.toContain('Cotizar por WhatsApp')
  })

  it('paquete público sin servicios públicos: solo el paquete, sin sección de servicios', () => {
    const h = html({
      catalogo: { paquetes: catalogo.paquetes, servicios: [] },
      inicial: { paqueteId: 'p1', cantidades: {} },
    })
    expect(h).toContain('$15,000.00')
    expect(h).not.toContain('Cantidad de')
    expect(h).not.toContain('Servicios extra')
  })

  it('el nombre muy largo se parte; no hay estado guardado en el navegador', () => {
    const largo = 'A'.repeat(120)
    const h = html({
      catalogo: { paquetes: [{ id: 'p', nombre: largo, precio: '100' }], servicios: [] },
    })
    expect(h).toContain(largo)
    expect(h).toContain('[overflow-wrap:anywhere]')
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project unit tests/unit/landing-cotizador.test.ts` → FAIL (módulo inexistente).

- [ ] **Paso 3: el componente.** Crea `src/components/landing/cotizador.tsx`. Los paquetes son radios nativos (selección única, foco y teclado gratis); cada servicio tiene un par de botones «−» / «+» de 44 px con la etiqueta «Cantidad» visible además del número. La selección vive solo en `useState`.

```tsx
'use client'

import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Amount } from '@/components/ui/amount'
import {
  acotarCantidad,
  CANTIDAD_MAX,
  cotizar,
  enlaceCotizacion,
  type CatalogoPublico,
  type Seleccion,
} from '@/modules/landing/domain/cotizacion'
import { cn } from 'cn'
import {
  banda,
  botonContorno,
  botonPrimario,
  contenedor,
  Encabezado,
  externo,
  WhatsAppIcono,
} from './estilo'

const LEYENDA =
  'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.'

const paso =
  'inline-grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-border-control bg-transparent text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-5'

const tarjeta = 'rounded-card bg-(--tarjeta) ring-1 ring-foreground/10'

/**
 * PUB-RN-16 a PUB-RN-19: el visitante elige un paquete y servicios con cantidad y ve un subtotal
 * estimado. Todo ocurre en memoria de React: sin `fetch`, sin cookies, sin `localStorage`; recargar
 * la página deja el bloque en blanco. Sin paquete no hay subtotal, servicios ni botón de WhatsApp.
 */
export function Cotizador({
  catalogo,
  empresa,
  whatsapp,
  alterna,
  inicial,
}: {
  catalogo: CatalogoPublico
  empresa: string
  /** Teléfono de 10 dígitos; sin él no se pinta el botón. */
  whatsapp: string | null
  alterna?: boolean
  /** Estado de arranque (pruebas); la página no lo pasa. */
  inicial?: Seleccion
}) {
  const [paqueteId, setPaqueteId] = useState<string | null>(inicial?.paqueteId ?? null)
  const [cantidades, setCantidades] = useState<Record<string, number>>(inicial?.cantidades ?? {})

  const cot = cotizar(catalogo, { paqueteId, cantidades })
  const hayAlgo = paqueteId !== null || Object.values(cantidades).some((n) => n > 0)

  function cambiar(id: string, delta: number) {
    setCantidades((prev) => ({ ...prev, [id]: acotarCantidad((prev[id] ?? 0) + delta) }))
  }
  function reiniciar() {
    setPaqueteId(null)
    setCantidades({})
  }

  return (
    <section id="cotizacion" aria-labelledby="cotizacion-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="cotizacion-titulo" titulo="Arma tu cotización">
          Elige un paquete y, si quieres, servicios extra. Verás un subtotal estimado al instante.
        </Encabezado>
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="grid gap-8">
            <fieldset className="grid gap-3">
              <legend className="mb-1 text-lg font-semibold">1. Elige un paquete</legend>
              <ul className="grid gap-3">
                {catalogo.paquetes.map((p) => (
                  <li key={p.id}>
                    <label
                      className={cn(
                        tarjeta,
                        'flex min-h-11 cursor-pointer items-start justify-between gap-3 p-4 has-checked:ring-2 has-checked:ring-primary-on-page has-focus-visible:outline-3 has-focus-visible:outline-primary-on-page',
                      )}
                    >
                      <span className="flex min-w-0 items-start gap-3">
                        <input
                          type="radio"
                          name="cotizacion-paquete"
                          value={p.id}
                          checked={paqueteId === p.id}
                          onChange={() => setPaqueteId(p.id)}
                          className="mt-0.5 size-5 shrink-0"
                        />
                        <span className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
                      </span>
                      <Amount value={p.precio} className="shrink-0 font-semibold" />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>

            {cot && catalogo.servicios.length > 0 ? (
              <fieldset className="grid gap-3">
                <legend className="mb-1 text-lg font-semibold">2. Servicios extra (opcional)</legend>
                <ul className="grid gap-3">
                  {catalogo.servicios.map((s) => {
                    const cantidad = acotarCantidad(cantidades[s.id] ?? 0)
                    return (
                      <li
                        key={s.id}
                        className={cn(
                          tarjeta,
                          'flex flex-wrap items-center justify-between gap-3 p-4',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold [overflow-wrap:anywhere]">{s.nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            <Amount value={s.precio} tone="muted" /> cada uno
                          </p>
                        </div>
                        <div
                          role="group"
                          aria-label={`Cantidad de ${s.nombre}`}
                          className="flex items-center gap-2"
                        >
                          <button
                            type="button"
                            aria-label={`Quitar uno: ${s.nombre}`}
                            disabled={cantidad === 0}
                            onClick={() => cambiar(s.id, -1)}
                            className={paso}
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <span className="min-w-16 text-center">
                            <span className="block text-xs text-muted-foreground">Cantidad</span>
                            <span className="block text-lg font-semibold tabular-nums">
                              {cantidad}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Agregar uno: ${s.nombre}`}
                            disabled={cantidad >= CANTIDAD_MAX}
                            onClick={() => cambiar(s.id, 1)}
                            className={paso}
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            ) : null}
          </div>

          <aside
            aria-labelledby="cotizacion-resumen"
            className={cn(tarjeta, 'p-6 lg:sticky lg:top-24')}
          >
            <h3 id="cotizacion-resumen" className="text-lg font-semibold">
              Tu cotización
            </h3>
            {cot ? (
              <>
                <ul className="mt-4 grid gap-2 text-sm">
                  <li className="flex items-start justify-between gap-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{cot.paquete.nombre}</span>
                    <Amount value={cot.paquete.importe} className="shrink-0" />
                  </li>
                  {cot.servicios.map((s, i) => (
                    <li key={`${i}-${s.nombre}`} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {s.cantidad} × {s.nombre}
                      </span>
                      <Amount value={s.importe} className="shrink-0" />
                    </li>
                  ))}
                </ul>
                <p role="status" className="mt-5 border-t border-border-control pt-4">
                  <span className="block text-sm text-muted-foreground">Subtotal estimado</span>
                  <Amount
                    value={cot.subtotal}
                    className="block text-3xl font-semibold tracking-tight"
                  />
                </p>
              </>
            ) : (
              <p className="mt-4 text-base text-muted-foreground">
                Elige un paquete para ver tu subtotal.
              </p>
            )}
            <p className="mt-4 text-sm text-pretty text-muted-foreground">{LEYENDA}</p>
            {cot && whatsapp ? (
              <a
                href={enlaceCotizacion(whatsapp, empresa, cot)}
                {...externo}
                className={cn(botonPrimario, 'mt-5 w-full')}
              >
                <WhatsAppIcono />
                Cotizar por WhatsApp
              </a>
            ) : null}
            <button
              type="button"
              onClick={reiniciar}
              disabled={!hayAlgo}
              className={cn(botonContorno, 'mt-3 w-full disabled:cursor-not-allowed disabled:opacity-50')}
            >
              Empezar de nuevo
            </button>
          </aside>
        </div>
      </div>
    </section>
  )
}
```

  Verifica al escribirlo: `Amount` acepta `string | bigint`, así que `cot.subtotal` (bigint) y `p.precio` (cadena) valen. Si `has-checked:` o `has-focus-visible:` no existen en la versión de Tailwind del repo (comprueba con `pnpm build` y mirando el CSS), usa las formas `has-[:checked]:` y `has-[:focus-visible]:`.

- [ ] **Paso 4: verde del componente** — `pnpm exec vitest run --project unit tests/unit/landing-cotizador.test.ts tests/unit/landing-cotizacion.test.ts` → PASS.

- [ ] **Paso 5: montaje en la página.** En `src/components/landing/landing-page.tsx`:

  1. Imports: `import type { CatalogoPublico } from '@/modules/landing/domain/cotizacion'` junto a los otros de `@/modules`, y `import { Cotizador } from './cotizador'` en orden alfabético entre `./consulta` y `./espacios`.
  2. Firma de `LandingPage`: agrega la prop `cotizacion` al destructuring y al tipo:

```tsx
  siteUrl,
  cotizacion,
}: {
  pub: LandingPublica
  conSesion: boolean
  logoSrc: string | null
  timeZone: string
  siteUrl: string
  /** Catálogo marcado como público (PUB-RN-16); `null` o sin paquetes, el bloque no se pinta. */
  cotizacion?: CatalogoPublico | null
}) {
```

  3. Debajo de `const hayAmenidades = …`, agrega `const catalogo = cotizacion && cotizacion.paquetes.length > 0 ? cotizacion : null`, y en el arreglo `secciones` agrega, **justo después** de `hayPaquetes && 'paquetes',`, la línea `catalogo && 'cotizacion',` (para que las bandas sigan alternando bien). Cambia el tipo del filtro si hace falta: `.filter((s): s is string => !!s)` ya lo cubre.
  4. En el JSX, **justo después** del bloque `{hayPaquetes ? ( <Paquetes … /> ) : null}` agrega:

```tsx
        {catalogo ? (
          <Cotizador
            catalogo={catalogo}
            empresa={company.name}
            whatsapp={c.whatsapp}
            alterna={alterna('cotizacion')}
          />
        ) : null}
```

  `c.whatsapp` es siempre una cadena de 10 dígitos en el contenido guardado (`landingStoredSchema`), así que el botón se pinta siempre que hay paquete elegido; la prop `null` existe por el caso del spec §4.4 y para las pruebas.

  Busca otros usos: `git grep -n "<LandingPage"` (hoy solo `src/app/page.tsx`); la prop es opcional, así que ninguno se rompe.

  6. En `src/app/page.tsx`, lee el catálogo con la página y pásalo:

```tsx
  const [jar, company, logoSrc, cotizacion] = await Promise.all([
    cookies(),
    // Ya la lee el layout raíz (misma `cache` por petición): solo se usa la zona para «hoy».
    settingsQueries.getCompany(),
    logoDataUrl(pub.company.logoPath),
    // PUB-RN-16: solo lo que el Propietario marcó como público (o null).
    landingQueries.getPublicCatalog(),
  ])
```

  y en el JSX de `<LandingPage … />` agrega `cotizacion={cotizacion}`.

- [ ] **Paso 6: verificar.**

```bash
pnpm typecheck
pnpm exec eslint src/components/landing src/app/page.tsx tests/unit/landing-cotizador.test.ts
pnpm test
```

  Esperado: sin errores y todo `pnpm test` en verde. La revisión renderizada y la interacción real se hacen en la Tarea 8. Sin commit.

---

## Tarea 8: E2E, revisión renderizada, puertas y el commit único (spec §7; D-25, CA-25)

**Requisitos:** spec §7 (E2E y revisión renderizada a 390×844 y 1280×800: carga, vacío, contenido extenso y subtotal grande; respeta los colores del salón); D-25 y CA-25; PUB-RN-16 a PUB-RN-19; CFG-RN-22.

**Files:**

- Create: `tests/e2e/cotizacion-publica.spec.ts`
- (Solo si la revisión encuentra fallas) los archivos de T6 y T7.

**Interfaces — Consumes:** `test`, `expect` de `./helpers` (sesión del Propietario por worker); `sembrarSalonLanding` de `./landing-setup`; `withPgClient` de `../helpers/db`; el servidor Max en `127.0.0.1:3100` (`baseURL`) y el Starter en `127.0.0.1:3101` (`playwright.config.ts`); `process.env.E2E_LANDING_DIR` y `process.env.E2E_LANDING_OCUPADO` (los deja `global-setup.ts`).

- [ ] **Paso 1: la prueba E2E.** Cubre: el Propietario enciende dos paquetes y un servicio; en `/` aparece el bloque; el subtotal cambia al elegir; el enlace de WhatsApp lleva la selección; sin red al cotizar; con la marca apagada no aparece; Starter no lo pinta; un archivado y los no marcados no llegan al HTML.

```ts
// tests/e2e/cotizacion-publica.spec.ts
import { execSync } from 'node:child_process'
import { withPgClient } from '../helpers/db'
import { expect, test } from './helpers'
import { sembrarSalonLanding } from './landing-setup'

const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' }
const cli = (args: string) =>
  execSync(`node --import tsx src/cli/index.ts ${args}`, { stdio: 'pipe', env })

const STARTER = 'http://127.0.0.1:3101'
const PAQ_A = 'Cotiza Paquete A' // $15,000.00
const PAQ_B = 'Cotiza Paquete B' // $25,000.00
const PAQ_OCULTO = 'Cotiza Paquete Oculto'
const SRV_DULCES = 'Cotiza Servicio Dulces' // $1,800.00
const SRV_OCULTO = 'Cotiza Servicio Oculto'
const TITULO = 'Arma tu cotización'

const VISTAS = [
  { nombre: '390', uso: { viewport: { width: 390, height: 844 } } },
  {
    nombre: '1280',
    uso: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
  },
] as const

async function sembrarCatalogo(): Promise<void> {
  await withPgClient(async (c) => {
    await borrarCatalogo()
    for (const [nombre, centavos] of [
      [PAQ_A, 1500000],
      [PAQ_B, 2500000],
      [PAQ_OCULTO, 900000],
    ] as const)
      await c.query(
        `INSERT INTO packages (id, name, price, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2, now(), now())`,
        [nombre, centavos],
      )
    for (const [nombre, centavos] of [
      [SRV_DULCES, 180000],
      [SRV_OCULTO, 50000],
    ] as const)
      await c.query(
        `INSERT INTO services (id, name, price, created_at, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2, now(), now())`,
        [nombre, centavos],
      )
  })
}

async function borrarCatalogo(): Promise<void> {
  await withPgClient(async (c) => {
    await c.query(`DELETE FROM packages WHERE name LIKE 'Cotiza %'`)
    await c.query(`DELETE FROM services WHERE name LIKE 'Cotiza %'`)
  })
}

/** Deja la marca de los ítems del e2e: `publicos` encendidos, el resto apagados, y ninguno archivado. */
async function marcar(publicos: string[]): Promise<void> {
  await withPgClient(async (c) => {
    for (const tabla of ['packages', 'services'])
      await c.query(
        `UPDATE ${tabla} SET is_public = (name = ANY($1)), archived_at = NULL WHERE name LIKE 'Cotiza %'`,
        [publicos],
      )
  })
}

test.describe('cotización rápida en la página pública', () => {
  let limpiar: (() => Promise<void>) | undefined

  test.beforeAll(async () => {
    ;({ limpiar } = await sembrarSalonLanding(process.env.E2E_LANDING_OCUPADO!))
    cli(`landing load --dir ${process.env.E2E_LANDING_DIR} --apply --operator e2e`)
    await sembrarCatalogo()
  })

  // Ninguna otra suite debe ver la landing en `/`, el segundo salón ni este catálogo.
  test.afterAll(async () => {
    try {
      cli('landing unpublish --operator e2e')
    } finally {
      await limpiar?.()
      await borrarCatalogo()
    }
  })

  for (const vista of VISTAS) {
    test.describe(`a ${vista.nombre} px`, () => {
      test.use(vista.uso)

      test('el Propietario marca dos paquetes y un servicio; el visitante cotiza sin red', async ({
        page,
      }) => {
        test.setTimeout(120_000) // sube y baja la cantidad hasta los topes (200 toques)
        await marcar([])

        // --- Propietario: los interruptores (aviso y estado solo tras confirmar el servidor) ---
        await page.goto('/configuracion/catalogo')
        for (const nombre of [PAQ_A, PAQ_B, SRV_DULCES]) {
          const interruptor = page.getByRole('switch', {
            name: `Mostrar en la página pública: ${nombre}`,
            exact: true,
          })
          await expect(interruptor).toHaveAttribute('aria-checked', 'false')
          await interruptor.click()
          await expect(
            page.getByRole('status').filter({ hasText: 'Se muestra en la página pública' }),
          ).toBeVisible()
          await expect(interruptor).toHaveAttribute('aria-checked', 'true')
        }
        for (const nombre of [PAQ_OCULTO, SRV_OCULTO])
          await expect(
            page.getByRole('switch', {
              name: `Mostrar en la página pública: ${nombre}`,
              exact: true,
            }),
          ).toHaveAttribute('aria-checked', 'false')
        const auditadas = await withPgClient(async (c) => {
          const r = await c.query<{ action: string }>(
            `SELECT action FROM audit_log WHERE action LIKE '%.publish' ORDER BY at DESC LIMIT 3`,
          )
          return r.rows.map((x) => x.action).sort()
        })
        expect(auditadas).toEqual(['package.publish', 'package.publish', 'service.publish'])

        // --- Visitante: sin sesión, en la misma ventana ---
        await page.context().clearCookies()
        await page.goto('/')
        const bloque = page.getByRole('region', { name: TITULO })
        await expect(bloque).toBeVisible()
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_A) })).toBeVisible()
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_B) })).toBeVisible()
        await expect(bloque.getByText(PAQ_OCULTO)).toHaveCount(0)
        await expect(bloque.getByText(SRV_OCULTO)).toHaveCount(0)
        // Sin paquete: ni servicios, ni subtotal, ni botón de WhatsApp.
        await expect(bloque.getByText('Elige un paquete para ver tu subtotal.')).toBeVisible()
        await expect(bloque.getByRole('group', { name: /Cantidad de/ })).toHaveCount(0)
        await expect(bloque.getByRole('status')).toHaveCount(0)
        await expect(bloque.getByRole('link', { name: /Cotizar por WhatsApp/ })).toHaveCount(0)
        await expect(
          bloque.getByText(
            'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.',
          ),
        ).toBeVisible()

        // Cotizar no hace ninguna petición de red (se ignoran las cargas RSC de enlaces de Next).
        await page.waitForLoadState('networkidle')
        const peticiones: string[] = []
        page.on('request', (r) => {
          if (!r.url().includes('_rsc=')) peticiones.push(`${r.method()} ${r.url()}`)
        })

        await bloque.getByRole('radio', { name: new RegExp(PAQ_A) }).check()
        await expect(bloque.getByRole('status')).toContainText('$15,000.00')
        const mas = bloque.getByRole('button', { name: `Agregar uno: ${SRV_DULCES}` })
        await mas.click()
        await mas.click()
        await expect(bloque.getByRole('status')).toContainText('$18,600.00')

        const enlace = bloque.getByRole('link', { name: /Cotizar por WhatsApp/ })
        const href = (await enlace.getAttribute('href'))!
        expect(href).toMatch(/^https:\/\/wa\.me\/52\d{10}\?text=/)
        const texto = new URL(href).searchParams.get('text')!
        expect(texto).toContain(`• ${PAQ_A} — $15,000.00`)
        expect(texto).toContain(`• 2 × ${SRV_DULCES} — $3,600.00`)
        expect(texto).toContain('Subtotal estimado: $18,600.00')

        // El tope de 99 y el 0 apagan sus botones.
        const menos = bloque.getByRole('button', { name: `Quitar uno: ${SRV_DULCES}` })
        for (let i = 0; i < 97; i += 1) await mas.click()
        await expect(mas).toBeDisabled()
        await expect(bloque.getByRole('status')).toContainText('$193,200.00')
        for (let i = 0; i < 99; i += 1) await menos.click()
        await expect(menos).toBeDisabled()
        await expect(bloque.getByRole('status')).toContainText('$15,000.00')

        // «Empezar de nuevo» deja el bloque en blanco; recargar también.
        await bloque.getByRole('button', { name: 'Empezar de nuevo' }).click()
        await expect(bloque.getByRole('status')).toHaveCount(0)
        await expect(bloque.getByRole('radio', { name: new RegExp(PAQ_A) })).not.toBeChecked()
        expect(peticiones).toEqual([])

        await bloque.getByRole('radio', { name: new RegExp(PAQ_B) }).check()
        await page.reload()
        const tras = page.getByRole('region', { name: TITULO })
        await expect(tras.getByRole('radio', { name: new RegExp(PAQ_B) })).not.toBeChecked()
        await expect(tras.getByRole('status')).toHaveCount(0)

        // Sin desborde horizontal.
        const desborda = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
        expect(desborda).toBe(false)
      })
    })
  }

  test('con la marca apagada o sin paquetes públicos, el bloque no aparece', async ({
    page,
    request,
  }) => {
    await marcar([])
    await page.context().clearCookies()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: TITULO })).toHaveCount(0)
    expect(await (await request.get('/')).text()).not.toContain(TITULO)

    // Un servicio público sin ningún paquete público tampoco pinta el bloque.
    await marcar([SRV_DULCES])
    expect(await (await request.get('/')).text()).not.toContain(TITULO)
  })

  test('lo no marcado y lo archivado no llegan al HTML ni a la carga RSC; Starter no pinta el bloque', async ({
    request,
  }) => {
    await marcar([PAQ_A, PAQ_B, SRV_DULCES])
    await withPgClient((c) =>
      c.query(`UPDATE packages SET archived_at = now() WHERE name = $1`, [PAQ_B]),
    )
    const html = await (await request.get('/')).text()
    const rsc = await (await request.get('/', { headers: { RSC: '1' } })).text()
    for (const [nombre, cuerpo] of Object.entries({ html, rsc })) {
      expect(cuerpo, `${nombre} lleva el paquete marcado`).toContain(PAQ_A)
      for (const secreto of [PAQ_B, PAQ_OCULTO, SRV_OCULTO])
        expect(cuerpo, `${nombre} no debe contener «${secreto}»`).not.toContain(secreto)
    }
    expect(html).toContain(TITULO)

    // Misma base y mismo contenido, pero con el plan Starter (sin catálogo): no hay bloque.
    const starter = await (await request.get(`${STARTER}/`)).text()
    expect(starter).toContain('Salón Jardín')
    expect(starter).not.toContain(TITULO)
    expect(starter).not.toContain(PAQ_A)
  })
})
```

- [ ] **Paso 2: correrlo.**

```bash
export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"
pnpm exec playwright test tests/e2e/cotizacion-publica.spec.ts
```

  Esperado: 4 pruebas en verde (dos vistas, más las dos de abajo). Si falla por algo ajeno al código nuevo (por ejemplo, el selector de la fila de auditoría o un aviso que se solapa), corrige **la prueba** con el mismo criterio. Si falla porque Next hace una petición real al cotizar, no la filtres a ciegas: averigua cuál es; solo se excluyen las cargas RSC de prefetch y se anota la exclusión en el cierre.

  Corre también la suite vecina para comprobar que ninguna otra suite ve la página ni el catálogo: `pnpm exec playwright test tests/e2e/landing.spec.ts tests/e2e/v6.5-configuracion.spec.ts`.

- [ ] **Paso 3: revisión renderizada (D-25, CA-25), a mano y con evidencia.** Con `pnpm dev` y la base local (`pnpm db:up`), una instalación Plus o Max con la página publicada como en [QA-PUB-01](../../qa/casos/pagina-publica.md#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas) (carpeta de ejemplo de `tests/e2e/landing-setup.ts`). Usa el navegador del panel (`mcp__Claude_Browser__*`) con `resize_window` a **390×844** y a **1280×800**, y guarda las capturas en la carpeta temporal de la sesión (no en el repositorio). Revisa, en ambos tamaños:

  1. **Interruptor** (Configuración → Catálogo): la fila con el interruptor, su texto «Sí»/«No», la ayuda «Los visitantes de tu página verán este nombre y precio.»; el toque mide ≥ 44 px (inspecciona la altura del botón); con teclado (Tab, Espacio) se enciende y el foco se ve; un nombre de 120 caracteres sin espacios no desborda la fila.
  2. **Vacío:** con todo apagado, `/` no muestra el bloque ni ningún mensaje vacío, y las bandas siguen alternando sin hueco.
  3. **Carga / contenido:** el bloque con dos paquetes y un servicio; elegir un paquete muestra servicios y subtotal; el botón verde de WhatsApp existe solo con paquete.
  4. **Contenido extenso:** un paquete de 120 caracteres sin espacios, 20 servicios con nombres largos, un servicio en 99, precios de `99,999,999,999.00` y de `0.00`. Sin desborde horizontal a 390 px (`document.documentElement.scrollWidth <= innerWidth`), el subtotal grande se parte en vez de salirse, el panel «Tu cotización» no tapa nada (en escritorio es pegajoso).
  5. **Error:** el bloque no hace peticiones, así que no tiene estado de error propio. Anótalo como «no aplica». Sí prueba el interruptor con la red cortada (DevTools → sin conexión): debe mostrar el error en rojo y **no** cambiar a «Sí».
  6. **Colores del salón:** repite 3 y 4 con un color principal claro (por ejemplo `#FFD60A`) y con uno oscuro (Configuración → Apariencia, en la base local), en esquema claro y oscuro: texto legible sobre las tarjetas, el aro del paquete elegido visible, el foco visible, el botón de WhatsApp con contraste, el interruptor «Sí» distinguible del «No» sin depender solo del color.
  7. **Lectura:** recorre el bloque solo con teclado (Tab: radios, «−», «+», enlace, «Empezar de nuevo») y confirma que cada control tiene nombre (`read_page`/`find` del panel): «Cantidad de <servicio>», «Quitar uno: <servicio>», «Agregar uno: <servicio>».

  Anota en el cierre qué se revisó, qué tamaño y qué se corrigió. Si algo falla, corrige en T6 o T7 y repite este paso.

  Restaura el tamaño del panel con `resize_window` preset `desktop` y borra los datos de prueba locales que hayas creado.

- [ ] **Paso 4: toda la puerta de cierre**, en este orden y con la salida pegada en el cierre:

```bash
export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm docs:check
pnpm exec prettier --write \
  src/modules/landing src/modules/catalog src/components/landing src/app/page.tsx \
  "src/app/(app)/(v0)/configuracion/catalogo" tests/unit/landing-cotizacion.test.ts \
  tests/unit/landing-cotizador.test.ts tests/db/catalog-public-column.test.ts \
  tests/db/catalog-public.test.ts tests/db/catalog-public-action.test.ts \
  tests/db/landing-catalogo-publico.test.ts tests/e2e/cotizacion-publica.spec.ts \
  docs/superpowers/plans/2026-11-23-cotizacion-publica-implementation.md
pnpm exec prettier --check .
pnpm test:e2e
```

  Esperado: todo en salida 0. `pnpm build` regenera el cliente de Prisma y compila `/` (dinámica). Si `pnpm build` termina con un aviso de seguridad de Next ajeno a esta rama, anótalo tal cual (ya pasó antes) y no lo «arregles» aquí.

- [ ] **Paso 5: el commit único.** Revisa que solo estén los archivos del mapa y nada más:

```bash
git status --short
git diff --stat
```

  No deben aparecer `.env`, capturas ni carpetas temporales. Luego:

```bash
git add -A
git commit -m "feat(publica): cotización rápida en la página pública

Los paquetes y servicios del catálogo ganan la marca «Mostrar en la página
pública» (apagada por omisión, solo el Propietario, con auditoría). La página
pública suma «Arma tu cotización»: paquete y servicios con cantidad, subtotal
estimado en el navegador y «Cotizar por WhatsApp» con la selección. Migración
aditiva catalogo_publico. Spec r25 (D-20, D-31).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

  Sin push ni PR (el usuario los pide). El coordinador anota el cierre en `docs/status.md`: implementado vs verificado, comandos con su resultado, la revisión renderizada y las desviaciones.

---

## Autorrevisión contra el spec

**Cobertura (sección → tarea):**

| Spec                                                                  | Dónde se cubre                                                                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| §2 D-1 (el catálogo con marca pública)                                | T2 (columna), T3 (cambiar la marca), T5 (lectura)                                                                                    |
| §2 D-2 (un paquete, servicios con cantidad)                           | T4 (`cotizar`), T7 (radios y cantidades)                                                                                             |
| §2 D-3 (WhatsApp con selección; botón solo con paquete)               | T4 (`mensajeCotizacion`, `enlaceCotizacion`), T7 (botón condicionado), T8 (E2E del enlace)                                           |
| §2 D-4 (bloque nuevo bajo las tarjetas; tarjetas intactas)            | T7 (montaje justo después de `Paquetes`; `paquetes.tsx` no se toca)                                                                  |
| §2 D-5 (el servidor entrega la lista, el navegador suma; sin ruta)    | T5 (lectura en `page.tsx`), T7 (cliente), T8 (sin peticiones)                                                                        |
| §3 «No entra» (asistente, fecha/salón, descuentos, varios paquetes…) | Mapa «No se toca»; T7 no guarda ni imprime                                                                                           |
| §4.1 datos (aditiva, por omisión falso, archivado sale, bigint)       | T2, T5 (archivado, cadenas)                                                                                                          |
| §4.2 quién escribe (solo P, `catalog.manage`, transacción y auditoría)| T3 (pruebas de Administrador, Vendedor y auditoría), T6 (acción)                                                                     |
| §4.3 quién lee (solo `{id,nombre,precio}`, Starter, sin vacío, PUB-10)| T5 (forma exacta, Starter, `null`), T8 (HTML y RSC sin ocultos)                                                                      |
| §4.4 el bloque (memoria, 0–99, subtotal, leyenda, mensaje, reiniciar) | T4, T7, T8                                                                                                                           |
| §4.5 interruptor con etiqueta y aviso tras confirmar                  | T6, T8 (E2E y revisión)                                                                                                              |
| §5 reglas PUB-RN-16..19, CFG-RN-22                                    | T1 (texto final de cada regla; números libres comprobados)                                                                           |
| §6 casos límite (7 filas)                                             | Starter/sin públicos: T5, T8 · paquete sin servicios: T7 · cambio de precio: documentado en PUB-RN-17 · precio 0 y 99: T4 · nombre largo: T7, T8 · sin JavaScript: documentado en «Límites actuales» (T1) |
| §7 pruebas (unitarias, BD, E2E, renderizada)                          | T4, T7 · T2, T3, T5, T6 · T8 · T8 paso 3                                                                                             |
| §8 documentación y contrato                                           | T1 (spec D-20/D-31/revisión r25, decisions, funciones, manual, QA, técnica, CHANGELOG, versión)                                      |
| §9 versión MENOR 1.3.0, propio PR                                     | T1 (CHANGELOG/versiones), rama propia, sin PR                                                                                        |
| §10 riesgos (texto claro en el interruptor; leyenda; dos listas)      | T6 (ayuda bajo el interruptor), T7 (leyenda), T1 («Límites actuales»)                                                                |

**Escaneo de pasos sin contenido:** el plan no deja «TBD», «similar a la tarea N» ni «agregar manejo de errores» sin código. Las cifras calculadas llevan su cuenta: `891712726219358308` en T4 sale de la orden de `node` que el paso indica, y el subtotal de 99 servicios en el QA de T1 es $193,200.00 (99 × $1,800.00 + $15,000.00).

**Consistencia de nombres:** `isPublic` / `is_public` (T2, T3, T5, T6, T8); `setPackagePublic` y `setServicePublic` (T3, T6); `getPublicCatalog` (T5, T7, T1); `CatalogoPublico`, `ItemPublico`, `Seleccion`, `Cotizacion`, `LineaCotizada`, `cotizar`, `acotarCantidad`, `CANTIDAD_MAX`, `mensajeCotizacion`, `enlaceCotizacion` (T4, T7); `Cotizador` con `catalogo`, `empresa`, `whatsapp`, `alterna`, `inicial` (T7, T1); `setCatalogItemPublicAction` y `PublicToggle` (T6); auditoría `package.publish|unpublish` y `service.publish|unpublish` (T3, T1, T8); textos de aviso «Se muestra en la página pública» / «Ya no se muestra en la página pública» (T6, T1, T8); etiquetas accesibles `Mostrar en la página pública: <nombre>`, `Cantidad de <nombre>`, `Quitar uno: <nombre>`, `Agregar uno: <nombre>` (T6, T7, T8); la leyenda del subtotal (T4 constante en T7, T1, T8).

## Preguntas abiertas y supuestos

**Contradicciones o huecos entre el spec y el código (para el usuario):**

1. **«Sin WhatsApp configurado en el contenido»** (spec §4.4): el esquema guardado del contenido exige `whatsapp` de 10 dígitos (`landingStoredSchema`, `src/modules/landing/schemas.ts`), así que ese caso no ocurre hoy. El plan lo deja como rama defensiva (`whatsapp: string | null`, probada en `tests/unit/landing-cotizador.test.ts`). ¿Se conserva o se quita?
2. **PUB-RN-13 ya dice** que los precios de los paquetes «no salen del catálogo de la aplicación». T1 lo acota a las tarjetas «Desde» y añade que la cotización sí sale del catálogo. Confirma que ese es el sentido.
3. **`docs/qa/casos/configuracion.md`, QA-CFG-16** afirma que el catálogo no tiene pantalla de edición (de antes de V6.5). Está desactualizado frente a CFG-RN-22; este plan no lo toca (fuera de alcance), solo agrega QA-CFG-21. Conviene corregirlo aparte.
4. **`docs/decisions.md`** cita «(r20)» pero el spec va en r24; T1 lo deja en r25.

**Supuestos tomados (el plan los fija; cámbialos si no te gustan):**

- El importe que se imprime en un servicio es **precio × cantidad** y el mensaje escribe «N × …» también con N = 1; el paquete va sin «1 ×». El spec solo muestra «2 × <Servicio> — $Y».
- Los servicios del mensaje y del resumen salen en el orden del catálogo (nombre ascendente), no en el orden en que el visitante los tocó.
- El orden por nombre es el de PostgreSQL (`orderBy name asc`); acentos y mayúsculas siguen la colación de la base.
- El botón de reinicio se llama «Empezar de nuevo» (el spec dice «un restablecer»).
- Los `id` de los paquetes y servicios públicos llegan al navegador (el spec §4.3 los incluye en `{ id, nombre, precio }`; sirven de clave de la selección).
- El mensaje no tiene tope de longitud: un catálogo con muchos servicios de nombre largo puede producir un enlace muy largo (`wa.me` lo tolera en el rango de miles de caracteres). La prueba cubre 20 servicios; no se añadió un recorte.
- Nuevas acciones de auditoría: `package.publish`, `package.unpublish`, `service.publish`, `service.unpublish`.
- Cambiar la marca no llama a `revalidatePath('/')`: la página pública es dinámica (`connection()`), así que cada petición lee de la base.
- No se añade un ancla «Cotizar» en la cabecera de la página (el spec no lo pide).
- El E2E ignora las peticiones con `_rsc=` al comprobar «sin red al cotizar»; si Next añade otra petición de fondo legítima, se documenta en el cierre.
- El orden de las tareas se reacomodó respecto al borrador (la lógica pura es T4 y la lectura pública T5) porque la lectura usa el tipo `CatalogoPublico` de la lógica pura.
