# Decisiones aprobadas — Cita Ágil

Índice para agentes. El contrato completo (invariantes, fórmulas, matrices) vive en el spec. Si este archivo y el spec discrepan, gana el spec y se corrige aquí.

Spec: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r25).

## Cómo usar este archivo

- No copies párrafos del spec. Cada fila apunta a la sección que manda.
- Una decisión nueva se escribe primero en el spec (D-xx) y luego se indexa aquí.
- Los B-xx de r3 ya están cerrados; no reabrirlos en una tarea.

## Producto e instalación

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-01 | Single tenant. Una instalación = una empresa. Mismo repo e imagen. | Evita `tenant_id`, selector de empresas y membresías. Operar N clientes es repetir Compose, no compartir base. | §1.3, §6.5 |
| D-22 | Demo en instalación separada (`APP_MODE=rehearsal`, seed propio). Sin `isDemo`. | Los datos de ejemplo no pueden mezclarse con una instalación real ni exigir un fork. | §7, §10 |
| D-24 | El plan y los topes están en el `.env`. El Propietario no enciende áreas. No hay cobro dentro de la app. | La misma imagen sirve a Starter, Plus y Max; quien opera el servidor fija el plan. | §1.3, §2.3 |
| D-28 | Alta y cambio de dominio en un paso (`alta-cliente.sh`, `dominio-cliente.sh`): puerto desde 3100, DNS comprobado antes del certificado, Propietario por enlace de un solo uso, un canónico y alias con 301, vhost de alias editado en archivo y en el sqlite de CloudPanel. | Seis pasos a mano repetidos por cliente; dominios propios y subdominios en el mismo VPS. | V9 §6 |
| D-29 | Consola del operador en el VPS, solo en `127.0.0.1` y por túnel ssh: ve las instalaciones, lanza alta, actualización, enlace del Propietario, cambio de dominio y baja (con confirmación escrita; r15) con los scripts de `scripts/ops/`, reintenta un trabajo fallido con los mismos datos, simula y publica la página pública desde `/root/landing-work/<cliente>/` (r18; Apagar fuera de la consola), da de alta el WhatsApp de una instalación con los secretos por entrada estándar (r19), gestiona las plantillas de documentos (r20, D-32) y guarda la ficha comercial fuera de la app. Solo conteos y configuración no secreta; nunca datos de los clientes del salón. | Agilizar las altas sin abrir a internet un panel con poder de root. | §1.3, §2.3, §10 |
| D-30 | Importador del sistema anterior: CSV canónico, mapa de valores por sistema y `pnpm cli import` (simulación y carga idempotente por clave de origen) en una instalación que todavía no opera. Escribe el estado final por las funciones `import…` de los módulos con el actor `cli:import`; no genera comisión, recibos ni contratos (r16). | Que un cliente nuevo migre sin captura manual y sin romper invariantes. | §1.3, §2.2, §4.4, §5.1, I-10, §6.4 |
| D-31 | Página pública por instalación en `/`: fotos, espacios, paquetes «desde», amenidades, reglas, ubicación, WhatsApp y consulta de disponibilidad fecha por fecha con sugerencias. Única lectura sin sesión; sin clientes, eventos, importes ni lista de fechas ocupadas; límite por IP. La carga el operador con `pnpm cli landing load` (r17). Suma una cotización rápida con el catálogo marcado como público, calculada en el navegador sin guardar nada (r25). | Que el salón tenga su página y responda «¿tienen libre el sábado?» sin un chat. | §1.3, §2.2, §4.4, §5.1, I-10, §6.4, §7.2 |
| D-32 | Plantillas de documentos por instalación: el operador edita desde la consola, por instalación, el texto del contrato, el recibo y el estado de cuenta como `plantilla.txt` + `datos.json` (columna `document_templates.data`), con diseño v2 y foto v2; publicar crea la versión n+1 y lo emitido conserva la suya. El diseño base sigue fijo, la app no tiene editor y Starter lo rechaza. Cambia DCM-RN-20, amplía D-29 (consola) y sustituye «plantillas fijas» de V4 (r20; cambio aprobado por el usuario, 2026-11-15). | Cada salón usa las cláusulas de su contrato sin tocar el código; lo que no está en la base (WiFi, depósito, paquetes, tablas) viaja en el JSON junto a la plantilla. | §1.3, §8.2, §8.2.1, §10 |
| D-33 | Resultado del mes por fecha de evento: Cobros → Movimientos e Inicio muestran lo cobrado de los eventos del mes (abonos aceptados menos devoluciones, de cualquier fecha), los gastos de esos eventos y los gastos sin evento del mes, y la comisión generada; los abonos cobrados en el mes de eventos de otros meses van aparte, sin sumar. La caja sigue por fecha efectiva (D-18). | Un anticipo de un evento futuro es liquidez, no lo que el salón generó ese mes (en vns, entre el 24 % y el 63 % de lo cobrado cada mes). | §7.2, §8.5 |
| D-34 | El detalle de un evento o una cita lo ven el propietario, el administrador del salón y el vendedor asignado. Otro vendedor del mismo salón ve la tarjeta del calendario, de Inicio y de la ficha: cliente y, a la derecha, el vendedor, con salón, fecha, horario y estado. Esa tarjeta no abre el detalle ni muestra dinero, y no puede editarlo. La cita ajena sigue sin cliente. | Que un compañero con el mismo salón abra, cotice o cobre un evento ajeno. | §4.2, §4.3 |
| D-35 | El vendedor ve y da de alta a todos los clientes, y no edita sus datos ni su etapa. En la ficha solo ve abonos de eventos con detalle completo. | Que un vendedor cambie el teléfono o las notas de un cliente compartido, o vea lo cobrado en un evento de un compañero. | §4.2, §4.3 |
| D-37 | En un evento realizado, Propietario y Administrador agregan comentarios con autor y fecha; no se editan ni se borran. El vendedor asignado los ve. | Saber cómo salió cada evento sin sobrescribir las notas anteriores. | §4.3, CA-30 |
| D-02 | El salón es dimensión real; clientes y catálogos son compartidos. | La disponibilidad y los permisos son por espacio; el cliente no se duplica por salón. | §1.3 |

## Dominio y estados

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-03 | Ocupación por intervalo `[inicio, fin)` con exclusión PostgreSQL. Día/turnos son captura. | Cubre horarios, cruce de medianoche y buffers; un único por fecha no basta. | §1.3, I-02 |
| D-04 | Apartado explícito con vencimiento; el borrador no ocupa, pero no se crea ni se mueve a una fecha ya tomada. | La captura rápida y el cambio de la fecha de interés en Datos no acumulan interesados sobre un salón y una fecha que ya tienen un evento vivo o un bloqueo (L-0004 y L-0005). | §1.3, §3, §7.2 |
| D-13 | Etapa comercial, estado de reserva y saldo son ejes independientes. | Evita un pipeline que mezcla “lead”, “apartado” y “pagado”. | §1.3 |
| D-14 | Dinero recibido nunca libera ni regresa estado (B-01). | Un abono no puede perder la fecha ni “desconfirmar” solo. P/A deciden. | §3, CA-3 |
| D-15 | Pagos solo con ocupación; “Apartar y abonar” atómico (B-02). | No hay dinero huérfano sobre un borrador. | §3.4 |
| D-16 | Cargo por cancelación manual, default 0 (B-03). | Cada salón negocia; no hay penalización automática en v1. | §3.4 |
| D-17 | `COMPLETED` conserva ocupación; `EXPIRED` se puede re-apartar (B-04). | La historia de la fecha importa; un vencido no es un borrador nuevo sin rastro. | I-02, CA-14 |
| D-07 | Solapamiento de citas por vendedor, aviso bloqueante anulable por P/A. | La cita no ocupa el salón; el choque es de agenda del vendedor. | §1.3, CA-15 |
| D-23 | Zona horaria elegida en onboarding y bloqueada al crear la primera ocupación (B-10). | Recalcular `tstzrange` es trabajo de v1.1 (`cli change-timezone`). | §5.3 |

## Permisos y catálogo

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-05 | Rol define acciones; asignación usuario↔salón define alcance. P implícito en todos. | Un administrador no ve salones ajenos; el dueño no se reasigna. | §4 |
| D-20 | Catálogo solo P; V cotiza del catálogo sin importes libres; fuera de alcance no se revela nada (B-07). Solo P marca qué paquetes y servicios son públicos (apagado por omisión); solo eso sale en la cotización de la página pública (D-31, r25). | Evita precios inventados y fugas por conteos. | §4.2–4.3, §5.1 |
| D-26 | Con cobrado > 0, el vendedor agrega paquete o servicio del catálogo y no quita líneas. Quitar pide motivo de P/A. Confirmado sin abono sigue cerrado para el vendedor. | Lo vendido no se deshace solo; un extra de última hora no espera a un administrador. | §4.3 |
| D-27 | Transferencia y «Depósito u otro» llevan comprobante y nacen Pendientes hasta que P o A los acepta o rechaza; el efectivo cuenta al momento. Lo Pendiente no cuenta, no confirma, no genera comisión ni vence el apartado. La caja lo fecha por la fecha efectiva, no por el día de la aceptación (r7, V6a). | La contabilidad no trata como cobrado un depósito que nadie revisó. | §3.4, §3.6, §7.2, §8.5 |
| D-06 | Recordatorios de cita configurables; default los cuatro solo a personal. | El vendedor necesita el aviso; el cliente no se spamea de entrada. | §8.1 |
| D-21 | Plantilla `appointment.rescheduled`; no se reenvía `created` (B-08). | Reprogramar no es “cita nueva”. | §8.1, CA-19 |

## Dinero, caja y comisiones

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-11 | Centavos `bigint`, bps, half-up simétrico una vez por movimiento. | `number` no es dinero. | §5.6, CA-9 |
| D-12 | Pagos inmutables: anulación o devolución asignada. | Corregir un registro ≠ devolver dinero. | §5.5 |
| D-08 | Precio en líneas congeladas; descuento = línea negativa. | El catálogo puede cambiar; el evento no. | §5.1 |
| D-18 | Caja = vista de hechos fechados; cierre/arqueo en v1.1 (B-05). | El reporte diario basta para v1; un periodo bloqueado es otro producto. | §8.5 |
| — | Reportes de V7 (r8): venta = contratado de confirmados y realizados, por el vendedor actual; pendiente = apartado y confirmado, 7 y 30 fechas desde hoy; resultado operativo = vida del evento; ocupación por fechas, sin cifra en turnos; CSV con `;` y coma decimal. | Dos pantallas no pueden dar números distintos del mismo dato. | §7.2, §8.4, §8.5 |
| D-19 | Tasa del evento congelada y no editable en v1; base comisionable ≤ contratado (B-06). | El sobrepago no genera comisión. El usuario exigió el tope (no era la recomendación inicial). | §5.6, CA-12 |
| D-36 | La comisión se anota al cobrar y se paga desde el día del evento (confirmado o realizado). Un cancelado no suma; lo pagado de más se descuenta después. | Antes del evento todavía se puede cancelar y no se debe pagar. | §5.4, §5.6, CA-12 |
| D-09 | Lanzamiento: núcleo + comisiones + gastos/caja + onboarding. | Alcance cerrado en brainstorming. | §2 |

## Documentos, avisos y operación

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-10 | Prisma 7.10 + Better Auth 1.7; Next 16.4; pg-boss; PDF react-pdf; calendario encapsulado. | Prisma 8 RC rompe adaptador y transacciones; Redis no está justificado. | §6.2 |
| — | PDF en dos fases (snapshot + render async). | El render no puede tumbar el abono. | §8.2, CA-20 |
| — | WhatsApp vía adaptador; Lebytek o `FakeProvider`; idempotencia 24 h. | La entrega del proveedor es incierta. | §8.1 |
| — | WhatsApp: segundo proveedor Green API (`idempotent: false`) junto a Lebytek; cada instalación usa uno y manda desde su número. Un envío incierto con un proveedor sin idempotencia no se reintenta solo ni con «Reintentar»: solo se concilia a mano. El operador da de alta proveedor, instancia y token desde la consola (secretos por entrada estándar) y el Propietario vincula el teléfono con un QR en Configuración → WhatsApp (`whatsapp.connect`, Max). Cambio aprobado por el usuario el 2026-11-15 (r19). | Cada salón avisa desde su propio número sin editar el `.env` a mano, y repetir un envío incierto en un proveedor sin clave de idempotencia puede mandar el mismo aviso dos veces. | §8.1, §4.3, §10 |
| — | Imagen única; scripts por instalación; ventana de mantenimiento en upgrade. | Operación repetible sin panel central. | §10 |

## Apariencia (r4)

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-25 | Sistema visual centralizado + personalización de marca por instalación (solo P) **antes** de las pantallas de negocio. Aprobación visual de Inicio, Calendario y Detalle (móvil y escritorio) es puerta de V1. | Evita hex de marca en cada pantalla y retrabajo cuando el dueño cambie color o logo. Contraste verificable; tokens desde la primera pintura. | §7.1, CA-25, CA-26 |

## Cerradas desde preguntas B-xx (no reabrir)

B-01→D-14 · B-02→D-15 · B-03→D-16 · B-04→D-17 · B-05→D-18 · B-06→D-19 · B-07→D-20 · B-08→D-21 · B-09→D-22 · B-10→D-23.

Detalle de cada pregunta: spec §11.1.

## Aún diferibles (no son bloqueo de V0)

O-02 `autoIssueContract` (V4) · O-04 formato de folio (V4) · O-05 destino externo de respaldos (cerrado en V9: hosting del operador, cifrado) · O-06 LTS exacta de Node 24 y versiones ESLint/Prettier (V0).

## Garantía de daños (r35)

| ID | Decisión | Motivo | Spec |
|---|---|---|---|
| D-38 | La garantía de daños es dinero en custodia, fuera del saldo: entra y sale de caja, solo lo retenido cuenta como ingreso y un apartado que la tiene en juego no vence. | Meterla como abono inflaba cobrado, anticipo y comisión; dejarla fuera de la app descuadraba la caja. | §3.4, §3.6, §5, §8.5, CA-31 |
