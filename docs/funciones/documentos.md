# Documentos

> Estado: Disponible (V4; revisión del abono en el recibo: V6a) · Revisado: 2026-10-23 contra `d02af66` · Fuente: spec §8.2, §7.2, §4.3, D-24, D-27, CA-6, CA-20, alcance de V6a

## Qué resuelve

Cada abono recibe su recibo, cada reserva confirmada puede tener su contrato y, en cualquier momento, el equipo puede sacar un estado de cuenta. Los tres son PDF con folio, listos para descargar o mandar al cliente por WhatsApp desde el celular. Lo que dice un documento queda fijo al emitirse: si después cambia un precio, el documento ya entregado no cambia. Si el PDF falla o se pierde el archivo, se vuelve a generar igual que antes, con el mismo folio.

## Quién puede hacerlo

| Acción                                                                 | Propietario | Administrador      | Vendedor           |
| ---------------------------------------------------------------------- | ----------- | ------------------ | ------------------ |
| Ver, descargar y compartir recibos, contratos y estados de cuenta      | Sí          | Sí, en sus salones | Sí, en sus salones |
| Recibo de un abono (se emite solo al registrar el abono)               | Sí          | Sí, en sus salones | Sí, en sus salones |
| Emitir el contrato a mano (Confirmado o Realizado, si no hay contrato) | Sí          | Sí, en sus salones | Sí, en sus salones |
| Emitir una nueva versión del contrato (Confirmado, con motivo)         | Sí          | Sí, en sus salones | No                 |
| Generar un estado de cuenta (cualquier estado menos Borrador)          | Sí          | Sí, en sus salones | Sí, en sus salones |
| «Reintentar» un PDF que no se pudo generar                             | Sí          | Sí, en sus salones | Sí, en sus salones |
| Encender o apagar el contrato automático                               | Sí          | No                 | No                 |

El contrato automático y el recibo no los emite una persona al azar: salen de registrar el abono o de confirmar la reserva (ver DCM-RN-01 y DCM-RN-06). El worker solo genera el PDF; no emite documentos (DCM-RN-23).

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Un documento se emite de una vez; lo que cambia es el estado de su PDF, que la pantalla muestra con estas palabras. No es lo mismo que la revisión del abono que dice el recibo (DCM-RN-02).

```mermaid
stateDiagram-v2
    [*] --> Generando : se emite el documento
    Generando --> Listo : el sistema genera el PDF
    Generando --> NoSeGenero : cuatro intentos fallidos
    NoSeGenero --> Generando : Reintentar
    Listo --> Regenerando : archivo faltante o alterado al descargar
    Regenerando --> Listo : el sistema lo vuelve a generar
    Regenerando --> NoSeGenero : cuatro intentos fallidos
```

| Desde               | Hacia                        | Quién                            | Qué lo dispara                                                                                        |
| ------------------- | ---------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| (emisión)           | Generando…                   | P, A, V (o confirmar la reserva) | Registrar un abono, confirmar con contrato automático, «Emitir contrato», «Generar estado de cuenta». |
| Generando…          | Listo (Descargar, Compartir) | Sistema (worker)                 | El PDF queda escrito y verificado.                                                                    |
| Generando…          | No se pudo generar           | Sistema (worker)                 | Cuatro intentos fallidos seguidos.                                                                    |
| No se pudo generar  | Generando…                   | P, A, V                          | Botón «Reintentar».                                                                                   |
| Listo               | Se está regenerando          | Sistema                          | Alguien descarga y el archivo ya no está o no coincide con lo emitido.                                |
| Se está regenerando | Listo / No se pudo generar   | Sistema (worker)                 | Igual que al emitir.                                                                                  |

## Reglas

- **DCM-RN-01** Cada abono genera su propio recibo en la misma operación que lo registra, con folio `R-000123`. Hay un recibo original por abono: registrar el mismo abono dos veces (por ejemplo, repetir el envío) no genera un segundo recibo. El recibo se ve en la pestaña Pagos, debajo de su abono, y en la pestaña Documentos, sección Recibos. Fuente: spec §3.6, §8.2, CA-4.
- **DCM-RN-02** El recibo dice «Revisión del abono: Pendiente», «Aceptado» o «Rechazado». Un abono en efectivo sale «Aceptado». Uno con comprobante sale «Pendiente»; al aceptarlo o rechazarlo se emite un recibo nuevo, con folio nuevo, que sustituye al anterior: el anterior sigue disponible como versión anterior. El motivo del rechazo no se imprime. Los recibos emitidos antes de V6a siguen diciendo «Pendiente» (eran de prueba y no se corrigen). Fuente: spec §7.2, D-27. Ver PAG-RN-32 a PAG-RN-34.
- **DCM-RN-03** El recibo (en la mitad superior de una hoja carta) trae: folio y fecha de emisión, empresa con su logo, cliente, evento y salón, el importe en número y con letra («CINCO MIL PESOS 00/100 M.N.»), método, fecha del abono, referencia, el saldo después del abono (pendiente y a favor), quién registró y la revisión. Fuente: spec §8.2, alcance V4.
- **DCM-RN-04** Si el abono se anula, su recibo no desaparece ni cambia: la lista lo marca «Recibo de pago anulado el … · R-000123» y el PDF sigue disponible. Fuente: spec §8.2, D-12.
- **DCM-RN-05** Un abono registrado antes de que existieran los documentos muestra «Sin recibo»; no hay forma de generarlo después. Fuente: alcance V4 (decisión 14).
- **DCM-RN-06** El contrato se emite solo cuando la reserva queda Confirmada, ya sea porque un abono llegó al anticipo mínimo o porque el Propietario o el Administrador usaron «Confirmar sin anticipo». Sale una sola vez por evento, aunque dos abonos lleguen a la vez. Esto depende del interruptor «Emitir el contrato automáticamente al confirmar» (Configuración, Empresa; solo el Propietario; viene encendido; ver CFG-RN-03). Con el interruptor apagado no se emite solo: en un Confirmado o Realizado sin documentos la pestaña dice «Aún no hay documentos. Usa Emitir contrato.», y en un evento que todavía no está confirmado, «Aún no hay documentos. Con el evento confirmado, usa Emitir contrato.». Con el interruptor encendido y sin documentos, dice «Aún no hay documentos. El contrato se emite al confirmar el evento.»; en un Cancelado, solo «Aún no hay documentos.». Fuente: spec §3.2, §8.2, O-02, alcance V4.
- **DCM-RN-07** ⚠ difiere del spec. «Emitir contrato» permite emitirlo a mano al Propietario, al Administrador y al Vendedor, cuando el evento está Confirmado o Realizado y todavía no tiene contrato. Fuera de esos estados dice «El contrato se emite cuando el evento está confirmado o realizado». Si ya existe uno dice «Este evento ya tiene contrato. Para cambiarlo, emite una nueva versión.». El spec no limita los estados en que se emite (§4.3). Ver H-29. Fuente: spec §4.3, §8.2, alcance V4 (decisión 10).
- **DCM-RN-08** «Nueva versión» (Propietario y Administrador) sustituye al contrato vigente con otro contrato de folio nuevo, solo con el evento Confirmado, y pide un «Motivo de la nueva versión» (de 3 a 500 caracteres). Antes de confirmar la pantalla avisa que el contrato anterior «queda sustituido; el nuevo tendrá folio nuevo». Los dos se siguen pudiendo descargar: el nuevo trae «Sustituye al contrato C-… emitido el …» y el anterior queda en «Versiones anteriores» con «Sustituido por C-…». Si el evento no está Confirmado dice «Una nueva versión del contrato solo se emite con el evento confirmado»; sin contrato previo, «Este evento aún no tiene contrato. Emítelo primero.». Fuente: spec §4.3, §8.2, CA-6.
- **DCM-RN-09** Contrato, estado de cuenta y recibo toman una «foto» de los datos al emitirse: empresa y logo, cliente, evento, líneas de precio, saldo, anticipo y fecha límite de liquidación. Si después se cambian los precios del catálogo, se agregan o se quitan líneas o cambia el texto de una plantilla, los documentos ya emitidos no cambian. Para reflejar lo nuevo hay que emitir otro (una nueva versión del contrato o un estado de cuenta nuevo). Fuente: spec §8.2, I-05, I-06, CA-6.
- **DCM-RN-10** ⚠ difiere del spec. El estado de cuenta se puede generar en cualquier estado menos Borrador («Agrega el precio del evento antes de emitir el estado de cuenta»). Cada vez que se pulsa «Generar estado de cuenta» sale un documento nuevo con folio nuevo, pero repetir el mismo envío no genera otro. Muestra el desglose de líneas, los movimientos con sus fechas («Abono · Efectivo», «Abono anulado», «Devolución», «Devolución anulada», o «Sin movimientos a la fecha.») y los totales de contratado, cobrado, pendiente y saldo a favor. El spec no limita los estados en que se genera (§4.3). Ver H-29. Fuente: spec §8.2, §3.4, alcance V4 (decisión 11).
- **DCM-RN-11** Los folios llevan una letra por tipo y seis dígitos: `C-000123` para contratos, `R-000123` para recibos y `E-000123` para estados de cuenta. Cada tipo cuenta aparte, sin reiniciar cada año. Puede haber saltos en la numeración (por ejemplo, si una operación falló después de reservar el número). Fuente: spec §8.2, O-04, alcance V4.
- **DCM-RN-12** Emitir un documento no espera al PDF: la operación (el abono, la confirmación) termina primero y el PDF se genera aparte. Mientras tanto la pantalla dice «Generando…» y se actualiza sola cada 3 segundos, hasta un minuto; después avisa «El recibo tarda más de lo normal.» (en Pagos) o «Un documento tarda más de lo normal.» (en Documentos) con un botón «Actualizar». Si el proceso que genera PDF estaba detenido, el abono se registra igual y el documento queda en «Generando…» hasta que el proceso vuelva (o hasta que el operador lo genere desde la consola). Fuente: spec §8.2, CA-20.
- **DCM-RN-13** Cuando el PDF está listo aparecen «Descargar» (abre el PDF en otra pestaña) y «Compartir». Si no se pudo generar, el documento dice «No se pudo generar» y aparece «Reintentar». Mientras se regenera dice «Se está regenerando». Fuente: spec §7.2, §8.2.
- **DCM-RN-14** El sistema intenta generar cada PDF hasta cuatro veces. Si los cuatro fallan queda «No se pudo generar» y cualquier persona con acceso al evento puede pulsar «Reintentar», que da cuatro intentos nuevos. Fuente: spec §8.2, CA-20.
- **DCM-RN-15** Si al descargar el archivo ya no existe, o no es el mismo que se generó, el documento pasa a «Se está regenerando» y se vuelve a generar con los mismos datos, la misma plantilla y el mismo folio. El archivo regenerado es el mismo documento. El aviso al operador por un archivo alterado queda por ahora en el registro del sistema. Fuente: spec §8.2, CA-20.
- **DCM-RN-16** Descargar respeta el alcance del usuario: quien no tiene el salón del evento recibe «Documento no encontrado», igual que si el documento no existiera. Quien no ha iniciado sesión no puede descargar. Un PDF que aún no está listo responde «Se está generando», «Se está regenerando» o «No se pudo generar», y el archivo se llama como su tipo y folio, por ejemplo «Recibo R-000123.pdf». Fuente: spec §4.1, §8.2, D-20, CA-1.
- **DCM-RN-17** Los documentos son de Plus y Max. Si el plan no los incluye, no se emiten el recibo ni el contrato. Lo ya emitido sigue guardado: se ocultan la pestaña Documentos y los recibos de la pestaña Pagos, y emitir a mano, descargar y reintentar se rechazan con «Tu plan no incluye documentos». Al volver a un plan que incluye documentos, lo guardado se muestra otra vez y se puede descargar. Fuente: spec §8.2.1, D-24. Ver CFG-RN-20 y CFG-RN-21.
- **DCM-RN-18** ⚠ difiere del spec. «Compartir» abre la hoja de compartir del teléfono con el PDF ya adjunto, junto con un texto breve: «Recibo R-000123 de <empresa> por $…», «Contrato C-000123 de <empresa>» o «Estado de cuenta E-000123 de <empresa>». Si el navegador no puede compartir archivos, descarga el PDF y, si el cliente tiene teléfono, abre WhatsApp en una pestaña nueva con ese texto y el chat del cliente (el teléfono de 10 dígitos se completa con la lada de México); la persona adjunta el PDF descargado. Sin teléfono, solo descarga. Si cierra la hoja de compartir, no se muestra error; si falla, dice «No se pudo compartir. Usa Descargar.». No se envía nada por la integración de WhatsApp de la aplicación. El spec solo describe la ruta de respaldo (abrir WhatsApp y adjuntar a mano). Ver H-29. Fuente: spec §8.2, alcance V4 (decisión 6).
- **DCM-RN-19** La pestaña Documentos agrupa tres secciones: Contrato (el vigente con folio y versión, y «Versiones anteriores» plegadas), Estados de cuenta (el más reciente primero) y Recibos. Cada tarjeta dice «Emitido el …» y, si lo hay, «Motivo: …». Sin contrato dice «Sin contrato.», sin estados «Sin estados de cuenta.» y sin recibos «Sin recibos.». Fuente: spec §7.2.
- **DCM-RN-20** Los textos del recibo, el contrato y el estado de cuenta son fijos: una plantilla por tipo, con el mismo diseño para todas las instalaciones, y no hay pantalla para editarlas. El contrato es un texto genérico en español con las cláusulas de objeto, precio, anticipo y liquidación, cancelación, cambio de fecha y responsabilidad, y una tabla de líneas con firmas. Las plantillas editables son Planeado, sin entrega asignada en el plan maestro; puede cambiar. Fuente: spec §7.2, alcance V4 (decisión 1).
- **DCM-RN-21** El logo de la empresa sale en el PDF solo si es PNG o JPEG; con un logo WebP el documento muestra solo el nombre de la empresa (ver CFG-RN-19). El documento conserva el logo que tenía al emitirse aunque después se cambie. Fuente: spec §7.1, alcance V4 (decisión 12).
- **DCM-RN-22** El contrato y el estado de cuenta tienen tamaño carta y reparten el contenido largo en varias páginas, con folio y número de página al pie. Fuente: alcance V4 (decisión 7).
- **DCM-RN-23** Los documentos los emiten personas: el sistema por sí solo (el worker o la consola) únicamente genera el PDF de un documento ya emitido. Fuente: spec §4.4, CA-23.

## Límites actuales

- **Editor de plantillas**: no existe; los textos son fijos (DCM-RN-20).
- **Recibo de un abono por revisar**: el renglón «Saldo después del abono» sigue saliendo en un recibo «Pendiente» o «Rechazado», aunque ese abono todavía no cuenta o no contó. Sin prueba automática propia; QA lo cubrirá.
- **Recibo de una devolución**: no existe; solo hay recibo por abono.
- **Envío automático del PDF por la integración de WhatsApp**: fuera de esta versión (spec §2.2). «Compartir» usa la hoja del teléfono o abre el chat para adjuntar a mano.
- **Alertas** de un PDF fallido o alterado, y su lista de pendientes en Inicio: Planeado (V7 y V9). Hoy quedan el aviso en pantalla («No se pudo generar») y el registro del sistema.
- **Abonos anteriores a los documentos**: sin recibo y sin respaldo (DCM-RN-05).
- **Nueva versión del contrato**: solo con el evento Confirmado; en un evento Realizado ya no se ofrece.
- **Contrato manual**: solo con el evento Confirmado o Realizado; en Apartado no se puede emitir.
- **Logo WebP**: no sale en los PDF (DCM-RN-21).
- **Decisiones del alcance de V4 sin volcar al spec**: ver H-29.

## Dónde se ve

- Detalle del evento (`/eventos/[id]`): pestaña Documentos (Contrato, Estados de cuenta, Recibos; botones «Emitir contrato», «Nueva versión», «Generar estado de cuenta») y, dentro de la pestaña Pagos, el recibo de cada abono.
- Descarga: `/api/documents/[id]`, que abren «Descargar» y «Compartir».
- Configuración, Empresa (`/configuracion/empresa`): sección «Documentos» con el interruptor «Emitir el contrato automáticamente al confirmar».
- Configuración, Apariencia (`/configuracion/apariencia`): el aviso del logo WebP.

## Referencias

- Spec del producto §2.1, §3.6, §4.1, §4.3, §4.4, §7.1, §7.2, §8.2; decisiones D-12, D-20, D-24 y D-27 (en [docs/decisions.md](../decisions.md)); criterios CA-1, CA-4, CA-6, CA-20 y CA-23; detalles diferibles O-02 y O-04 del spec §11.2.
- Alcance de la entrega: [V4 documentos](../superpowers/plans/2026-10-19-v4-documentos-scope.md). Planes: [V4a](../superpowers/plans/2026-10-19-v4a-documentos-implementation.md) y [V4b](../superpowers/plans/2026-10-19-v4b-documentos-implementation.md).
- Pruebas por regla:
  - DCM-RN-02 (revisión del abono): `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/db/register-payment-review.test.ts`.
  - DCM-RN-01 a DCM-RN-05 y DCM-RN-23: `tests/db/receipt-issue.test.ts`, `tests/unit/documents-domain.test.ts`, `tests/db/documents-queries.test.ts`, `tests/e2e/v4a-recibos.spec.ts`.
  - DCM-RN-06: `tests/db/auto-contract.test.ts`, `tests/e2e/v4b-documentos.spec.ts`.
  - DCM-RN-07 a DCM-RN-10: `tests/db/contract-statement.test.ts`, `tests/unit/documents-statement.test.ts`, `tests/e2e/v4b-documentos.spec.ts`.
  - DCM-RN-09: `tests/db/contract-statement.test.ts` (CA-6), `tests/db/documents-schema.test.ts`.
  - DCM-RN-11: `tests/unit/documents-domain.test.ts`, `tests/db/documents-schema.test.ts`.
  - DCM-RN-12 a DCM-RN-15: `tests/db/render-document.test.ts`, `tests/db/document-access.test.ts`, `tests/unit/documents-render.test.ts`, `tests/e2e/v4a-recibos.spec.ts`.
  - DCM-RN-16 y DCM-RN-17: `tests/db/document-access.test.ts`, `tests/db/contract-statement.test.ts`, `tests/db/receipt-issue.test.ts`, `tests/db/auto-contract.test.ts`.
  - DCM-RN-18: `tests/unit/documents-domain.test.ts` (texto y enlace `wa.me`). El comportamiento del navegador no tiene prueba automática.
  - DCM-RN-21 y DCM-RN-22: `tests/unit/documents-layouts.test.ts`.
  - DCM-RN-19 y DCM-RN-20: sin prueba automática propia; QA las cubrirá.
