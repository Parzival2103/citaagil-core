# Planes por instalación — alcance y diseño

> **For agentic workers:** este documento fija el plan contratado de cada instalación (Starter, Plus, Max y los pasos sobre Max). Aprobado en conversación el 2026-10-28. El spec de producto todavía dice D-24 sin planes comerciales: se parchea cuando el usuario apruebe este archivo. El plan ejecutable se escribe después, con `writing-plans`. Sin código hasta ese plan.

**Goal:** Quien opera el servidor fija, en el `.env` de esa instalación, el plan de Cita Ágil y los topes de salones y usuarios. El Propietario no enciende ni apaga áreas. La misma imagen sirve para todas las instalaciones. No hay multitenant ni cobro dentro de la aplicación.

**Architecture:** `parseEnv` rechaza un plan o unos topes que no cuadren, y el proceso no arranca. Un solo módulo lee `PLAN`, `MAX_VENUES` y `MAX_USERS` y responde qué áreas están encendidas. La navegación, las acciones y el worker preguntan ahí. Dejan de leer `Settings.enabledModules`. Los abonos siguen siendo `Payment`. En Starter el precio es un renglón `BASE`. Los topes se aplican al crear un salón o un usuario vigente. Bajar de plan no borra filas.

**Tech Stack:** El de V0–V7. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Este diseño sustituye la frase de D-24 que prohíbe planes comerciales. Conserva una instalación por empresa, la misma imagen y la ausencia de panel de suscripciones. El onboarding de seis pasos (V8, §7.2) se diseña después y solo muestra los pasos del plan.

## Decisiones (acordadas el 2026-10-28)

1. **El paquete es el de Cita Ágil.** Starter, Plus y Max son lo que contrata la empresa del salón. El catálogo con el que esa empresa cotiza sus eventos (`Package` y `Service`) no cambia de nombre ni de reglas, salvo dónde se ofrece cada pantalla.
2. **Solo el archivo.** Tres variables en el `.env` de la instalación. No hay rol superadmin dentro de la aplicación ni pantalla para el Propietario. Los interruptores de Apariencia desaparecen.
3. **El plan parte el producto.** Starter ocupa la fecha y lleva una cuenta corta en el evento. Plus suma cotización, catálogo, anticipo que confirma solo, documentos, citas y Cobros. Max suma comisiones, gastos, reportes y avisos de WhatsApp.
4. **Topes fijos, y pasos solo sobre Max.** Starter es 1 salón y 3 usuarios. Plus es 3 y 8. Max es 5 y 20. Cada paso extra es 1 salón y 6 usuarios, con las mismas pantallas que Max. La tarifa de ese paso se cobra fuera de la aplicación.
5. **Bajar de plan no borra.** Los salones y los usuarios que ya existen siguen operando aunque pasen el tope nuevo, y no se crean más hasta volver a caber. Un área que el plan ya no incluye se oculta y el servidor rechaza usarla. Sus filas siguen guardadas y vuelven a verse al subir de plan.
6. **Desarrollo y demo ven Max.** El ejemplo local y la demo escriben Max 5/20. Una instalación de producción no recibe un plan por silencio: sin las tres variables no arranca.

## Áreas por plan

La base de los tres es empresa, marca, salones, equipo, clientes, calendario y la reserva que ocupa la fecha. Plus incluye la base y lo suyo. Max incluye Plus y lo suyo.

| Área | Starter | Plus | Max |
|---|---|---|---|
| Clientes, calendario, apartado | Sí | Sí | Sí |
| Un precio y abonos en el evento | Sí | Sí | Sí |
| Catálogo, cotización por renglones, anticipo que confirma solo | — | Sí | Sí |
| Recibos, contrato, estado de cuenta | — | Sí | Sí |
| Citas | — | Sí | Sí |
| Cobros (entradas, día, por revisar) | — | Sí | Sí |
| Comisiones | — | — | Sí |
| Gastos y caja | — | — | Sí |
| Reportes | — | — | Sí |
| Avisos de WhatsApp | — | — | Sí |

El calendario es el mismo en los tres. Las citas de Plus existen con los avisos apagados. Esas dos piezas ya están separadas hoy: las citas son núcleo y `notifications` solo envía.

## El archivo

```
PLAN=starter | plus | max
MAX_VENUES=<entero>
MAX_USERS=<entero>
```

`parseEnv` las exige junto al resto de la configuración. Web y worker leen el mismo `.env`. Si falta el plan, el valor no es uno de esos tres, o los topes no están en la tabla, el proceso no arranca y el mensaje nombra la combinación inválida. No hay un cuarto valor para apagar el producto. Bajar de plan es editar estas líneas y reiniciar. Detener el servicio queda fuera de este diseño.

| Plan | Salones | Usuarios |
|---|---:|---:|
| `starter` | 1 | 3 |
| `plus` | 3 | 8 |
| `max` | 5 | 20 |
| `max` con n pasos, n ≥ 1 | 5 + n | 20 + 6n |

Siete salones son `PLAN=max`, `MAX_VENUES=7`, `MAX_USERS=32`. Siete salones con 40 usuarios no arranca. Plus con 10 usuarios tampoco. Quien usa 4 salones lleva escrito el Max de 5 y 20: el tope es el techo, no los salones ya creados. `MAX_VENUES` por debajo de 5 con `PLAN=max` no arranca. Lo mismo para un tope de usuarios que no sea el de la fila.

`.env.example`, el entorno de desarrollo y la demo traen `PLAN=max`, `MAX_VENUES=5`, `MAX_USERS=20`. `install.sh` pide el plan y los topes para escribir el `.env`. Una instalación ya desplegada no arranca hasta que el operador agrega las tres líneas. No hay default en producción.

La tarifa por paso no se guarda.

## Cómo se aplica

Un módulo, `src/lib/plan.ts`, expone el plan ya validado y las preguntas «¿esta área está encendida?» y «¿cabe otro salón o usuario?». La navegación, los casos de uso y el worker lo usan. No se lee `Settings.enabledModules` para permitir o negar.

La columna `enabled_modules` se queda en la base. Apariencia deja de mostrar la sección «Módulos», deja de escribirla y «Restablecer» deja de volver a encender los cuatro. No hay migración.

Cada mutación de un área superior comprueba el plan en el servidor, con la misma `tx` y el mismo `authorize` de hoy, antes de escribir. Abrir la ruta a mano recibe el mismo rechazo. La navegación no muestra el destino.

Los avisos siguen el criterio actual del módulo apagado. El cron no hace nada si el plan no es Max. Un `reminders.send` que despierta en Starter o Plus deja el mensaje en `CANCELLED` con motivo `PLAN`. El motivo `PLAN` necesitó una migración nueva porque el check existente lo rechazaba; la migración de V5 ya aplicada no se editó.

Al crear un salón se cuentan los vigentes (`archivedAt` nulo). Al crear un usuario se cuentan los vigentes, y el Propietario cuenta. Llegar al tope rechaza el alta. Archivar libera un lugar. Un salón o un usuario que ya existía por encima del tope sigue operando: entra, y ese salón recibe reservas. No se elige cuáles quedan fuera.

Los abonos de Starter son filas `Payment`. Al subir a Plus, ese dinero ya está en el saldo. Bajar de plan no las borra.

## Cuenta corta de Starter

El precio es un solo renglón `BASE`, cantidad 1, descripción «Precio del evento». El contratado, el cobrado y el pendiente salen del cálculo que ya existe. No hay selector de catálogo ni descuento. En Starter el Vendedor puede guardar ese renglón. En Plus y Max vuelve D-20: el Vendedor cotiza con el catálogo y su tope de descuento. El renglón `BASE` que ya estaba se conserva. Los precios nuevos del Vendedor salen del catálogo.

El monto se anota desde el borrador. Mientras no hay un abono cobrado, quien puede editar el evento lo cambia. Con un abono ya cobrado, cambiarlo pide al Propietario o al Administrador y un motivo, como cualquier cambio de precio con dinero. No se agregan más renglones.

El abono solo después de apartar. En borrador se rechaza, como hoy. Pide importe, forma de pago y fecha. Queda `POSTED` al guardarse, en efectivo, transferencia o depósito. No pide comprobante y no nace `PENDING_REVIEW`. El comprobante y la cola «Por revisar» llegan con Plus, y solo para los abonos nuevos. Uno que ya nació `POSTED` en Starter sigue así.

Si quedó mal, el Propietario o el Administrador lo anula desde el evento. No se edita ni se borra. La devolución llega con Plus.

Sin abono cobrado, el apartado vence y la fecha se libera. Con algún abono cobrado, no se libera solo. Confirmar, con o sin abono, lo hace a mano el Propietario o el Administrador. Starter no confirma solo al llegar a un porcentaje.

Sin el renglón de precio se ve el cobrado y no el faltante. Con precio se ve cuánto pagó y cuánto falta. Si pagó de más, se ve el saldo a favor, con la misma fórmula de siempre.

En Políticas, Starter muestra las horas de apartado. El anticipo mínimo y el descuento máximo del vendedor aparecen desde Plus. Los días para liquidar y el interruptor del contrato automático también, porque alimentan documentos. En Starter el evento no muestra «Liquidar antes del …». Esos valores siguen guardados con el default de hoy.

## Navegación e Inicio

| Destino | Starter | Plus | Max |
|---|---|---|---|
| Inicio, Calendario, Clientes | Sí | Sí | Sí |
| Configuración (Propietario) | Empresa, Apariencia sin módulos, Políticas (horas), Salones, Equipo | Lo de Starter más anticipo, liquidación, descuento, Catálogo y el contrato automático en Empresa | Lo de Plus más plantillas de WhatsApp |
| Cobros | — | Sí, sin gastos | Sí, con gastos |
| Citas | — | Sí | Sí |
| Comisiones, Reportes, Mensajes | — | — | Sí |

Inicio:

- **Starter.** Tarjeta de fecha, «Eventos del mes» y próximos eventos. El pendiente de apartado vencido con abono, si lo hay.
- **Plus.** Lo de Starter, más próximas citas, «Cobros del mes» y los pendientes de abonos por revisar, anticipo insuficiente y PDF fallido.
- **Max.** Lo de Plus, más «Flujo neto del mes», «Pendiente a 30 días» y los pendientes de comisión y de mensajes inciertos.

Un pendiente de un área apagada no se muestra. La fila guardada sigue en la base.

## Errores

Área fuera del plan: `ForbiddenError` con «Tu plan no incluye documentos» (y el nombre del área: citas, Cobros, comisiones, gastos, reportes o avisos de WhatsApp). No se usa «Módulo apagado» ni un 500.

Tope de salones: «Tu plan permite 1 salón. Archiva uno para crear otro.» El número es `MAX_VENUES`. Tope de usuarios: «Tu plan permite 3 usuarios. Archiva uno para crear otro.» El número es `MAX_USERS`. Es validación, no un fallo interno.

Un PDF ya emitido sigue guardado. En Starter la descarga se rechaza con el texto del plan. Al volver a Plus se descarga otra vez.

## Pruebas

- `parseEnv` acepta Starter 1/3, Plus 3/8, Max 5/20, Max 6/26 y Max 7/32. Rechaza la ausencia de `PLAN`, Plus con 10 usuarios, Max con 4 salones, Max con 6 salones y 20 usuarios, y Max con 7 salones y 40 usuarios.
- La matriz de áreas de este documento, para los tres planes.
- En el tope no se crea otro salón ni otro usuario. Un archivado no cuenta. El Propietario cuenta. Un salón ya existente por encima del tope acepta un apartado.
- Starter: el abono sobre un apartado queda `POSTED` sin comprobante. En borrador se rechaza. Anularlo funciona. Recibo, cita, gasto y aviso se rechazan. El Vendedor guarda el renglón «Precio del evento» y no agrega un segundo renglón.
- Plus: documento y cita pasan. Gasto, comisión y aviso se rechazan. Un abono de transferencia nuevo pide comprobante y nace pendiente de revisión.
- Max: gasto, comisión y aviso pasan la compuerta del plan.

## Fuera de este diseño

- El recorrido de arranque de V8. Cuando se diseñe, lee este plan y omite los pasos de áreas apagadas.
- Cobrar la tarifa del paso, facturar la suscripción o mostrar precios.
- Soporte estándar, prioritario o personalizado.
- Google Calendar.
- Un cuarto plan con otra mezcla de áreas.
- Elegir, al bajar de plan, qué salones o usuarios dejan de operar.
- Borrar la columna `enabled_modules`.

## Texto que sustituye a D-24

Al aprobar este documento, D-24 en el spec de producto queda así:

> **D-24 Plan por instalación.** El mismo repo e imagen exponen todo el producto. Cada instalación declara en su `.env` el plan contratado (`PLAN=starter|plus|max`) y los topes `MAX_VENUES` y `MAX_USERS`. Starter es 1 salón y 3 usuarios: clientes, calendario, apartado, un precio y abonos en el evento. Plus es 3 y 8, y suma catálogo, cotización, anticipo que confirma solo, documentos, citas y Cobros. Max es 5 y 20, y suma comisiones, gastos, reportes y avisos de WhatsApp. Por encima de Max, cada paso suma 1 salón y 6 usuarios con las mismas áreas de Max (`5+n` salones y `20+6n` usuarios). Otra combinación no arranca. El Propietario no enciende áreas. `Settings.enabledModules` deja de autorizar. Un área fuera del plan se oculta, `authorize` la rechaza y el worker no envía sus avisos. Sus filas siguen guardadas. Los salones y usuarios que ya existían siguen operando aunque pasen el tope, y no se crean más hasta volver a caber. No hay forks, multitenant, ni cobro de la suscripción dentro de la aplicación. La tarifa del paso se cobra fuera.

La fila de no-objetivos que dice «sin planes comerciales» se ajusta en el mismo parche: el plan vive en el `.env` de la instalación; dentro de la aplicación no se cobra ni se administra una suscripción.
