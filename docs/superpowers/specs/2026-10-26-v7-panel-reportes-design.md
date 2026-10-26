# V7 Panel y reportes — alcance y diseño

> **For agentic workers:** este documento fija alcance, fórmulas y pantallas de V7. Aprobado por el usuario el 2026-10-26. El parche r8 ya está en el spec de producto. El plan ejecutable es `docs/superpowers/plans/2026-10-26-v7-panel-reportes-implementation.md`. **Un solo plan**, una rama, una puerta y un merge. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** El Propietario y el Administrador abren Reportes, eligen un mes y ven siete cifras que no se contradicen entre sí, cada una con su definición y su CSV. Inicio suma lo que falta cobrar a 7 y a 30 días y tres pendientes que hoy solo viven en el evento.

**Architecture:** No hay tablas nuevas ni escrituras. Las fórmulas viven en `src/modules/reports/`, que ya lee la vista `cash_movements`. La pantalla, la tarjeta de Inicio y cada CSV llaman a la misma función. Reportes es un Server Component: `requireCtx()` → `can(ctx, 'report.read')` → consultas. La descarga es `GET /api/exports/{report}` con `authorize` y el mismo alcance. El mes y «hoy» se calculan en `src/lib/time` con `Company.timeZone`.

**Tech Stack:** El de V0–V6b. Sin dependencias nuevas. Sin migración.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r8, aplicado el 2026-10-26) §2.1 (Panel y reportes), §4.2, §4.3, §7.2 (Inicio, Reportes), §8.4, §8.5, §9.2 (CA-1, CA-8, CA-13, CA-18, CA-25). Catálogo: `docs/funciones/panel-y-reportes.md`. Depende de V6b (en `main`).

## Decisiones de alcance (acordadas con el usuario el 2026-10-26)

Las marcadas **[spec]** precisan §7.2, §8.4 u §8.5. Quedaron en el parche r8, aplicado el 2026-10-26.

1. **Una sola entrega.** Los siete reportes, el CSV de cada uno, el CSV de movimientos y lo de Inicio descrito abajo. El panel propio del Vendedor queda fuera (H-37).
2. **Una pantalla, siete bloques.** `/reportes`, dentro de «Más», para quien tiene `report.read`. Arriba, el mes (anterior y siguiente; abre en el mes en curso) y el salón de la cabecera. Cada bloque tiene una definición de una línea, la cifra y «Exportar CSV». El detalle que cabe en el mes se ve en la página. El archivo repite esas filas.
3. **El salón es el de la cabecera.** Con un salón elegido, los gastos generales y los pagos de comisión (salón nulo) quedan fuera, igual que en Cobros. Con «Todos», el Propietario los ve. El Administrador sigue viendo solo sus salones: una fila de salón nulo nunca le aparece (`inScope`).
4. **El periodo de pantalla es el mes [spec].** Los botones mandan el primer y el último día de ese mes. El handler lee `from` y `to` como fechas locales de la empresa, desde el inicio de `from` inclusive hasta el inicio del día siguiente a `to` exclusive. El pendiente a 7 y 30 días ignora ese rango y cuenta desde hoy.
5. **Venta contratada [spec].** Suma lo contratado (Σ de líneas vigentes) de eventos `CONFIRMED` o `COMPLETED` cuya `eventDate` cae en el mes. Se calcula al abrir, con el precio vigente. `HOLD`, `QUOTED`, `DRAFT`, `EXPIRED` y `CANCELLED` quedan fuera.
6. **Ventas por vendedor [spec].** Los mismos eventos y el mismo importe, agrupados por el `sellerId` actual. Sin vendedor, la fila se llama «Sin vendedor». Orden: importe descendente. Cambiar el vendedor mueve la venta en este reporte. La comisión ya anotada no se mueve: sigue en el resultado operativo, con los asientos del evento.
7. **Pendiente a 7 y 30 días [spec].** Entran `HOLD` y `CONFIRMED`. La ventana corta es hoy y los 6 días siguientes (7 fechas). La larga es hoy y los 29 días siguientes (30 fechas). Lo de 7 días está dentro de lo de 30. El importe es `pendiente` (§3.4): lo exigible menos lo cobrado, sin bajar de cero. Un abono `PENDING_REVIEW` no lo reduce. `COMPLETED`, `CANCELLED`, `EXPIRED`, `QUOTED` y `DRAFT` quedan fuera. El CSV lista los de la ventana de 30 con pendiente mayor a cero.
8. **Resultado operativo [spec].** Los mismos eventos que la venta contratada, una fila por evento, más la suma en pantalla. Cada fila usa toda la vida del evento: `cobrado` − gastos de ese evento − comisión generada. `cobrado` es abonos `POSTED` menos devoluciones `POSTED`. Los gastos son los del evento, netos de anulaciones. La comisión generada son los asientos con ese `eventId`: `ACCRUAL`, `REVERSAL`, `REFUND_ADJ` y `MANUAL_ADJ`. El nombre del bloque es «Resultado operativo».
9. **Ocupación [spec].** Una fila por salón del alcance. En `FULL_DAY` y `TIME_RANGE`, el numerador son las `eventDate` del mes con al menos un `CONFIRMED` o `COMPLETED`. El denominador son los días del mes menos los días cubiertos enteros por un `ADMIN_BLOCK` (desde el inicio local del día hasta el inicio del día siguiente, en la zona de la empresa). Un bloqueo de unas horas deja el día en el denominador. Se muestra «8 de 30» y el porcentaje entero más cercano; el medio sube (12,5 % queda en 13). Denominador cero: «Sin días vendibles» y el porcentaje vacío. En `SHIFTS` no hay porcentaje: «Este salón se renta por turnos y todavía no se aparta desde la app.» Con «Todos», cada salón lleva la suya. No hay un promedio único.
10. **Inicio [spec].** La tarjeta «Pendiente a 7 y 30 días» (P/A, `report.read`) va junto a «Cobros del mes» y «Flujo neto del mes». Muestra «A 7 días» y «A 30 días», con la misma función del bloque, y dice que cuenta desde hoy. En cero sigue visible. «Ver» abre `/reportes`. El Vendedor no la ve. «Ventas por vendedor» no es tarjeta de Inicio.
11. **Tres pendientes nuevos en Inicio [spec].** Solo P/A, debajo de los cuatro que ya existen, y solo si hay algo que mostrar. Sin ninguno, la sección sigue oculta. El salón de la cabecera los filtra.
    - Apartado vencido con abono: una fila por evento (`apartadoVencidoConAbono`). Cliente y fecha. Abre el evento.
    - Confirmado con anticipo insuficiente: una fila por evento (`anticipoInsuficiente`, también si se confirmó sin anticipo). Cliente y fecha. Abre el evento.
    - PDF fallido: una fila por documento con `renderStatus = FAILED` («No se pudo generar»). Tipo, cliente y fecha. Abre `/eventos/{id}?tab=documentos`. Con el módulo de documentos apagado, la fila no existe.
12. **Módulos apagados (D-24).** Con gastos o comisiones apagados, esos hechos no existen y la cifra sale en cero. La ocupación no depende de ellos. Lo ya registrado y visible en la caja sigue la regla de V6b.
13. **Fuera de V7.** Panel del Vendedor (H-37). Gráficas. Cierre de caja, arqueo y bloqueo de periodos (D-18). Rango libre en la pantalla (el handler sí acepta cualquier `from`/`to` válido). Promedio de ocupación entre salones. Documentos `MISSING` (archivo ya generado que falta o fue alterado) en los pendientes. El resto del backlog de V6.5 (políticas, catálogo, edición de salón, equipo, perfil). El pendiente a 7 y 30 días sale de ese backlog y entra aquí.

## Definiciones de una línea

| Bloque | Definición |
|---|---|
| Flujo del periodo | Dinero que entró y salió en el mes, por la fecha de cada movimiento, en total y por método. |
| Flujo neto del periodo | Lo que entró menos lo que salió en el mes, con los mismos movimientos. |
| Venta contratada | Lo contratado de eventos confirmados o realizados cuya fecha cae en el mes. |
| Ventas por vendedor | Esa misma venta, agrupada por el vendedor que el evento tiene ahora. |
| Resultado operativo | Lo cobrado del evento, menos sus gastos, menos la comisión generada. |
| Ocupación | Fechas con un evento confirmado o realizado, entre los días del mes que se podían vender. |
| Pendiente a 7 y 30 días | Lo que falta cobrar de apartados y confirmados desde hoy, a 7 y a 30 días. |

## Qué muestra cada bloque

El flujo, por método (Efectivo, Transferencia, Depósito u otro) y una fila Total: entradas, salidas y neto. Entrada es un movimiento positivo y salida uno negativo. El flujo neto es el neto de esa fila Total. En Inicio, «Cobros del mes» sigue siendo otra cifra: abonos, anulaciones y devoluciones, sin gastos ni comisiones.

La venta contratada es la suma y el número de eventos. Ventas por vendedor, resultado operativo y ocupación son la lista del mes. El pendiente muestra las dos sumas y dice que cuenta desde hoy.

Un mes sin datos deja la definición y cero. El flujo muestra sus cuatro filas en cero: no es una lista de movimientos. Listas vacías: «Sin eventos contratados en este mes», «Sin ventas de vendedores en este mes», «Sin resultado operativo en este mes». El pendiente sin deudas: «Sin eventos con saldo en los próximos 30 días». La ocupación siempre tiene una fila por salón. Sin salones asignados: «Sin salones asignados» y ninguna cifra.

La página usa el esqueleto y el error en lenguaje llano de Cobros. Los importes de pantalla usan el formato de dinero que ya existe.

## CSV

`GET /api/exports/{report}?from&to&venueId`. El `ctx` sale de la sesión. Sin sesión: 401. Sin `report.read`, o con un salón fuera de alcance: 403 y ningún archivo. `from` o `to` ausentes, ilegibles o con `from` posterior a `to`: 400 en lenguaje llano, salvo `pendiente`, que ignora el rango.

UTF-8 con marca de orden de bytes. Separador `;`. Fechas `2026-10-26`. Importes en pesos, dos decimales, coma decimal, sin separador de miles: `12500,00`. Encabezados en español. Sin identificadores internos. El nombre es `{reporte}-{mes}.csv`, con el mes de `from`. El del pendiente es `pendiente-{hoy}.csv`.

| Reporte | Archivo | Filas y columnas |
|---|---|---|
| `flujo` | `flujo-2026-10.csv` | Efectivo, Transferencia, Depósito u otro y Total. Método, entradas, salidas, neto. |
| `flujo-neto` | `flujo-neto-2026-10.csv` | Una fila: entradas, salidas, neto. |
| `venta-contratada` | `venta-contratada-2026-10.csv` | Una fila por evento: fecha, salón, cliente, vendedor, contratado. Sin fila de total. |
| `ventas-por-vendedor` | `ventas-por-vendedor-2026-10.csv` | Una fila por vendedor: vendedor, eventos, contratado. |
| `resultado-operativo` | `resultado-operativo-2026-10.csv` | Una fila por evento: fecha, salón, cliente, vendedor, cobrado, gastos, comisión generada, resultado. |
| `ocupacion` | `ocupacion-2026-10.csv` | Una fila por salón: salón, modo, fechas vendidas, fechas vendibles, porcentaje. Por turnos, cifras vacías. Sin días vendibles, porcentaje vacío. |
| `pendiente` | `pendiente-2026-10-26.csv` | Una fila por evento que debe, dentro de los 30 días: fecha, salón, cliente, estado, pendiente, en 7 días (`Sí` o `No`). |
| `movimientos` | `movimientos-2026-10.csv` | Una fila por movimiento, de la fecha efectiva más antigua a la más nueva: fecha efectiva, fecha de captura, tipo, método, importe con signo, salón, detalle. |

El botón «Exportar movimientos» está en el bloque de flujo. El tipo usa el texto de la caja («Abono», «Anulación de abono», «Gasto · Personal», «Pago de comisión · Ana»). El salón nulo se escribe «General». El detalle es el cliente y la fecha del evento. En un gasto sin evento es el concepto. En un pago de comisión es el beneficiario.

Un bloque en cero manda el archivo con encabezados y las filas en cero que la pantalla muestra. Una lista vacía manda solo el encabezado.

## Permisos y navegación

`report.read` ya es del Propietario y del Administrador. Reportes entra en «Más», después de Citas, solo para quien tiene ese permiso. El Vendedor no ve la entrada. `/reportes` directo, sin permiso, responde como Cobros: la página no existe. La descarga responde 403.

## Casos de uso (lenguaje llano)

Sirven de fuente para el catálogo, el manual, QA y la guía de producto. No sustituyen las fórmulas de arriba.

1. El propietario abre Reportes y ve el mes en curso. Pasa a octubre y compara lo que entró y salió, separado en efectivo, transferencia y depósito.
2. Un evento de noviembre que se abonó en octubre aparece en el flujo de octubre y en la venta contratada de noviembre.
3. La venta del mes es la suma de lo contratado de los eventos confirmados o ya realizados. Si el evento cambia de vendedor, la venta pasa al vendedor nuevo. La comisión que ya se había anotado se queda en el evento.
4. El resultado de cada evento es lo que el cliente ha pagado, menos lo gastado en ese evento, menos la comisión anotada. No incluye la renta del local ni el pago que ya se le hizo al vendedor.
5. La ocupación dice cuántos días del mes tuvieron un evento confirmado o realizado, y cuántos se podían vender. Un día bloqueado entero no cuenta como vendible. Un salón por turnos explica que todavía no se aparta desde la app.
6. En Inicio, «A 7 días» y «A 30 días» dicen cuánto falta cobrar de apartados y confirmados. Lo de la semana está dentro de lo del mes. Un abono que sigue en revisión no baja esa cifra.
7. Inicio avisa, uno por uno, el apartado vencido que ya tiene dinero, el confirmado que no cubre el anticipo y el PDF que no se pudo generar. Cada aviso abre ese evento.
8. El administrador ve los salones que tiene asignados. No ve los gastos generales ni los pagos de comisión.
9. El vendedor no ve Reportes, ni esas tarjetas, ni esos pendientes.
10. Exportar baja un archivo que Excel en español abre por columnas. El de movimientos trae, además, el día en que se capturó cada movimiento, para distinguir un registro hecho hoy con fecha del mes pasado.

## Pruebas

Sin base de datos: la ventana de 7 fechas cabe en la de 30; un bloqueo de día completo sale del denominador y uno de unas horas no; el porcentaje es el entero más cercano y el medio sube; el CSV lleva marca de orden de bytes, separador `;` e importe `12500,00`; un importe negativo conserva el signo.

Con PostgreSQL (`pnpm test:db`), el caso de CA-8: evento con fecha en noviembre y abonos en octubre. El flujo de octubre incluye esos abonos. La venta contratada de noviembre incluye el evento. Anular un abono en noviembre no cambia el flujo de octubre. El pendiente a 30 días es lo exigible menos lo cobrado de los apartados y confirmados de la ventana. El resultado operativo de ese evento usa lo cobrado, los gastos del evento y la comisión generada, y deja fuera el pago de comisión y el gasto general. Esos dos solo aparecen con «Todos» para el Propietario. Cambiar el vendedor mueve la venta por vendedor y deja los asientos en el evento. El Vendedor y un salón ajeno reciben 403 en el CSV. La tarjeta de Inicio y el bloque leen la misma función. Los tres pendientes salen de los indicadores que ya existen (`apartadoVencidoConAbono`, `anticipoInsuficiente`, documento `FAILED`).

Recorrido de punta a punta: el Propietario abre Reportes, ve los siete bloques y descarga un archivo. El Vendedor no ve la entrada y `/reportes` no existe. Teléfono (390 px) y escritorio. Vacío y con contenido. Cierre: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test`, `pnpm test:db` y `pnpm docs:check`. La revisión renderizada de la pantalla (carga, error, vacío, contenido extenso, móvil y escritorio) queda para quien usa el producto, como en V6b (D-25, CA-25).

## Documentación de la entrega

Al cerrar, según `docs/agent/playbook.md` → «Documentar una entrega»: `docs/funciones/panel-y-reportes.md` pasa las reglas de V7 a Disponible con las definiciones de este documento; manual, QA y guía de producto enlazan ahí, en lenguaje llano, a partir de los casos de uso. El plan maestro marca V7 al integrarla. `docs/status.md` se actualiza en el cierre, no en este documento.

## Cambios al spec (r8), aplicados el 2026-10-26

Precisiones ya volcadas en el spec, sin reescribir el resto de §8.5:

- §7.2 Inicio: la tarjeta de pendiente a 7 y 30 días y los tres pendientes de la decisión 11. «Ventas por vendedor» queda en Reportes.
- §8.4: separador `;`, coma decimal, sin separador de miles, además de UTF-8 con BOM y fechas ISO.
- §8.5: venta contratada = contratado de `CONFIRMED`/`COMPLETED`; ventas por vendedor = ese importe por `sellerId` actual; pendiente = `HOLD` y `CONFIRMED`, 7 y 30 fechas desde hoy inclusive; resultado operativo = la vida del evento (`cobrado` − gastos del evento − comisión generada); ocupación por fechas, con la regla de bloqueo de día completo y sin cifra en `SHIFTS`.
- CA-8: la venta de noviembre es el contratado; el pendiente a 30 días suma solo apartado y confirmado en la ventana; anular en noviembre no mueve octubre.
- El CSV de movimientos es el reporte `movimientos`, distinto del resumen `flujo`.

## Riesgos

- La ocupación por fechas trata un evento de dos horas igual que un día completo. Es la lectura acordada mientras no haya horario de apertura.
- `SHIFTS` no tiene cifra hasta que ese modo se pueda apartar (CAL-RN-24).
- Una edición posterior del precio o del vendedor cambia la venta contratada del mes ya mostrado, porque la cifra no se congela (§5.2, I-04).
