# Cobros: resultado del mes por fecha de evento — diseño

**Estado:** borrador para revisión del usuario · 2026-11-24 · contrastado con `main` en `c324c7c` (1.2.0; la 1.3.0 está en `main` sin etiqueta).
**Versión objetivo:** sin migración, así que no fuerza una versión MENOR; entra en la siguiente publicación que el usuario decida.
**Relacionados:** spec `2026-10-12-cita-agil-single-tenant-design.md` §7.2, §8.5, D-18, D-24, D-27; `docs/funciones/caja-gastos-cobros.md` (CAJ-RN-02, CAJ-RN-13); `docs/funciones/panel-y-reportes.md` (REP-RN-02, 03, 05, 06, 12); hallazgo H-0030.

## 1. Problema y objetivo

Cobros e Inicio cuentan el dinero **por la fecha de cada cobro** (caja, D-18). Con los datos de vns (2026-11-24) entre el 24 % y el 63 % de lo que entra cada mes son anticipos de eventos de meses posteriores: es liquidez, no lo que el salón generó ese mes. En junio de 2026 entraron $182 mil a caja, pero sus 14 eventos cobraron $108 mil en total; en julio, los 27 eventos del mes cobraron $238 mil y solo $106 mil entraron dentro de julio. La cifra de caja no responde «¿cómo me fue este mes?» y las tarjetas «Cobros del mes» y «Flujo neto del mes» se leen como si lo hicieran.

Objetivo: que Cobros e Inicio muestren **lo que generaron los eventos del mes y los gastos del mes**, y que los abonos de eventos de otros meses se vean aparte, sin sumar. La caja real (arqueo, método, día) no se toca.

## 2. Decisiones tomadas con el usuario (2026-11-24)

| #   | Decisión                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1 | «Lo que generaron los eventos del mes» = **lo cobrado de esos eventos** (abonos aceptados menos devoluciones), sin importar cuándo entró. Se descartan lo contratado y lo cobrado solo dentro del mes.            |
| D-2 | Los abonos cobrados en el mes de eventos de otros meses van **aparte y sin sumar**, en un bloque plegado «Dinero de otros meses (liquidez)». No se ocultan: conservan su trazabilidad.                            |
| D-3 | Los gastos de un evento cuentan en **el mes del evento**; los gastos sin evento, en el mes de su fecha de gasto.                                                                                                  |
| D-4 | La comisión que se resta es **la generada por los eventos del mes**, igual que «Resultado operativo» de Reportes; no los pagos hechos en el mes.                                                                  |
| D-5 | Las tarjetas de Inicio pasan a la medida nueva. La caja real queda en Cobros → Por día y en el CSV de movimientos.                                                                                                |
| D-6 | Enfoque **1**: un segundo lente de lectura por fecha de evento sobre los mismos hechos. Se descarta mover la regla de fecha dentro de `cash_movements` (rompería el arqueo y D-18).                                |
| D-7 | En Movimientos, los **5 movimientos más recientes del mes**, del más nuevo al más viejo, y el resto agrupado por día (hallazgo H-0030).                                                                           |

## 3. Medidas de un mes M

Mes en la zona de la empresa, con el mismo alcance de salones de hoy.

- **Eventos del mes:** `eventDate` dentro de M, con estado Apartado (`HOLD`), Confirmado, Realizado o Cancelado. Borrador y cotizado no llevan dinero.
- **Cobrado de eventos del mes:** Σ abonos `POSTED` menos Σ devoluciones `POSTED` de esos eventos, de cualquier fecha. Un cancelado con anticipo retenido cuenta por lo retenido. Un sobrepago cuenta tal cual.
- **Gastos del mes:** Σ gastos `POSTED` ligados a esos eventos, más Σ gastos `POSTED` sin evento con `spentAt` en M. Los anulados no suman.
- **Comisión generada:** Σ asientos de comisión del evento que no son pago (`kind <> 'PAYOUT'`), como en `operatingResults`.
- **Resultado del mes** = cobrado − gastos − comisión (`operatingResult`).
- **Dinero de otros meses (liquidez):** abonos `POSTED` con `paidAt` en M cuyo evento tiene `eventDate` fuera de M, netos de sus devoluciones del mes. No entra en el resultado.
- Un evento reprogramado a otro mes se lleva su cobro y sus gastos. Un pago tardío de un evento pasado cambia el mes de ese evento, no el actual. Los pagos de comisión no son parte del resultado: viven solo en la caja (Por día).
- **Plan:** Plus ve solo «Cobrado de eventos del mes». Max suma gastos, comisión y resultado (como hoy con «Flujo neto»). Starter no tiene Cobros.

## 4. Pantallas

### 4.1 Cobros → Movimientos

- Selector de mes igual que hoy; ahora elige el **mes del evento**.
- Resumen: arriba «Resultado del mes» (Max) o «Cobrado de eventos del mes» (Plus), con sus líneas de cobrado, gastos y comisión generada, y la nota «Cuenta por fecha del evento; la caja real está en Por día». Se quita el desglose por método (queda en Por día).
- Lista del mes: abonos, anulaciones y devoluciones de los eventos del mes, y sus gastos, más los gastos sin evento del mes. Se ven los **5 más recientes** (fecha efectiva descendente; empate por fecha de captura descendente) y «Ver todos (N)» abre el resto agrupado por día: cada día plegado con su fecha, cantidad de movimientos y neto.
- Cada abono y gasto de evento dice la **fecha de su evento**. Los filtros de tipo y método siguen; sale la opción «Comisiones».
- Bloque plegado «Dinero de otros meses (liquidez)»: total y lista, con la nota «No entra en el resultado».
- Vacíos: sin eventos ni gastos del mes, «Sin movimientos en {mes}.» con enlace «Ver mes anterior».

### 4.2 Cobros → Por día

Sin cambios: caja real por fecha efectiva, desglose por método, «En efectivo debería haber…», 5 por día con «Ver N más» y su orden actual.

### 4.3 Inicio

«Cobros del mes» pasa a **«Cobrado de eventos del mes»** (Plus y Max) y «Flujo neto del mes» a **«Resultado del mes»** (Max). «Pendiente a 30 días» no cambia. Ambas tarjetas abren Cobros → Movimientos.

### 4.4 Reportes (Max)

«Flujo del periodo» se renombra **«Flujo de caja»** y sigue igual, con su CSV. «Resultado operativo» usa el mismo conjunto de eventos y suma el «Resultado del mes», de modo que Inicio, Cobros y Reportes coinciden (REP-RN-03).

## 5. Arquitectura

- **Sin migración** y sin tocar la vista `cash_movements`. La caja, el CSV de movimientos y Por día quedan igual.
- Una función de lectura `monthLens(ctx, { from, to, venueId? })` en `src/modules/reports` devuelve cobrado, gastos de evento, gastos sin evento, comisión generada y el dinero de otros meses. Inicio, Cobros y Reportes (y su CSV) llaman a esa única función; el resultado se calcula con `operatingResult` (nuevo dominio puro en `reports/domain`).
- La lista del mes sale de `cash_movements` unida a `events` para traer `eventDate`; los filtros del conjunto de eventos usan `eventDate` en texto con el mismo criterio de zona que `confirmedInRange`. `operatingResults` se ensancha al mismo conjunto de estados.
- **Permisos y planes:** las lecturas de Cobros exigen `cash.read` y el área Cobros, no el área Reportes. Gastos y comisión solo se calculan y se muestran con sus áreas (Max). El Administrador ve solo sus salones y no ve gastos generales ni pagos de comisión; el alcance viene de `scopeFilter(ctx)`, nunca del cliente (CA-1).
- Dinero en `bigint` (centavos) y cadenas en JSON; tiempo solo por `src/lib/time`. Sin `number` para importes.
- UI: `CashSummary` se reemplaza por un resumen del mes (el de Por día se queda); `MovementsView` gana el modo «mes» (5 recientes, días plegados, bloque de otros meses) y `MovementCard` muestra la fecha del evento; Por día conserva el modo actual. Tokens semánticos, objetivos táctiles de al menos 44 px y etiquetas además de color (D-25).

## 6. Errores y casos límite

- Evento cancelado sin dinero retenido: aporta 0 al cobrado; sus gastos siguen contando en su mes.
- Gasto anulado: no suma; su anulación no se ve en el resultado, solo en la lista y en la caja.
- Mes sin eventos y sin gastos: textos de vacío del apartado 4.1, sin cifras en cero a medias.
- Un evento sin salón no existe; los gastos sin salón (generales) son solo del Propietario.
- Un cambio de fecha del evento mueve su cobro y sus gastos de mes; la bitácora ya guarda el cambio.

## 7. Pruebas

- **Unitarias:** `operatingResult` con el nuevo conjunto; orden y agrupación de la lista; textos de vacío.
- **Base de datos (`pnpm test:db`):** un evento de otro mes pagado este mes (liquidez, no suma); un anticipo de un evento futuro; un pago tardío de un evento pasado; un cancelado con anticipo retenido; un gasto de evento y uno general; un gasto anulado; salones fuera de alcance para el Administrador; el Vendedor sin acceso; coincidencia de la cifra entre `monthLens`, Inicio y Reportes (CA-8, CA-13).
- **E2E:** Cobros e Inicio a 390 y 1280 px: los 5 recientes, «Ver todos», el bloque de otros meses plegado, las tarjetas de Inicio por plan.
- **Revisión renderizada** (AGENTS.md): carga, error, vacío y contenido extenso, en móvil y escritorio.

## 8. Alcance

**Entra:** la función `monthLens`, el resumen y la lista del mes, el bloque de otros meses, las tarjetas de Inicio, el renombrado y la alineación de Reportes, los tests y la documentación del área (funciones, manual, QA, técnica y glosario), con `pnpm docs:check` en verde.

**No entra:** cambios a la vista `cash_movements`, a Por día o al CSV de movimientos; exportar el nuevo resultado a un CSV propio fuera de Reportes; contratado y por cobrar como cifras nuevas; cierre de caja (D-18, v1.1); un selector para elegir entre lentes.

## 9. Cambios al spec y a las reglas

- Spec: revisión **r27** que precisa §7.2 (Cobros, Inicio, Reportes) y §8.5, y la decisión **D-33** «Resultado del mes por fecha de evento; la caja sigue por fecha efectiva». D-18 y la vista de caja no cambian. R-08, R-13, CA-8 y CA-13 exigen que Inicio, Cobros y Reportes den la misma cifra.
- Reglas: se precisan CAJ-RN-02, CAJ-RN-13, REP-RN-02, 03, 05, 06 y 12 y se agregan reglas del resultado del mes y del dinero de otros meses. El spec solo lo edita el coordinador con aprobación del usuario.
- Hallazgo H-0030 queda cubierto por este diseño; conviene descartarlo en la bandeja para que `/orquestar` no lo ejecute dos veces.
