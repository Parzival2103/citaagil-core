# V6a — Hallazgos y ajustes de la prueba en dispositivo

> **Documento de trabajo.** No sustituye al plan de V6a: anota y analiza los problemas que aparecen al probar la entrega, uno por uno, antes de tocar código. Cada arreglo irá en su propio commit y actualizará su sección aquí.
>
> **Estado:** H-01 a H-04 están en `main` publicado (`ee0a975`). H-05 (escala única) está aplicado en el checkout local para revisión visual; no está en staging.
> **Ámbito:** H-01 y H-02 se hicieron en la rama `v6a-ajustes`. H-03 a H-05 siguen en este archivo.
> **Última actualización:** 2026-10-24.

## Cómo se documenta cada hallazgo

- Un ID por hallazgo: `H-01`, `H-02`, …
- Secciones fijas: **Síntoma**, **Causa raíz**, **Evidencia**, **Alcance**, **Por qué no se detectó**, **Propuesta**, **Verificación**, **Estado**.
- La propuesta no se implementa hasta que el usuario la apruebe; la sección **Estado** distingue análisis, arreglo y verificación.
- Se anotan las mediciones antes/después y el dispositivo donde se comprobó. Sin medición no se declara verificado.
- No se copian reglas del spec: se enlazan.

## Resumen

| ID | Hallazgo | Causa | Estado |
|---|---|---|---|
| H-01 | Los formularios con campo de fecha se desplazan en horizontal solo en iPhone | iOS/WebKit fuerza `box-sizing: content-box` en `input[type=date]` y `[type=time]`; el `width: 100%` no descuenta padding ni borde | **Implementado** con la opción 1 (`appearance: none` solo en iOS + icono propio). **No verificado en iPhone físico**. Opción 2 sin usar |
| H-02 | Inicio repite fecha y alcance en una frase y el KPI carga una explicación que le quita jerarquía | La cabecera usa `formatLongDate` + alcance en una sola línea; el alcance ya está en el selector del shell. El KPI pinta un `hint` largo junto a la cifra | **Implementado.** Unitarias y e2e en verde; revisión renderizada P/A/V pendiente |
| H-03 | El mes del calendario se lee plano: título, leyenda, días y acciones comparten la misma superficie | El contenido va directo sobre el fondo de página. La retícula es una tabla de líneas, no celdas. La leyenda y el nombre del mes no tienen superficie propia | **Implementado** y revisado en Chromium a 390 y 1280 (claro). Oscuro e iPhone pendientes. El shell no se toca |
| H-04 | En Inicio y en la agenda, la fecha, el nombre y el salón se leen al mismo tamaño | La fila es un bloque de texto: la fecha larga va en la misma línea que la hora o el estado, y el nombre no tiene un ancla visual | **En `main` y en staging** (`ee0a975`). Bloque de fecha; el nombre es el texto principal |
| H-05 | El resto de listas y tarjetas no usa la misma escala de radio, espacio y elevación | Cada pantalla elige `rounded-*`, `gap-*` y `border-t` por su cuenta | **Implementado en local** para revisión. Tokens en `globals.css`. Pendientes, Citas, `DataList`, pestañas del evento, avisos y el resumen del día usan la misma tarjeta. Shell y plantillas sin cambiar |

---

## H-01 — Desborde horizontal del campo de fecha en iOS

### Síntoma

En las vistas con campos de fecha, la página se puede arrastrar horizontalmente aunque no haya nada más que ver a la derecha. Ocurre en iPhone (Safari y Chrome), no en el navegador de escritorio. Un hard refresh no lo cambia. El borde derecho de la tarjeta o del campo queda cruzado; el desplazamiento es de unos 10 px.

### Causa raíz

WebKit en iOS aplica `box-sizing: content-box` al control nativo de fecha y hora, aunque el proyecto tenga `box-sizing: border-box` global. Con `width: 100%`, el navegador calcula el 100 % sobre el **contenido** y después suma el padding y el borde por fuera:

- `controlClass` usa `px-3` → **24 px** de padding horizontal.
- `border-[1.5px]` → **2.66 px** reales con DPR 3.
- Total: **+26.66 px** sobre el ancho del contenedor.

El campo sobresale de su tarjeta y, como el padding de `Page` es de 16 px, quedan **~10.66 px** fuera del viewport. De ahí el arrastre horizontal.

Es el bug [WebKit 301648](https://bugs.webkit.org/show_bug.cgi?id=301648), exclusivo de iOS y todavía abierto en iOS 26.5. Está relacionado con [WebKit 286285](https://bugs.webkit.org/show_bug.cgi?id=286285) (los campos temporales no respetan anchos pequeños). En iOS, Chrome también es WebKit, por eso falla igual ([análisis de iOS Safari](https://qiita.com/shimori/items/564a3ae4744c1d442f29)).

### Evidencia

Medición en el simulador iPhone 17 / iOS 26.5 (DPR 3), con un contenedor de 358 px y las clases equivalentes a `controlClass`:

| Caso | Ancho real | `box-sizing` | Resultado |
|---|---:|---|---|
| `type="text"` | 358.00 px | `border-box` | Correcto |
| `type="date"` base | **384.66 px** | **`content-box`** | **+26.66 px** |
| `date` con `min-width: 0` | 384.66 px | `content-box` | No corrige |
| `date` con `max-width: 100%` | 384.66 px | `content-box` | No corrige |
| `date` con `box-sizing: border-box !important` | 384.66 px | `content-box` | iOS lo ignora |
| `date` con `appearance: none` | 358.00 px | `border-box` | Correcto |
| `date` con `padding: 0` | 360.66 px | `content-box` | Aún +2.66 px |
| `date` dentro de wrapper con padding | 331.34 px dentro de 358 | `border-box` | Correcto |
| `type="time"` | 384.66 px | `content-box` | +26.66 px |

En el código, el estilo está en [`controlClass`](../../../src/components/ui/field.tsx:9). Todos los campos de fecha y hora lo usan, por ejemplo [`payment-fields.tsx:85`](<../../../src/app/(app)/eventos/[id]/payment-fields.tsx:85>) y [`event-data-tab.tsx:41`](<../../../src/app/(app)/eventos/[id]/event-data-tab.tsx:41>).

El commit `ceaf526` (2026-10-22, «campos con contorno suave») cambió el padding de `px-2.5` a `px-3` y el borde de 1 px a 1.5 px. No creó el bug, pero aumentó el sobreancho de ~22 px a ~26.66 px y lo hizo más visible. El padding ya existía antes.

### Alcance

Afecta a todos los formularios con `type="date"` o `type="time"`:

- Evento → Datos: «Fecha de interés».
- Evento → Pagos: «Fecha efectiva» y fecha de la devolución.
- Evento → Reprogramar: «Nueva fecha».
- Citas: nueva cita y reprogramar (fecha y hora).
- Calendario → captura rápida: «Fecha de interés».
- Cliente → Nueva reserva: «Fecha de interés».
- Horarios de apartar/reprogramar.

### Por qué no se detectó

- Playwright corre **solo Chromium**: [`playwright.config.ts:16`](../../../playwright.config.ts:16) lo dice («el descriptor de iPhone 13 pide WebKit; esta tarea solo instala Chromium»).
- Los tests de `layout-mobile.spec.ts` y `v5.5-front.spec.ts` comprueban `scrollWidth <= clientWidth`, pero en Blink los campos de fecha sí respetan `border-box` y pasan.
- El propio [`docs/status.md:57`](../../status.md:57) ya anotaba **«No verificado: … WebKit/Safari iOS (selects y fechas nativos)»**. No es una regresión de V6a: es un hueco de verificación que venía de V5.5.

### Opciones evaluadas

1. **`appearance: none` solo en iOS, con icono propio** (como el chevron de los `<select>` en [`globals.css:126`](../../../src/app/globals.css:126)). Medido: 358 px exactos. Conserva `type="date"` y el selector nativo al tocar; desaparece el icono nativo y habría que poner uno propio.
2. **Wrapper que aporta padding y borde**, con el input dentro sin padding ni borde. Medido: encaja (331.34 px dentro de 358). Conserva el icono nativo; exige un componente o migrar los campos y mover foco/error al wrapper.
3. **Quitar solo el padding horizontal.** Deja +2.66 px y el texto pegado al borde; no se recomienda como solución final.
4. **`min-width: 0`, `max-width: 100%` o `box-sizing: border-box !important`.** Medido: no funcionan. No insistir.
5. **`overflow-x: hidden` en `main`.** Esconde el síntoma y puede ocultar otros desbordes reales. No.

Recomendación preliminar: opción 1 por ser el cambio más pequeño y tener precedente en los selects; opción 2 si se quiere conservar el icono nativo. La decisión queda pendiente.

### Propuesta elegida (pendiente de aprobación)

**Opción 1: `appearance: none` solo en iOS, con icono propio en CSS.** Es la que se implementa en este plan.

- Un solo bloque en [`globals.css`](../../../src/app/globals.css), sin tocar componentes ni las llamadas a `controlClass`. Todos los `input[type="date"]` y `[type="time"]` heredan el arreglo.
- Se limita a iOS con `@supports (-webkit-touch-callout: none)`; la propiedad solo existe en el WebKit de iOS/iPadOS (Safari y Chrome en iOS), así que en escritorio y Android no aplica y el icono nativo sigue.
- Conserva `type="date"`/`type="time"` y el selector nativo al tocar; solo se sustituye la apariencia. El mismo arreglo lo publicó Actual Budget para iOS 26 ([PR 6145](https://github.com/actualbudget/actual/pull/6145)); el bug de WebKit sigue **NEW**, con la última confirmación en iOS 26.5 ([301648](https://bugs.webkit.org/show_bug.cgi?id=301648)).
- El icono propio va como `background-image` con la misma técnica y el mismo gris de control que el chevron de los `<select>` ([`globals.css:126`](../../../src/app/globals.css:126)); la URL debe llevar `%23` y no `#` para no romper `tests/unit/no-brand-hex.test.ts`.
- Se añade `padding-inline-end: 2.25rem` para que el texto no quede debajo del icono. Con `appearance: none` el control ya es `border-box`, así que ese padding se descuenta del 100 %; la medición de 358 px se mantiene.

**Contingencia (no se implementa ahora):** si en el iPhone físico el selector nativo no abre, el valor no se ve o el estado vacío queda inservible, se detiene el PR y se rehace con la opción 2 (wrapper que aporta padding y borde). No se mezclan ambas opciones ni se envía la opción 1 “a medias”.

**Descartado:** opciones 4 (`min-width`, `max-width`, `box-sizing: !important`) y 5 (`overflow-x: hidden`), por las mediciones y porque ocultan el síntoma.

### Verificación

- En iPhone 15 Pro Max, Safari y Chrome, en claro y oscuro: abrir cada formulario de la lista, comprobar que `document.documentElement.scrollWidth === clientWidth`, que el campo no cruza el borde de su tarjeta y que el selector de fecha sigue abriéndose al tocar.
- Medir el ancho del input contra su contenedor antes y después; anotar el resultado.
- Repetir la revisión renderizada de la Task 13 en las celdas de fecha.
- No se puede automatizar con el Playwright actual (Chromium no reproduce el fallo y WebKit de escritorio tampoco, porque el bug es de iOS).

### Estado

Análisis cerrado. **Opción 1 implementada** en `src/app/globals.css`; opción 2 sin usar. **No verificado en iPhone físico** (solo simulador): falta la medición en el dispositivo. La suite de Chromium no reproduce el fallo y no se usa como prueba de H-01.

### Referencias

- [WebKit 301648 — date/time inputs con padding y width 100% en iOS](https://bugs.webkit.org/show_bug.cgi?id=301648)
- [WebKit 286285 — date/time inputs no respetan inline-size 0](https://bugs.webkit.org/show_bug.cgi?id=286285)
- [iOS Safari: el input de fecha se estira](https://qiita.com/shimori/items/564a3ae4744c1d442f29)
- [Fixing temporal input styling in Safari](https://gomakethings.com/articles/fixing-temporal-input-styling-in-safari/)
- [Actual Budget: fix de `<input type="date">` en iOS 26](https://github.com/actualbudget/actual/pull/6145)

---

## H-02 — Jerarquía visual de Inicio: fecha, alcance y KPI

### Síntoma

La cabecera de Inicio acumula información redundante y desaprovecha el ancho en móvil:

- «Inicio» va seguido de «Hoy es viernes 23 de octubre de 2026 · Todos tus salones», una frase que ocupa dos líneas a 390/430 px.
- El alcance («Todos tus salones» o el salón) ya se ve en el selector del shell, arriba. Se repite.
- La fecha se lee como una oración: el día y el día de la semana —lo que el usuario quiere ver primero— quedan enterrados, el año compite en peso y la línea no usa el espacio horizontal.
- El KPI «Eventos del mes» arrastra la explicación «Borradores, cotizados, apartados, confirmados y realizados», que compite con la cifra y con «Ver». La tarjeta queda densa.

No es un fallo técnico: es jerarquía visual y ruido.

### Diseño objetivo (aprobado por el usuario en captura)

Capturas de referencia: `inicio-fecha-seccion-kpis-antes.png` (actual) e `inicio-fecha-seccion-kpis.png` (objetivo).

| Elemento | Peso visual | Contenido |
|---|---|---|
| Título | Primario | «Inicio», solo. Sin línea de fecha ni alcance |
| Mes | Etiqueta secundaria | Abreviatura en mayúsculas: `OCT` |
| Día | **El más grande** | `23` |
| Día de la semana corto | Etiqueta secundaria | `VIE` |
| «Hoy» | Leyenda pequeña | Texto atenuado |
| Día de la semana largo | Grande, junto al día | `Viernes` |
| Icono | Decorativo | Calendario en un círculo tenue, a la derecha |
| KPI | — | Solo «Eventos del mes», el número y un botón «Ver» |

La tarjeta de fecha va en una fila (mes/día/día corto · separador · «Hoy»/día largo · icono), no en una frase que se envuelve. Ajuste posterior del usuario (2026-10-23): el texto visible dice «Hoy» y el día de la semana capitalizado («Viernes»), sin año. Debajo quedan «Nueva reserva» y «Agendar cita». «Próximas citas» y «Próximos eventos» **no se tocan** en este hallazgo.

### Causa

- La descripción se arma en [`page.tsx:74`](<../../../src/app/(app)/(v0)/inicio/page.tsx:74>) con `formatLongDate(today)` y el alcance en la misma cadena.
- [`formatLongDate`](../../../src/lib/calendar-format.ts:20) devuelve la frase larga; no hay piezas cortas de mes, día de semana ni año para una tarjeta.
- [`buildHomeKpis`](../../../src/app/(app)/(v0)/inicio/home-kpis.ts:23) añade el `hint`, y [`HomeKpis`](../../../src/app/(app)/(v0)/inicio/home-sections.tsx:19) lo pinta junto a la cifra.
- El alcance ya está en el selector del shell ([`app-shell.tsx`](../../../src/components/shell/app-shell.tsx)), que se muestra con más de un salón.

### Alcance previsto

- `page.tsx`: quitar la descripción del `PageHeader` y renderizar la tarjeta de fecha.
- Nuevo componente de servidor para la fecha (por ejemplo `home-date.tsx`), sin estado ni cliente.
- `calendar-format.ts`: helpers de mes corto y día de semana corto; pruebas unitarias.
- `home-kpis.ts` y `home-sections.tsx`: quitar el `hint` de «Eventos del mes» y dejar el «Ver» como botón.
- `tests/unit/home-kpis.test.ts` y la prueba nueva de formato; e2e de Inicio.
- `HeaderSkeleton`: ajustar el esqueleto si la cabecera deja de tener dos líneas.

### Decisiones resueltas para el plan

1. **Un solo salón, varios o ninguno.** La línea de alcance no vuelve a la cabecera. Se resuelve así: con **un** salón, debajo del título aparece su nombre en una línea atenuada (`description` del `PageHeader`); con **cero** salones, «Sin salones asignados»; con **más de uno**, no aparece línea y el alcance lo dice el selector del shell (que ya se muestra en Inicio). No se repite «Todos tus salones» en la cabecera.
2. **Accesibilidad.** La tarjeta contiene un `<time dateTime={today} className="sr-only">Hoy es {formatLongDate(today)}</time>`; el bloque visual (mes/día/día corto, «Hoy», día largo e icono) va dentro de un contenedor `aria-hidden="true"`. Así el lector anuncia una sola frase completa y no «OCT 23 VIE…». El icono lleva `aria-hidden` y no es focusable.
3. **Tokens y tema.** La tarjeta usa `Card` (fondo, borde y radio del tema), el círculo del icono `bg-primary/10 text-primary-on-page` y los textos `text-foreground` / `text-muted-foreground`. El botón «Ver» usa `buttonVariants({ variant: 'secondary', size: 'sm', className: 'rounded-full' })` (píldora tenue, 44 px). Nada de hex de marca en el componente; debe verse con primario amarillo y en oscuro (D-25).
4. **Textos largos.** El caso extremo es `miércoles 30 de septiembre de 2026`. La fila no trunca la fecha: el bloque derecho usa `min-w-0` y, si no cabe, la fila crece en alto antes que desbordar en ancho. Se comprueba a 390 px con ese caso en la prueba unitaria de render y en la revisión renderizada.
5. **El `hint` que se quita.** Se elimina el campo `hint` del contrato `HomeKpi` y su rama de render: no queda código muerto. La explicación de qué estados suman sigue en el catálogo y en el spec; si hiciera falta ayuda, será un recurso de ayuda, nunca un párrafo dentro de la tarjeta.
6. **«Ver» como botón.** Conserva el destino actual (`/calendario?mes=…` y `salon` cuando aplica), el área táctil de 44 px y el nombre accesible «Ver Eventos del mes» con un `sr-only`. Solo cambia la presentación a píldora.
7. **No tocar** datos, consultas, permisos, filtros por salón ni las secciones de próximas citas y eventos. Tampoco el selector del shell.

### Verificación

- Unitarias: helpers de fecha (12 meses, 7 días) y `buildHomeKpis` sin `hint`.
- E2E a 390 y 1280: «Inicio» visible; ya no aparece la frase «Hoy es … · Todos tus salones»; la tarjeta expone la fecha completa de forma accesible; el KPI no muestra la explicación; «Ver» conserva su destino; próximas citas y eventos siguen igual.
- Revisión renderizada como P, A y V, en claro y oscuro, con primario alternativo y textos largos; comprobar el esqueleto de carga.
- `pnpm test`, `pnpm test:e2e`, `typecheck`, `lint`, `build` y `pnpm docs:check` en verde.

### Documentación afectada

- [`REP-RN-01`](../../funciones/panel-y-reportes.md) ya describe la tarjeta de fecha y el alcance en el selector (o el nombre del único salón).
- [`QA-REP-01`](../../qa/casos/panel-y-reportes.md), `QA-REP-02`, `QA-REP-03`, `QA-REP-04`, `QA-REP-05` y `QA-REP-06` ya describen la tarjeta, el alcance y el KPI sin explicación. También se alinearon los casos de acceso y el recorrido completo, y los manuales del vendedor y del propietario.
- No cambia el spec: es una decisión de jerarquía visual, no una regla de negocio.

### Estado

Diseño objetivo aprobado por el usuario en la captura. Análisis cerrado y **decisiones de borde resueltas e implementadas**. Unitarias de formato, tarjeta y KPI, y e2e de Inicio en verde. **Revisión renderizada P hecha** a 390/1280 en claro, oscuro y primario amarillo (`.superpowers/v6a-ajustes/render/`); faltan A/V y el caso largo en pantalla.

---

## Plan de implementación — un solo PR

> **Aprobado y ejecutado** el 2026-10-23. Este plan no cambia el spec ni `docs/decisions.md`: es un ajuste de implementación y jerarquía visual.

### Rama, worktree y entorno

| Pieza | Decisión |
|---|---|
| Worktree | `.worktrees/v6a-ajustes` (creado desde `main` @ `e00d5f7`) |
| Rama | `v6a-ajustes` |
| PR | uno solo: este documento + H-01 + H-02 + documentación del área + cierre |
| Base | `main` actual. No se reutiliza `v6a-comprobantes`: su código ya está fusionado y su único commit pendiente es este documento |
| Migraciones | ninguna |
| Dependencias | ninguna (`package.json`, `pnpm-lock.yaml`, `prisma/` no cambian) |

Preparación:

1. `pnpm install` en el worktree (la tienda de pnpm ya tiene las versiones; no se actualiza nada).
2. Copiar el `.env` local desde `.worktrees/v6a-comprobantes/.env` o desde la raíz **sin commitearlo**; los e2e usan `TEST_DATABASE_URL` como hoy.
3. `pnpm db:up` solo si se van a correr e2e; el PR no toca la base.
4. No copiar `node_modules`, `.next` ni capturas al índice. Las capturas van a `.superpowers/v6a-ajustes/` (git-ignorado).
5. El commit de este documento en `v6a-comprobantes` (`14fb977`) se sustituye por el de esta rama; al fusionar, la rama vieja se puede borrar.

**Criterio de tamaño:** si el PR crece más allá de los archivos de la tabla siguiente, se parte. H-01 y H-02 no deben arrastrar refactors de `Field`, `Page` ni del shell.

### Archivos que se tocan

| Archivo | Cambio | Hallazgo |
|---|---|---|
| `src/app/globals.css` | bloque `@supports` de iOS para `date`/`time` e iconos | H-01 |
| `src/lib/calendar-format.ts` | `monthAbbrOf` y `weekdayAbbrOf` | H-02 |
| `src/app/(app)/(v0)/inicio/home-date.tsx` | nuevo componente de servidor de la tarjeta | H-02 |
| `src/app/(app)/(v0)/inicio/page.tsx` | título solo, línea de alcance 0/1 salón y `meta` | H-02 |
| `src/components/ui/page-header.tsx` | prop opcional `meta?: ReactNode` | H-02 |
| `src/app/(app)/(v0)/inicio/home-kpis.ts` | quitar `hint` | H-02 |
| `src/app/(app)/(v0)/inicio/home-sections.tsx` | KPI sin `hint`, «Ver» en píldora y `HeaderSkeleton` | H-02 |
| `tests/unit/calendar-format.test.ts` | abreviaturas de mes y día | H-02 |
| `tests/unit/home-date.test.ts` | render accesible y fecha larga | H-02 |
| `tests/unit/home-kpis.test.ts` | sin `hint` | H-02 |
| `tests/e2e/v5.5-front.spec.ts` | Inicio: fecha, alcance, KPI y «Ver» | H-02 |
| `docs/funciones/panel-y-reportes.md` | REP-RN-01, tabla y pruebas | H-02 |
| `docs/qa/casos/panel-y-reportes.md` | QA-REP-01/02/03/04/05/06 | H-02 |
| `docs/manual/vendedor.md`, `docs/manual/propietario.md` | textos de Inicio | H-02 |
| `docs/status.md` | fila de cierre y siguiente tarea | cierre |

No se toca: `src/components/ui/field.tsx`, `src/lib/time.ts`, consultas, permisos, el spec ni `docs/decisions.md`.

### Task 1 — H-01: CSS de fecha y hora en iOS

**Archivo:** `src/app/globals.css`. **No hay cambios de componentes.**

Pasos:

1. Añadir, fuera de `@layer` y después del bloque de `select`/checkbox:
```css
/* iOS 26 (WebKit 301648): `date`/`time` calculan el 100% con content-box pese al
   border-box global. `appearance: none` devuelve border-box; el icono nativo se
   sustituye por uno propio. Quitar cuando WebKit lo corrija. */
@supports (-webkit-touch-callout: none) {
  input[type='date'],
  input[type='time'] {
    appearance: none;
    -webkit-appearance: none;
    background-image: url("data:image/svg+xml,...calendario...");
    background-repeat: no-repeat;
    background-position: right 0.75rem center;
    background-size: 1rem;
    padding-inline-end: 2.25rem;
  }
  input[type='time'] {
    background-image: url("data:image/svg+xml,...reloj...");
  }
}
```
2. Los SVG usan `%237E8A96` (el gris del chevron), `viewBox="0 0 24 24"`, `fill="none"` y `stroke-width` 2. Calendario y reloj son decorativos: no añaden texto ni foco. URIs de referencia (la comilla simple dentro de `url("…")` es válida):
```css
/* calendario */
url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237E8A96' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'/%3E%3C/svg%3E")
/* reloj */
url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237E8A96' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='9'/%3E%3Cpath d='M12 7v5l3 2'/%3E%3C/svg%3E")
```
3. No usar `!important`, no tocar `controlClass`, no añadir `overflow-x: hidden` ni JavaScript.
4. Comprobar que el bloque queda fuera de `@layer`; si entra en `utilities`, pierde frente al `px-3` y el texto se solapa con el icono.

**Aceptación:**

- En iPhone 15 Pro Max, Safari y Chrome, claro y oscuro: recorrer la lista de H-01; `document.documentElement.scrollWidth === clientWidth`; el ancho del input coincide con el contenedor (358/358 en el caso medido); el selector nativo abre; se ven el valor y el estado vacío; el texto no queda debajo del icono.
- En escritorio (Chromium/Safari) y Android el bloque no aplica (la propiedad es solo del WebKit de iOS/iPadOS): el icono nativo sigue y no hay cambio visual.
- No se declara verificado con simulador: la evidencia es el dispositivo físico y la medición anotada. Si no hay iPhone físico, H-01 queda **implementado, no verificado** y no se fusiona como «arreglado».

**Commit:** `fix(ui): evita el desborde de fecha y hora en iOS`.

### Task 2 — H-02: helpers de fecha

**Archivos:** `src/lib/calendar-format.ts`, `tests/unit/calendar-format.test.ts`.

Añadir sin cambiar los helpers existentes:

- `monthAbbrOf(date): string` → `monthNameOf(date).slice(0, 3).toUpperCase()` → `OCT`, `SEP`.
- `weekdayAbbrOf(date): string` → `weekdayOf(date).slice(0, 3).toUpperCase()` → `LUN`, `MIÉ`, `SÁB`.

Pruebas:

- 12 meses con `2026-01-01` … `2026-12-01`: `ENE, FEB, MAR, ABR, MAY, JUN, JUL, AGO, SEP, OCT, NOV, DIC`.
- 7 días con `2026-10-12` … `2026-10-18`: `LUN, MAR, MIÉ, JUE, VIE, SÁB, DOM`.
- Año corto en 1999, 2000 y 2026.
- Fecha mal formada: `monthAbbrOf('18-10-2026')` lanza `ValidationError`, igual que el resto.
- No se duplica la tabla de meses/días: se reutilizan `MONTHS`, `WEEKDAYS` y `parts`.

**Aceptación:** `pnpm test -- calendar-format` verde.

### Task 3 — H-02: tarjeta, cabecera y KPI

**Archivos:** `home-date.tsx` (nuevo), `page.tsx`, `page-header.tsx`, `home-kpis.ts`, `home-sections.tsx`, `home-date.test.ts`, `home-kpis.test.ts`.

Pasos:

1. **`PageHeader`**: añadir `meta?: ReactNode` y renderizarlo después de `description`, dentro de la columna izquierda, con `mt-3 min-w-0`. No cambia ningún llamador existente.
2. **`HomeDate`** (servidor, sin estado):
```tsx
const weekday = weekdayOf(today)
const weekdayLabel = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}`
<Card className="w-full max-w-sm flex-row items-center gap-3 px-4">
  <time dateTime={today} className="sr-only">Hoy es {formatLongDate(today)}</time>
  <div aria-hidden="true" className="flex w-full min-w-0 items-center gap-3">
    <div className="grid shrink-0 justify-items-center gap-0.5">
      <span className="text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground">{monthAbbrOf(today)}</span>
      <span className="text-3xl font-semibold leading-none tabular-nums">{dayOf(today)}</span>
      <span className="text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground">{weekdayAbbrOf(today)}</span>
    </div>
    <span aria-hidden="true" className="h-10 w-px shrink-0 bg-border" />
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">Hoy</p>
      <p className="flex flex-wrap items-baseline gap-1">
        <span className="text-lg font-semibold leading-tight">{weekdayLabel}</span>
      </p>
    </div>
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary-on-page">
      <CalendarDays className="size-5" aria-hidden="true" />
    </span>
  </div>
</Card>
```
   - `weekdayOf` devuelve minúsculas; `weekdayLabel` capitaliza el día visible («Viernes») y el `<time>` conserva la frase completa con minúsculas.
   - El icono es `CalendarDays` de `lucide-react` (verificado en 1.55.0); si el nombre cambia, usar `Calendar`.
3. **`page.tsx`**:
```tsx
const scopeLine =
  venues.length === 0 ? 'Sin salones asignados' : venues.length === 1 ? venues[0]?.name : undefined
<PageHeader
  title="Inicio"
  description={scopeLine}
  meta={<HomeDate today={today} />}
  actions={/* sin cambios */}
/>
```
   - Eliminar `formatLongDate` y la variable `scope`; conservar `reserveHref` y las rutas.
4. **`home-kpis.ts`**: quitar `hint` del tipo y del objeto; dejar un comentario de que la regla vive en el catálogo/spec y que una ayuda futura no será un párrafo dentro de la tarjeta.
5. **`home-sections.tsx`**:
   - `HomeKpis`: eliminar la rama `hint`; con una sola cifra, `Card` `flex-row items-center justify-between gap-4 px-4`; el enlace «Ver» usa `buttonVariants({ variant: 'secondary', size: 'sm', className: 'rounded-full' })` y conserva `<span className="sr-only"> {kpi.label}</span>`.
   - `HeaderSkeleton`: título + bloque de tarjeta (`h-20 w-full max-w-sm rounded-lg`), sin la línea de descripción vieja. No se añaden placeholders de acciones (hoy tampoco los hay).
6. **Pruebas unitarias:**
   - `tests/unit/home-date.test.ts`: `renderToStaticMarkup(createElement(HomeDate, { today }))` con `2026-09-30`; comprobar `datetime="2026-09-30"`, la frase completa `Hoy es miércoles 30 de septiembre de 2026`, `SEP`, `MIÉ` y que el bloque visual está en `aria-hidden="true"`. Repetir con `2026-10-23` (`OCT`, `VIE`, `>Viernes<`).
   - `tests/unit/home-kpis.test.ts`: `expect(kpis[0]).not.toHaveProperty('hint')`; conservar valor, etiqueta y href.
7. **E2E** (`tests/e2e/v5.5-front.spec.ts`, prueba de Inicio; el fixture tiene un solo salón, «Salón E2E»):
   - `main h1 + p` dice «Salón E2E» (línea de un solo salón).
   - `main time[datetime]` tiene texto `^Hoy es ` y `datetime` `^\d{4}-\d{2}-\d{2}$`.
   - No existe el texto `^Hoy es .* · ` (la frase vieja fecha + alcance).
   - `Resumen` no contiene «Borradores»; el enlace «Ver Eventos del mes» apunta a `/calendario?mes=YYYY-MM-01`.
   - La tarjeta de fecha cabe en 390: `boundingBox` dentro de `0…390` y `scrollWidth <= clientWidth`.
   - Mantener las aserciones actuales de acciones, próximas citas/eventos y pendientes.

**Aceptación:** `pnpm test`, `pnpm typecheck` y `pnpm test:e2e` verdes; revisión renderizada de la Task 5.

### Task 4 — Documentación del área

| Documento | Cambio |
|---|---|
| `docs/funciones/panel-y-reportes.md` | REP-RN-01: título solo, tarjeta de fecha, alcance en el selector (o nombre del único salón; «Sin salones asignados»), KPI sin explicación y «Ver» botón. Ajustar la fila de la tabla, la descripción de `/inicio` y la nota de pruebas (ahora sí hay unitarias y e2e de Inicio). Actualizar «Revisado … contra `<hash>`» al cierre |
| `docs/qa/casos/panel-y-reportes.md` | QA-REP-01 (Vendedor, un salón): título, nombre del salón, tarjeta, KPI sin explicación y «Ver»; sin «Hola» ni «Salones a tu alcance». QA-REP-02 (Admin, dos salones): selector, sin línea de alcance. QA-REP-03 (Propietario y salón nuevo): el selector lo incluye. QA-REP-04 (sin salones): «Sin salones asignados». QA-REP-05: quitar la explicación del KPI. QA-REP-06: textos largos y esqueleto. Actualizar automatizado (`v5.5-front`, `home-date`, `home-kpis`) y la fecha/hash de revisión |
| `docs/manual/vendedor.md` | Línea 61: sustituir «Hola, …» y «Salones a tu alcance» por la tarjeta de fecha y el alcance (nombre del salón o selector) |
| `docs/manual/propietario.md` | Líneas 177 y 225: «Sin salones asignados» y «el selector incluye todos los salones, también los nuevos» |
| `docs/status.md` | Fila de cierre (implementado vs verificado, comandos ejecutados, pendiente de iPhone), siguiente tarea y corrección del estado atrasado (dice que V5.5 sigue en rama; `main` ya tiene V5.5 y V6a) |
| `docs/agent/compilacion.md` | Solo si se compacta la sesión; no es un requisito del PR |

No cambia el spec, `docs/decisions.md`, `docs/producto/` ni `docs/tecnica/`: es jerarquía visual y un bug de CSS, no una regla de negocio. `pnpm docs:check` debe quedar verde.

### Task 5 — Verificación y cierre

**Comandos, en este orden, en `.worktrees/v6a-ajustes`:**

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e        # incluye build y usa la BD de pruebas
pnpm docs:check
git diff main -- package.json pnpm-lock.yaml prisma   # debe estar vacío
```

- `pnpm test:db` **no** se corre: no hay cambios de esquema, migraciones ni servicios. Si apareciera un cambio de servidor, se corre y se anota.
- `pnpm build` va dentro de `test:e2e` (el `webServer` hace `pnpm build`); si se quiere el comando suelto, ejecutarlo y anotar el resultado.
- No se declara «verde» nada que no se haya ejecutado en esta sesión.

**Revisión renderizada (P/A/V, 390 y 1280, claro y oscuro, primario alternativo):**

1. Inicio con un salón (Vendedor), con dos (Administrador/Propietario) y sin salones (QA-REP-04).
2. La tarjeta con la fecha real y con el caso largo `miércoles 30 de septiembre de 2026`.
3. El KPI: solo etiqueta, número y «Ver»; sin «Borradores, cotizados…».
4. El esqueleto de carga (recarga con red lenta) y que no haya salto de la cabecera.
5. H-01 en iPhone 15 Pro Max, Safari y Chrome, claro y oscuro, en cada formulario de la lista de H-01; medir input vs contenedor antes/después y guardar capturas en `.superpowers/v6a-ajustes/`.

**Definición de terminado del PR:**

- [ ] H-01: CSS aplicado y **verificado en iPhone físico**; si no hay dispositivo, se anota «implementado, no verificado» y el hallazgo sigue abierto.
- [ ] H-02: unitarias + e2e + render P/A/V a 390/1280; sin desborde con textos largos; sin `hint`; «Ver» con destino y 44 px.
- [ ] `check:versions`, `typecheck`, `lint`, `test`, `test:e2e`, `docs:check` verdes.
- [ ] `docs/status.md` con la fila de cierre y la distinción implementado/verificado.
- [ ] Sin migraciones, sin dependencias nuevas, sin cambios en `prisma/`.
- [ ] Revisión final sin Critical/Important.

### Commits y PR

Un PR, commits pequeños que se puedan revisar por separado:

1. `docs(v6a): plan de corrección de H-01 y H-02` — este documento.
2. `fix(ui): evita el desborde de fecha y hora en iOS` — Task 1.
3. `feat(inicio): tarjeta de fecha y KPI sin explicación` — Tasks 2–3 (código + unitarias + e2e).
4. `docs(inicio): catálogo, QA y manuales alineados` — Task 4.
5. `chore(status): cierre de los ajustes de V6a` — Task 5 (coordinador).

**Título del PR:** `fix(v6a): fecha iOS y jerarquía de Inicio (H-01, H-02)`.
**Cuerpo:** resumen de los dos hallazgos; archivos; pruebas ejecutadas con conteos; evidencia de iPhone y capturas; riesgos; «sin migración ni dependencias»; enlaces a H-01/H-02 y a REP-RN-01.
**No fusionar** hasta que el usuario apruebe el plan, H-01 esté verificado en dispositivo y la revisión no tenga Critical/Important.

### Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| `appearance: none` deja el campo vacío o el selector no abre en iOS | Verificación en iPhone antes de fusionar; si falla, contingencia opción 2 (wrapper) y se replanifica. No se envía «a medias» |
| El icono de fecha se solapa con el texto en iOS | `padding-inline-end: 2.25rem` y medición; el icono es `background-image`, no un elemento que empuje el layout |
| El guard `@supports` no aplica en iOS o aplica en escritorio | Probar en iPhone y en Safari/Chromium de escritorio; si el guard falla, se replantea con una clase explícita solo en el control de fecha (sin tocar todas las pantallas) |
| El nombre del único salón contradice «título solo» | Es la decisión 1; si el usuario prefiere no mostrarlo, se elimina la línea y se acepta que el selector no aparezca con un solo salón |
| `PageHeader` con `meta` afecta otras pantallas | Prop opcional; `typecheck` + e2e; no se cambia el render sin `meta` |
| Texto largo desborda a 390 | Caso `2026-09-30` en la unitaria de render y revisión renderizada; `min-w-0`, sin truncar, la fila crece en alto |
| «Ver» como píldora pierde contraste con primario amarillo | `secondary` (muted/foreground) y revisión D-25 con primario alternativo; si no convence, `bg-primary/10` + `text-primary-on-page` solo si el contraste medido alcanza |
| El PR se mezcla con V6a o con el deploy | Rama desde `main`; `git diff main -- package.json pnpm-lock.yaml prisma` vacío; no se toca `.worktrees/v6a-comprobantes` |

### Fuera de alcance

- Instalar WebKit/Playwright iOS o añadir un navegador al CI: el bug no se reproduce en WebKit de escritorio.
- `overflow-x: hidden` en `main` o cualquier «solución» que oculte el síntoma.
- Rediseñar Inicio, las próximas citas/eventos o el selector del shell.
- Nuevas cifras, reportes o permisos.
- Cambios de spec, decisiones o producto.
- Tocar `../crmsalones` o `../villanovenasur`.

### Aprobación necesaria antes de codificar

- [x] H-01: opción 1 (`appearance: none` solo iOS + iconos propios) y contingencia opción 2.
- [x] H-02: línea de alcance con 0/1 salón; sin línea con más de uno; KPI sin `hint`; «Ver» en píldora `secondary`; `<time>` accesible.
- [x] Un solo PR en `v6a-ajustes` desde `main`.

Las Tasks 1–3 están implementadas y las Tasks 4–5 ejecutadas en lo que no depende de un dispositivo físico. El estado exacto de las pruebas está en `docs/status.md`.

### Estado de ejecución (2026-10-23)

Rama `v6a-ajustes`, worktree `.worktrees/v6a-ajustes`.

| Comprobación | Resultado |
|---|---|
| `pnpm check:versions` | OK (sin cambios de dependencias) |
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | 0 errores, 4 warnings previos (`prettier.config.mjs` y `alt-text` en los 3 layouts de PDF) |
| `pnpm test` | 332/332 en 60 archivos |
| `pnpm docs:check` | OK |
| `pnpm build` | exit 0 (dentro del `webServer` de Playwright) |
| `pnpm test:e2e` | **59/59** (incluye build). La BD de pruebas se restauró antes con `prisma migrate reset` en `TEST_DATABASE_URL` porque tenía las plantillas sembradas vacías; no era un fallo de H-01/H-02 |
| Revisión renderizada P | 390/1280, claro, oscuro y primario amarillo; sin desborde horizontal y tarjeta dentro del viewport (`.superpowers/v6a-ajustes/render/`) |
| `pnpm test:db` | No ejecutado: no hay cambios de esquema, migraciones ni servicios |

**Implementado, no verificado en esta sesión:** H-01 en iPhone físico (Safari y Chrome, claro y oscuro, cada formulario) y la revisión renderizada A/V de H-02, además del caso largo `miércoles 30 de septiembre de 2026` en pantalla. La revisión P a 390/1280 en claro, oscuro y primario amarillo está hecha (`.superpowers/v6a-ajustes/render/`). Sin las comprobaciones pendientes no se declara el PR cerrado.

---

## H-03 — Profundidad del calendario

### Síntoma

En el mes, el título, las acciones, la leyenda y los días se leen como una sola capa. No hay una superficie principal que agrupe el calendario, ni celdas que se distingan del fondo. La referencia (imagen generada del 2026-10-24) separa tres niveles: fondo de la aplicación, tarjeta del mes, y piezas internas (carril Mes/Agenda, píldora del mes, leyenda, día).

### Causa raíz

`/calendario` pintaba el contenido directo sobre `Page`, sin superficie. `MonthGrid` era una retícula de bordes (`border-t` / `border-l`), la leyenda era texto suelto y el nombre del mes era un `h2` sin fondo. El primario de relleno (Mes, Nueva reserva) sí destaca, pero no hay escala de elevación.

No es un fallo de datos ni de ocupación. Es jerarquía visual.

### Evidencia

Captura del producto en el teléfono (2026-10-24) frente a la imagen de referencia. La captura real muestra el shell de siempre (iniciales de la empresa, salón, «Todos», «Salir» y la barra inferior). La referencia además inventa una cabecera de producto «Cita Ágil» y pinta la barra inferior con el azul de relleno; eso no forma parte de este hallazgo.

### Alcance

Solo la vista de calendario (mes y agenda), en el checkout local de `main`.

- Nivel 0: el fondo de página que ya existe (`--background`).
- Nivel 1: `Surface` (`src/components/ui/surface.tsx`), radio `rounded-3xl` (~22 px), `bg-card`, sombra suave y anillo. Envuelve la cabecera, el mes y la agenda.
- Nivel 2: celdas del día y leyenda con `bg-background`; carril Mes/Agenda con `bg-muted` (`appearance="soft"`, solo en esta pantalla); nombre del mes en píldora.
- Nivel 3: segmento activo y «Nueva reserva» con `bg-primary` y sombra corta. Iconos de Mes, Agenda y el más de la reserva.

El día de hoy lleva un tinte `bg-primary/10`. El día abierto lleva anillo interior `ring-primary-on-page`, para no usar un contorno que sobresalga y vuelva a provocar arrastre horizontal.

`SegmentedControl` gana `appearance` e `icon` opcionales. Citas y Mensajes siguen en `outline` y no cambian de aspecto.

### Por qué no se detectó

La revisión de V5.5 midió estructura, foco y 44 px, no la escala de superficies. El calendario nunca pasó por una superficie de nivel 1.

### Propuesta

Aprobada por el usuario el 2026-10-24 con la imagen de referencia: que el mes se vea con esa jerarquía de profundidades.

No se copia de la imagen:

- La cabecera centrada «Cita Ágil» ni el botón circular: el shell ya identifica a la empresa.
- Un chevron en «Octubre 2026»: no hay selector de mes; el mes se mueve con anterior, siguiente y Hoy.
- El color de la barra inferior. El indicador usa `primary-on-page` para seguir leyéndose cuando el primario de relleno no contrasta sobre el fondo. Cambiarlo es otro hallazgo, de todo el shell.

Tampoco se migra el resto de pantallas. `Surface` queda como pieza reutilizable para cuando se estandarice el mismo lenguaje.

### Verificación

En esta sesión, con la app en local (`next dev`, empresa en esquema claro):

| Vista | Ancho | Arrastre horizontal | Notas |
|---|---:|---|---|
| Mes | 390 | no (`scrollWidth` = `clientWidth`) | celda del día de hoy: 44.3 px de ancho |
| Mes | 1280 | no | la retícula y el resumen del día comparten la superficie; en `lg` se ven los nombres |
| Agenda | 390 | no | el segmento Agenda queda elevado sobre el carril |
| Día libre (`?dia=2026-10-23`) | 390 | no | abre la captura; Cerrar, Guardar borrador y Bloquear siguen ahí |

No verificado: esquema oscuro (haría falta cambiar el esquema de la empresa), iPhone físico, ni la revisión con primario alternativo.

### Estado

**Implementado** en el checkout local de `main` y **revisado en Chromium** a 390 y 1280 en claro. Sin cambio de spec, permisos, rutas ni esquema. El shell no se tocó.

---

## H-04 — Jerarquía de las filas de citas y eventos

### Síntoma

En Inicio, «Próximas citas» y «Próximos eventos» ponen el nombre, la fecha larga, la hora o el estado y el salón en líneas del mismo cuerpo. En la agenda del calendario el encabezado del día («Lunes 2 De Noviembre De 2026») compite con el nombre: `capitalize` vuelve mayúscula cada palabra, incluida «De». No se distingue de un vistazo qué texto es el que hay que leer.

### Causa raíz

La fila es un enlace de tres líneas de texto, sin diferencia de tamaño ni de superficie. La fecha completa (`formatLongDate`) ocupa la línea secundaria junto con la hora o el estado. En la agenda, el día es un `h3` con `capitalize` encima de filas planas.

No cambia quién aparece ni a dónde lleva el enlace. Es jerarquía visual.

### Evidencia

Capturas del 2026-10-24: agenda en el teléfono, Inicio con citas y eventos, y la imagen de referencia (bloque de fecha, nombre grande, línea secundaria, salón, chevron).

### Alcance

`ScheduleRow` (`src/components/ui/schedule-row.tsx`), usado en:

- Inicio: próximas citas y próximos eventos. Cada sección va en un panel (`bg-muted/50`) y cada fila es una tarjeta. «Ver todas» y «Ver todos» llevan chevron.
- Agenda del calendario: las filas van hundidas dentro de la superficie del mes (H-03). Se quita el encabezado con `capitalize`.

El bloque de fecha muestra mes (`OCT`), día grande y día de la semana (`VIE`). Es decorativo (`aria-hidden`). La fecha completa sigue en un texto solo para lectores. La cita conserva hora, tipo, vendedor y salón. El evento conserva estado y salón. El nombre del cliente es el texto principal.

No se tocan Pendientes, la lista de Citas ni la ficha del cliente.

### Por qué no se detectó

H-02 ordenó la cabecera de Inicio y el KPI. Las listas de abajo se quedaron como texto corrido. La agenda no se revisó como lista escaneable.

### Propuesta

Aprobada por el usuario el 2026-10-24 con la imagen de referencia, para entrar en el mismo cambio que H-03 antes del merge.

### Verificación

Unitaria `tests/unit/schedule-row.test.ts`: 1/1. La fecha completa queda en texto de lector; el bloque muestra `OCT`, el día y `VIE`.

En Chromium, empresa en claro, sin arrastre horizontal (`scrollWidth` = `clientWidth`):

| Vista | Ancho |
|---|---:|
| `/inicio` | 390 y 1280 |
| `/calendario?vista=agenda` | 390 |

El nombre largo de la agenda parte en varias líneas dentro de la fila. No verificado en oscuro ni en iPhone.

### Estado

**Implementado** y revisado en Chromium. Publicado en `main` (`ee0a975`) y en staging. Sin cambio de spec, permisos, rutas ni esquema.

---

## H-05 — Escala única de radio, espacio y elevación

### Síntoma

Inicio y el calendario ya separan fondo, tarjeta y fila. El resto de la app sigue en listas de línea (`border-t`) y en `Card` de 10 px sin sombra. En la misma Inicio, Pendientes queda con el estilo viejo al lado de las filas nuevas.

### Causa raíz

No hay tokens con nombre para radio ni para el ritmo. `--radius` vale 10 px y de ahí salen `rounded-lg` (10), `rounded-xl` (~14), `rounded-2xl` (~18) y `rounded-3xl` (~22). El espacio es la escala de Tailwind (múltiplos de 4), pero cada pantalla elige `gap-2`, `gap-3`, `gap-6`, `p-3` o `px-4` sin una regla. La separación se hace de tres maneras: línea, anillo o sombra.

### Dónde se ve desalineado

| Pantalla | Qué se ve | Pieza |
|---|---|---|
| Inicio, Pendientes | Lista de línea junto a las tarjetas nuevas | `home-pending.tsx` |
| Inicio, KPI y fecha de hoy | `Card` de 10 px, sin la sombra de `Surface` | `home-sections.tsx`, `home-date.tsx` |
| Citas | Fecha larga como título y fila de línea; la hora y el nombre van juntos | `citas/page.tsx` |
| Clientes (móvil) | Nombre y teléfono en fila de línea, sin tarjeta | `data-list.tsx` |
| Detalle del evento | Pagos, precio, historial y documentos en filas de línea | `payments-tab.tsx`, `event-price-tab.tsx`, `event-history-tab.tsx`, `documents-tab.tsx` |
| Cita, avisos | Misma fila de línea | `citas/[id]/page.tsx` |
| Configuración, plantillas | Secciones separadas por línea | `template-form.tsx` |
| Calendario, mes | Ya usa `Surface` y celdas; el resumen del día y la captura siguen en texto plano | `day-sheet.tsx` |

El shell (cabecera, filtros, barra inferior) y las secciones de plantillas de WhatsApp siguen con línea. Los campos ya usan `rounded-control` (12 px), igual que el botón.

### Escala

Los tokens viven en `src/app/globals.css` (`@theme`): `rounded-surface|card|control|tile` y `gap|p|m-tight|related|inset|card|section|page`.

| Token | px | Uso |
|---|---:|---|
| `surface` | 24 | Panel de página (`Surface`, secciones de Inicio) |
| `card` | 16 | Fila, `Card`, carril del segmento |
| `control` | 12 | Botón, campo, segmento |
| `tile` | 12 | Bloque de fecha y celda del mes |
| `pill` | completo | Leyenda, «Hoy», píldoras |

| Espacio | px | Uso |
|---|---:|---|
| `tight` | 4 | Icono y texto |
| `related` | 8 | Entre filas |
| `inset` | 12 | Padding horizontal de `Surface` en móvil (la celda del mes se queda en 44 px) y de la fila |
| `card` | 16 | Padding de panel |
| `section` | 24 | Entre secciones; padding de `Surface` desde `md` |
| `page` | 32 | Entre bloques de Inicio en escritorio |

Clases compartidas en `surface.tsx`: `surfacePanelClass`, `listStackClass`, `raisedRowClass`, `raisedStackClass`, `insetRowClass`.

Aplicado en Pendientes, Citas (misma fila que Inicio), `DataList` (Clientes y Salones en móvil; la tabla de escritorio no cambia), Pagos, Precio, Historial, Documentos, avisos de la cita y el resumen del día.

### Verificación

Pendiente de la revisión en el servidor local. Unitarias de clases y de la fila de agenda.

### Estado

**Implementado en el checkout local**, para ver si se lee uniforme. No está en staging. Sin cambio de rutas ni de datos.
