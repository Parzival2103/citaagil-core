# Panel y reportes

> Estado: Disponible en parte (V0: Inicio; V6a: abonos por revisar; V6b: tarjetas de cobros y flujo neto y pendientes ampliados; V7: reportes y CSV; V8: lista de arranque) · Revisado: 2026-10-24 contra `4bf9087` · Fuente: spec §2.1 (fila Panel y reportes), §4.2, §4.3, §7.2 (Inicio, Reportes), §8.4, §8.5, D-14, D-20, CA-8

## Qué resuelve

Quien administra el salón quiere abrir la aplicación y saber, de un vistazo, cómo va el mes y qué necesita su atención hoy, y poder sacar reportes que no se contradigan entre sí. Inicio reúne las cifras del mes y los pendientes; Reportes responde preguntas como cuánto se cobró en octubre, cuánto se vendió para noviembre o cuánto falta por cobrar en los próximos 30 días, y se pueden descargar en un archivo CSV.

Una parte de esta función ya está disponible y otra aún no. Inicio muestra «Eventos del mes», las próximas citas y los próximos eventos; al Propietario y al Administrador, las tarjetas «Cobros del mes» y «Flujo neto del mes» (REP-RN-12) y la sección «Pendientes» (REP-RN-04). Los reportes descargables y el resto de cifras del panel son de V7. Lo marcado como Planeado aún no está disponible, describe lo aprobado y puede cambiar.

## Quién puede hacerlo

| Acción                                                                                                                                  | Propietario           | Administrador      | Vendedor                            |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------ | ----------------------------------- |
| Ver Inicio: tarjeta de fecha, atajos, «Eventos del mes» y próximas citas y eventos (Disponible, V0 a V6a)                                  | Sí, todos los salones | Sí, en sus salones | Sí, en sus salones                  |
| Ver «Cobros del mes» y «Flujo neto del mes» en Inicio (Disponible, V6b)                                                                 | Sí                    | Sí, en sus salones | No                                  |
| Ver las demás tarjetas de cifras de Inicio (Planeado, V7)                                                                               | Sí                    | Sí, en sus salones | Un panel propio (por definir, H-37) |
| Ver ventas por vendedor en Inicio (Planeado, V7)                                                                                        | Sí                    | Sí, en sus salones | No                                  |
| Ver los pendientes de Inicio (Disponible, V6a y V6b; ver REP-RN-04)                                                                     | Sí                    | Sí, en sus salones | No                                  |
| Abrir Reportes y exportar CSV (Planeado, V7)                                                                                            | Sí                    | Sí, en sus salones | No                                  |

El permiso para ver reportes (`report.read`) ya existe en el código para el Propietario y el Administrador, sin pantalla. Para el panel propio del Vendedor no hay permiso definido.

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Reglas

- **REP-RN-01** Disponible (V0; ampliada en V5.5, V6a y los ajustes de la prueba en dispositivo de 2026-10-23). Inicio es la pantalla a la que se llega al entrar (la raíz del sitio redirige a ella). Muestra el título «Inicio», una tarjeta con la fecha de hoy (mes y día de la semana abreviados, el día grande, «Hoy» con el día largo y un icono de calendario), ofrece «Nueva reserva» y «Agendar cita» y muestra la cifra «Eventos del mes» con un botón «Ver», «Próximas citas» y «Próximos eventos». El alcance no se repite en la cabecera: con más de un salón lo dice el selector del shell; con un solo salón, su nombre aparece bajo el título; sin salones, «Sin salones asignados». La tarjeta no explica qué estados suman la cifra; esa explicación vive en este catálogo y en el spec. El Propietario ve todos los salones; el Administrador y el Vendedor, solo los asignados. El Propietario y el Administrador ven además «Pendientes» (REP-RN-04); el Vendedor no. Fuente: spec §4.2, §7.2 (Inicio). Ver ACC-RN-03.
- **REP-RN-02** Planeado (V7). Inicio mostrará tarjetas, cada una con una etiqueta de texto y un número: eventos del mes, próximas 5 citas, próximos 5 eventos, cobros del periodo y pendiente a 7 y a 30 días. El Propietario y el Administrador verán además ventas por vendedor y flujo neto. No habrá gráficas en la primera versión. Puede cambiar. Fuente: spec §2.1, §2.2, §7.2 (Inicio).
- **REP-RN-03** Planeado (V7). Cada cifra y cada reporte tendrá una fórmula explícita y una definición de una línea, para que dos pantallas no den números distintos del mismo dato. Las cifras se calculan al abrir la pantalla con los movimientos ya registrados; no se guardan. Puede cambiar. Fuente: spec §2.1, §5.2 (I-04), §7.2 (Reportes).
- **REP-RN-04** Disponible (V6a; ampliado en V6b) · Planeado (V7). Los pendientes de Inicio son solo del Propietario y el Administrador. Desde V6a: «Abonos por revisar (n)» (lleva a Cobros, en el mismo salón si Inicio tiene uno elegido; CAJ-RN-18) y «Apartado vencido con abono en revisión» (lleva al evento; PAG-RN-35). Desde V6b se suman «Eventos con comisión sobre la base (n)» (lleva al evento; COM-RN-09) y «Mensajes inciertos (n)» (lleva a Mensajes filtrado). Sin ningún pendiente, la sección no aparece. Los demás (apartados vencidos con abono cobrado, confirmados con anticipo insuficiente y PDF fallidos) siguen solo en la cabecera de cada evento o en Documentos (H-23) y son Planeado (V7). Fuente: spec §7.2 (Inicio), D-14, CA-3; alcance de V6a (decisión 5) y V6b (decisión 16). Ver CAL-RN-11, PAG-RN-14 y DCM-RN-14.
- **REP-RN-12** Disponible (V6b). Inicio muestra al Propietario y al Administrador dos tarjetas del mes en curso, con el mismo alcance de salón que el selector del shell: «Cobros del mes» (abonos menos anulaciones, devoluciones y sus anulaciones, por fecha efectiva, sin gastos ni comisiones) y «Flujo neto del mes» (suma de todos los movimientos visibles en la caja, incluidos gastos y pagos de comisión). El Vendedor no las ve. Fuente: spec §7.2 (Inicio), §8.5; alcance V6b (decisión 16). Ver CAJ-RN-01 y CAJ-RN-02.
- **REP-RN-05** Planeado (V7). Los reportes distinguen la fecha del evento de la fecha del cobro. El flujo del periodo se cuenta por la fecha efectiva de cada movimiento de dinero (ver CAJ-RN-02), y la venta contratada, por la fecha del evento, solo con eventos Confirmados o Realizados. Un evento de noviembre con abonos en octubre aparece en el flujo de octubre y en la venta contratada de noviembre. Puede cambiar. Fuente: spec §8.5, CA-8.
- **REP-RN-06** Planeado (V7). El flujo del periodo se presenta en total y separado por método (efectivo, transferencia y otro). El flujo neto del periodo es lo que entró menos lo que salió en ese periodo, con los mismos movimientos de la caja. Anular hoy un abono de octubre no cambia octubre; la corrección se ve en el periodo actual (CAJ-RN-03). Puede cambiar. Fuente: spec §8.5, CA-8, CA-18.
- **REP-RN-07** Planeado (V7). El pendiente a 7 y a 30 días suma lo que falta cobrar (lo exigible menos lo cobrado) de los eventos activos cuya fecha cae en esa ventana. Puede cambiar. Fuente: spec §8.5, CA-8. Ver PAG-RN-16.
- **REP-RN-08** Planeado (V7). El resultado operativo de un evento es lo cobrado menos los gastos del evento menos la comisión generada. No incluye los gastos generales y nunca se llama «utilidad». Puede cambiar. Fuente: spec §8.5.
- **REP-RN-09** Planeado (V7). La ocupación es los días o turnos vendidos entre los días o turnos vendibles; los vendibles son los días por los turnos del salón menos los bloqueos administrativos. Puede cambiar. Fuente: spec §8.5. Ver CAL-RN-20.
- **REP-RN-10** Planeado (V7). Cada reporte tiene un botón «Exportar CSV». Solo lo usan el Propietario y el Administrador, y el archivo contiene únicamente los salones que la persona puede ver; lo de otros salones no se revela. El archivo usa UTF-8 con marca de orden de bytes, fechas locales en formato ISO e importes en pesos con dos decimales. Los movimientos registrados con fecha pasada se distinguen por su fecha de captura. Puede cambiar. Fuente: spec §4.3, §7.2 (Reportes), §8.4, §8.5, D-20.
- **REP-RN-11** Planeado (V8). Mientras el onboarding no esté completo, Inicio mostrará una lista de pasos pendientes para el Propietario. Puede cambiar. Fuente: spec §7.2 (Onboarding).

## Límites actuales

- **Inicio con pocas cifras**: «Eventos del mes», «Cobros del mes», «Flujo neto del mes» y las listas de próximas citas y eventos. Ventas por vendedor, pendientes restantes y reportes son de V7.
- **La propuesta visual `/prototipo/inicio` no es la pantalla de producto**: la ve solo el Propietario, únicamente en instalaciones en modo `dev` o `rehearsal`, y usa datos de ejemplo. Muestra cifras como «Gastos del mes», «Comisiones pendientes» y «Depósitos por regresar» que el spec no define de esa forma (H-37).
- **Pendientes parciales**: apartados vencidos con abono cobrado, confirmados con anticipo insuficiente y PDF fallidos solo en cada evento (H-23).
- **Selector de salón en Inicio**: filtra las listas y los pendientes (con más de un salón); el spec prevé «Todos» o un salón también para las demás cifras (V7).
- **Sin reportes ni CSV**: el menú «Más», que agruparía Reportes, está deshabilitado y dice «(próximamente)».
- **Sin gráficas** en la primera versión (spec §2.2).
- **Panel del Vendedor sin definir**: el spec solo dice «Panel propio» (H-37).

## Dónde se ve

- Inicio (`/inicio`): tarjeta de fecha, atajos, «Eventos del mes», «Cobros del mes», «Flujo neto del mes», próximas citas y eventos y, para el Propietario y el Administrador, «Pendientes» (REP-RN-04). El alcance va en el selector del shell (o en el nombre del único salón). Planeado (V7): las demás cifras y reportes.
- Menú «Más» → Reportes: Planeado (V7). Hoy «Más» está deshabilitado en Calendario y Clientes.
- Exportación: `GET /api/exports/{report}` con rango de fechas y salón. Planeado (V7); no existe.
- Propuesta visual (no producto): `/prototipo/inicio`, solo Propietario y solo en `dev` o `rehearsal`.

## Referencias

- Spec del producto §2.1, §2.2, §4.2, §4.3, §5.2, §7.2, §8.4, §8.5; decisiones D-14, D-20 (en [docs/decisions.md](../decisions.md)); criterios CA-3, CA-8, CA-18.
- Plan maestro: [V7 Panel y reportes](../superpowers/plans/2026-10-12-cita-agil-master-plan.md). Alcance V6b (tarjetas y pendientes de Inicio): [Caja, gastos y comisiones](../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md).
- Páginas relacionadas: [Caja, gastos y cobros](caja-gastos-cobros.md), [Pagos y saldo](pagos-y-saldo.md), [Calendario y disponibilidad](calendario-y-disponibilidad.md), [Acceso y equipo](acceso-y-equipo.md).
- Pruebas: `tests/unit/calendar-format.test.ts` (abreviaturas de mes y día), `tests/unit/home-date.test.ts` (tarjeta accesible y fecha larga), `tests/unit/home-kpis.test.ts` (cifra sin explicación) y `tests/e2e/v5.5-front.spec.ts` (Inicio); `tests/e2e/layout-mobile.spec.ts` recorre `/inicio` a 390 px. Las cifras de la propuesta visual se prueban en `tests/unit/prototype-kpis.test.ts`. Lo Planeado no tiene prueba porque no existe.
