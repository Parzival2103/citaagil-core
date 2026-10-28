# Pagos y saldo

> Estado: Disponible (V3; comprobante y revisión: V6a) · Revisado: 2026-10-23 contra `d23f404` · Fuente: spec §3.4, §3.6, §4.3, §7.2, D-11, D-12, D-14, D-15, D-27, CA-4, CA-16, CA-17, alcance de V6a

## Qué resuelve

Cada reserva lleva su propia cuenta: cuánto se contrató, cuánto se ha cobrado y cuánto falta. El equipo registra los abonos del cliente, corrige un abono mal capturado y devuelve dinero cuando hace falta, siempre con la fecha, el método y la persona que lo hizo. El sistema calcula el saldo con esos movimientos y, cuando el abono llega al anticipo mínimo, confirma la reserva solo. Nada se edita ni se borra: un error se corrige con un movimiento nuevo que queda a la vista.

## Quién puede hacerlo

| Acción                                                                     | Propietario | Administrador      | Vendedor                             |
| -------------------------------------------------------------------------- | ----------- | ------------------ | ------------------------------------ |
| Ver los abonos de un evento, su saldo y los abonos del cliente en su ficha | Sí          | Sí, en sus salones | Sí, en sus salones                   |
| Registrar un abono (Apartado vigente, Confirmado o Realizado)              | Sí          | Sí, en sus salones | Sí, en sus salones, con fecha de hoy |
| Registrar un abono con fecha anterior a hoy                                | Sí          | Sí, en sus salones | No                                   |
| «Apartar y abonar» (desde Borrador o Cotizado)                             | Sí          | Sí, en sus salones | Sí, en sus salones                   |
| «Re-apartar y abonar» (desde Vencido, con motivo)                          | Sí          | Sí, en sus salones | No                                   |
| «Extender y abonar» (Apartado, también si ya venció, con motivo)           | Sí          | Sí, en sus salones | No                                   |
| Cobrar el cargo de un evento Cancelado                                     | Sí          | Sí, en sus salones | No                                   |
| Anular un abono                                                            | Sí          | Sí, en sus salones | No                                   |
| Devolver dinero de un abono                                                | Sí          | Sí, en sus salones | No                                   |
| Anular una devolución                                                      | Sí          | Sí, en sus salones | No                                   |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Pagos no cambia el estado de la reserva, salvo en un caso: un abono que llega al anticipo mínimo confirma un Apartado vigente (ver PAG-RN-12). Anular o devolver dinero nunca mueve el estado (PAG-RN-14). Lo que sí tiene ciclo propio son los abonos (con comprobante, primero «En revisión») y las devoluciones.

```mermaid
stateDiagram-v2
    [*] --> AbonoVigente : Registrar abono en efectivo
    [*] --> AbonoEnRevision : Registrar transferencia o deposito con comprobante
    AbonoEnRevision --> AbonoVigente : Aceptar
    AbonoEnRevision --> AbonoRechazado : Rechazar con motivo
    AbonoVigente --> AbonoAnulado : Anular abono
    AbonoVigente --> AbonoVigente : Devolver parte o todo
    [*] --> DevolucionVigente : Devolver de un abono
    DevolucionVigente --> DevolucionAnulada : Anular devolucion
```

| Desde                  | Hacia              | Quién                                                          | Qué lo dispara                                                                                                                              |
| ---------------------- | ------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| (alta)                 | Abono vigente      | P, A, V (V solo con fecha de hoy y donde PAG-RN-02 lo permite) | «Registrar abono», o la casilla «Registrar abono ahora» al apartar, extender o re-apartar.                                                  |
| Abono vigente          | Abono anulado      | P, A                                                           | «Anular abono de $…» con «Motivo de la anulación» y «Confirmar anulación». No se puede si el abono tiene devoluciones vigentes (PAG-RN-22). |
| (alta)                 | Devolución vigente | P, A                                                           | «Devolver de este abono» y «Confirmar devolución». Baja el disponible del abono; el abono sigue vigente.                                    |
| Devolución vigente     | Devolución anulada | P, A                                                           | «Anular devolución de $…» con «Motivo para anular la devolución» y «Confirmar anulación de la devolución».                                  |
| (alta con comprobante) | Abono en revisión  | P, A, V (V solo con fecha de hoy)                              | «Registrar abono» con Transferencia o «Depósito u otro» y «Comprobante (imagen o PDF)»; el abono no cuenta como cobrado.                    |
| Abono en revisión      | Abono vigente      | P, A                                                           | «Aceptar» y «Confirmar aceptación» en Cobros; cuenta como cobrado y su recibo dice «Aceptado».                                              |
| Abono en revisión      | Abono rechazado    | P, A                                                           | «Rechazar» con «Motivo del rechazo» en Cobros; no cuenta y queda en la lista.                                                               |

## Reglas

- **PAG-RN-01** Si el evento es Borrador, Cotizado o Vencido, la pestaña Pagos no muestra el formulario «Registrar abono» y explica «Aparta la fecha y registra el abono en el mismo paso.». El dinero solo entra a una reserva que ya ocupa el salón: para un Borrador o una Cotización se usa «Apartar y abonar». Fuente: spec §3.4, D-15.
- **PAG-RN-02** ⚠ difiere del spec. Se puede registrar un abono en Apartado vigente, Confirmado y Realizado. En un Cancelado solo lo registran el Propietario y el Administrador, y solo hasta el cargo por cancelación que falta cobrar: más allá dice «El abono no puede pasar del cargo pendiente ($…)»; el Vendedor ve «Solo un administrador cobra el cargo de un evento cancelado.». Un abono en un Cancelado no confirma nada. El spec no lista el Cancelado entre los estados que admiten abono. Ver H-27. Fuente: spec §3.4, D-15, D-16.
- **PAG-RN-03** «Apartar y abonar» aparta la fecha y registra el abono en un solo paso, desde la pestaña Datos del detalle: la casilla «Registrar abono ahora» cambia el botón a «Apartar y abonar». Si el abono falla, tampoco queda apartada la fecha. «Re-apartar y abonar» (desde Vencido) y «Extender y abonar» (sobre un Apartado) son del Propietario y del Administrador y piden motivo. Hoy esta combinación solo se ofrece en el detalle del evento, no en la hoja de captura rápida (ver EVT-RN-02 y H-07). Fuente: spec §3.2, §3.4, §7.2, D-15, CA-3. Ver CAL-RN-14.
- **PAG-RN-04** Si el apartado ya venció y el dinero entra, el Vendedor no puede abonar y ve «El apartado venció. Pide a un administrador que lo extienda junto con el abono.». El Propietario y el Administrador ven «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».». Abonar a un Vencido se hace con «Re-apartar y abonar» (PAG-RN-03). Fuente: spec §3.4, D-15, CA-3.
- **PAG-RN-05** Un abono lleva importe, método (Efectivo, Transferencia o Depósito u otro), fecha efectiva (PAG-RN-08), referencia opcional (hasta 120 caracteres) y nota opcional (hasta 500). Sin método dice «Elige un método». La lista muestra, por ejemplo, «Transferencia · Nombre de quien lo registró · SPEI 778». Fuente: spec §5.1, §7.2.
- **PAG-RN-06** Disponible (V6a). Las transferencias y los depósitos (el método «Depósito u otro») llevan comprobante y nacen «En revisión»: no cuentan como cobrado ni confirman la reserva hasta que un Propietario o un Administrador los acepta. El efectivo cuenta al momento y no lleva comprobante. Lo registrado antes de V6a no pasó por revisión: sigue contando. Fuente: spec §7.2, D-27; alcance de V6a (decisiones 2, 3 y 4).
- **PAG-RN-07** El importe se escribe como texto decimal, por ejemplo `4500`, `4,500.50` o `$4500.5`, con un máximo de 2 decimales. Si está vacío dice «Escribe el importe»; si no es un número, «Importe inválido»; con más de 2 decimales, «Máximo 2 decimales»; negativo, «El importe no puede ser negativo»; cero, «El importe debe ser mayor que cero»; arriba de $100,000,000,000.00, «Importe fuera de límite». Fuente: spec §5.6, D-11, CA-9.
- **PAG-RN-08** La fecha efectiva es el día en que se recibió el dinero, en la zona horaria del evento. Si se deja vacía es hoy. El Propietario y el Administrador pueden poner un día pasado (el sistema lo toma a las 12:00 de ese día); el Vendedor no ve el campo y la pantalla dice «Fecha efectiva: hoy.». Nadie puede poner un día futuro: «La fecha efectiva no puede ser futura». Si el Vendedor lo intentara por otra vía, dice «Solo un administrador registra abonos con fecha anterior». Cuando el abono se capturó otro día que el efectivo, la lista agrega «Registrado el …». Ver H-28. Fuente: spec §7.2, CA-18.
- **PAG-RN-09** Antes de confirmar, el formulario muestra el saldo que quedaría: «Saldo después de este abono: pendiente $… · a favor $…». Si ese abono alcanza el anticipo mínimo de un Apartado, agrega «Con este abono el evento queda confirmado.». Con Transferencia o «Depósito u otro» dice en cambio «Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que un administrador lo acepte.» y el saldo que quedaría si se acepta. Fuente: spec §7.2.
- **PAG-RN-10** Mientras el servidor responde, el botón queda bloqueado («Registrando…», «Anulando…», «Devolviendo…») y no se puede enviar dos veces. El abono aparece en la lista y el formulario se vacía solo cuando el servidor confirma; si falla, se conserva lo escrito y se ve el motivo. Si se cae la red, dice «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.». Fuente: spec §7.2, D-25.
- **PAG-RN-11** Repetir el mismo envío no duplica el movimiento. Si la red falla y la persona vuelve a pulsar el botón, se registra un solo abono, una sola anulación o una sola devolución, y la respuesta es la misma. Si con el mismo intento de formulario se cambian los datos (por ejemplo otro importe), dice «La misma clave ya se usó con datos distintos» y no pasa nada. Tras un envío con éxito, o al recargar la página, el siguiente envío es un intento nuevo. Fuente: spec §5.5, D-12, CA-4.
- **PAG-RN-12** Si un Apartado vigente llega al anticipo mínimo con el abono, la misma operación lo deja Confirmado, quita el vencimiento y, si el interruptor está encendido, solicita el contrato (DCM-RN-06). El anticipo se compara contra todo lo cobrado, no solo contra este abono: dos abonos de $3,000.00 con un anticipo de $5,000.00 confirman con el segundo. Confirma una sola vez aunque dos personas abonen a la vez (PAG-RN-24). Fuente: spec §3.2, §3.4, D-04, CA-16.
- **PAG-RN-13** El anticipo mínimo es un porcentaje de lo contratado (hoy 30 %) o un importe fijo; la regla del salón gana sobre la general. El Propietario edita el anticipo de la empresa en Políticas y el de cada salón en Salones. Un importe fijo nunca pasa de lo contratado. Si lo contratado es cero no hay anticipo y ningún abono confirma solo: hay que cotizar o que el Propietario o el Administrador usen «Confirmar sin anticipo». El anticipo siempre se calcula con el contratado vigente y los cambios en Políticas o Salones también afectan el saldo de eventos ya abiertos (I-04). Fuente: spec §2.1, §3.2, D-04; diseño V6.5.
- **PAG-RN-14** El dinero nunca libera ni regresa el estado de una reserva. Anular un abono o devolver dinero no cambia el estado, pero deja avisos para que el Propietario o el Administrador decidan: en un Confirmado que queda por debajo del anticipo, la cabecera dice «Confirmado sin anticipo completo: faltan $… para el anticipo mínimo.»; en un Apartado vencido con dinero cobrado, «Apartado vencido con abono: decide un administrador.» (ver CAL-RN-11 y H-22). Fuente: spec §3.2, §3.4, D-14.
- **PAG-RN-15** Si lo cobrado pasa de lo exigible, el abono se acepta y la diferencia queda como saldo a favor. Por ejemplo, contratado $15,000.00 y abonos de $4,500.00 y $11,000.00 dejan cobrado $15,500.00, pendiente $0.00 y saldo a favor $500.00. Un saldo a favor no se devuelve solo: el Propietario o el Administrador lo devuelven con «Devolver de este abono». Fuente: spec §3.4.
- **PAG-RN-16** La cabecera del evento muestra cuatro cifras. Contratado es la suma de las líneas de precio que siguen vigentes. Cobrado es lo que el cliente ha pagado en abonos vigentes menos lo que se le ha devuelto. Pendiente es lo que todavía falta para cubrir lo exigible, y Saldo a favor es lo que sobra cuando se cobró de más. Ejemplo: contratado $15,000.00, abonos vigentes de $4,500.00 y una devolución de $500.00 dan cobrado $4,000.00, pendiente $11,000.00 y saldo a favor $0.00. El cobrado nunca baja de cero. Las cifras se calculan con los movimientos cada vez que se abre el evento; no se guardan. Fuente: spec §3.4, I-04, D-11. Fórmulas completas en el spec §3.4.
- **PAG-RN-17** En un Cancelado, lo exigible deja de ser lo contratado y pasa a ser el cargo por cancelación que se fijó al cancelar (cero si se dejó vacío). El pendiente es lo que falta de ese cargo; si ya se cobró más, la diferencia es saldo a favor y se devuelve aparte. Fuente: spec §3.4, D-16. Ver CAL-RN-17.
- **PAG-RN-18** Mientras el evento está Apartado o Confirmado y todavía falta dinero, la cabecera dice «Liquidar antes del …» (los días que el Propietario fija en Políticas, contados hacia atrás desde la fecha del evento; hoy 7). Pasada esa fecha dice «Liquidación vencida: era antes del …». Es solo un aviso: no bloquea abonos ni cambia el estado. Fuente: spec §2.1, §3.4; diseño V6.5.
- **PAG-RN-19** Anular un abono y devolver dinero son cosas distintas. Anular corrige un registro equivocado (se capturó de más, en el evento equivocado o no llegó): el abono se queda en la lista, tachado, y el cobrado baja. Devolver es dinero real que sale hacia el cliente: se asigna a un abono concreto y el abono sigue vigente. Fuente: spec §3.4, D-12.
- **PAG-RN-20** Anular un abono es del Propietario y del Administrador, en cualquier estado del evento. La pantalla pide un «Motivo de la anulación» (de 3 a 500 caracteres) y resume el efecto: «El abono queda en la lista como anulado y el cobrado baja $…. El estado del evento no cambia.». Después, la lista muestra «Anulado el … · Motivo: …». Anular un abono ya anulado dice «Este abono ya está anulado». Fuente: spec §3.4, D-12, D-14, CA-4.
- **PAG-RN-21** Devolver dinero es del Propietario y del Administrador, con el evento Apartado, Confirmado, Realizado, Cancelado o Vencido (en otros estados dice «Este evento no tiene abonos que devolver en su estado actual»). El formulario «Devolver dinero de este abono» muestra «Disponible para devolver: $…» y pide importe, método, fecha efectiva (vacía es hoy) y «Motivo de la devolución». No se puede devolver más que el disponible del abono: «La devolución no puede pasar del disponible del abono ($…)». Un abono anulado no se devuelve: «No se puede devolver un abono anulado». La lista muestra «Devuelto … · $… · motivo» debajo del abono. Fuente: spec §3.4, CA-17.
- **PAG-RN-22** No se puede anular un abono que tiene devoluciones vigentes: «Este abono tiene devoluciones vigentes; anúlalas antes de anular el abono». Primero se anula la devolución y después el abono. Fuente: spec §3.4, §5.5, CA-17.
- **PAG-RN-23** Anular una devolución es del Propietario y del Administrador y pide «Motivo para anular la devolución». Sirve cuando el dinero no salió: el cobrado vuelve a subir y la lista muestra «Devolución anulada el … · Motivo: …» con la devolución tachada. Anularla otra vez dice «Esta devolución ya está anulada». Fuente: spec §3.4, CA-17.
- **PAG-RN-24** Si dos personas mueven dinero del mismo evento al mismo tiempo, el sistema las atiende una tras otra y cada una ve lo que dejó la anterior. Dos abonos que juntos alcanzan el anticipo confirman una sola vez; dos devoluciones que juntas pasan del disponible hacen que la segunda reciba «La devolución no puede pasar del disponible del abono ($…)»; si un apartado está por vencer justo cuando entra un abono, ocurre una cosa o la otra, nunca las dos. Fuente: spec §5.4, CA-16.
- **PAG-RN-25** La pestaña Pagos lista los abonos del más antiguo al más reciente, con fecha, importe, método, quién lo registró, referencia, nota y, si fue anulado, la fecha y el motivo. Si no hay abonos dice «Todavía no hay abonos.». Cada abono muestra su recibo (DCM-RN-01). En la ficha del cliente, la sección Pagos lista sus abonos con enlace al evento y solo de los salones de quien mira (CLI-RN-10). Fuente: spec §7.2.
- **PAG-RN-26** Cada abono genera su recibo con folio en la misma operación; la explicación del recibo está en [Documentos](documentos.md). Si el módulo de documentos está apagado, el recibo se emite igual pero no se muestra (CFG-RN-21). Fuente: spec §3.6, §8.2, CA-4.
- **PAG-RN-27** Cada abono, anulación y devolución deja además, cuando corresponde, su asiento de comisión para el vendedor (el de una transferencia o un depósito, al aceptarlo: PAG-RN-33), aunque el módulo de comisiones esté apagado, para que la comisión pueda calcularse después sin rehacer nada. Las pantallas de comisiones son Planeado (V6); hoy solo se ve el aviso «Comisión sobre la base: el contratado bajó de lo ya comisionado…» en el evento. Ver [Comisiones](comisiones.md) y EVT-RN-21. Fuente: spec §5.6, D-19, CA-12.
- **PAG-RN-28** Un evento de un salón fuera del alcance de la persona responde como no encontrado, y también sus abonos. El sistema por sí solo (el worker o la consola) no puede registrar ni anular abonos: solo personas. Quien repite un envío desde otro salón no recibe la respuesta guardada. Fuente: spec §4.1, §4.2, §4.4, D-20, CA-1, CA-23. Ver EVT-RN-05.
- **PAG-RN-29** Cambiar el precio de un evento con dinero cobrado sigue sus reglas aparte, con motivo y por rol. Los abonos no se tocan: si el contratado baja por debajo de lo cobrado, la diferencia pasa a ser saldo a favor. Ver EVT-RN-13 y EVT-RN-14. Fuente: spec §4.3, D-26.
- **PAG-RN-30** Disponible (V6a). Transferencia y «Depósito u otro» piden un comprobante: una imagen (JPEG, PNG o WebP) o un PDF, de hasta 25 MB (el PDF, hasta 5 MB). La imagen se compacta después de subirla. El tipo se revisa por el contenido del archivo, no por su nombre. El efectivo no lo pide; si se adjunta uno, se ignora. Sin comprobante el formulario no se envía («Adjunta el comprobante del abono»). Fuente: D-27; alcance de V6a (decisiones 3, 12 y 13).
- **PAG-RN-31** Disponible (V6a). El comprobante se sube al elegirlo, antes de registrar el abono, con el avance «Subiendo el comprobante… n %» y el aviso «Comprobante listo: <nombre>». Si la subida se corta, no se guarda nada y la pantalla lo dice. «Registrar abono» no deja enviar hasta que el comprobante esté listo. Las imágenes se reducen (lado mayor de 2000 px) y pierden los datos ocultos de la foto, como la ubicación; un archivo que no es una imagen real se rechaza. Los comprobantes que nadie usó se borran al día siguiente. Fuente: alcance de V6a (decisiones 11 y 12).
- **PAG-RN-32** Disponible (V6a). Un abono con comprobante nace «En revisión»: no cuenta como cobrado, no confirma el apartado, no genera comisión y no se puede anular ni devolver (se rechaza). La cabecera lo muestra aparte («En revisión: $…») y su recibo dice «Revisión del abono: Pendiente». Fuente: D-27; alcance de V6a (decisión 2).
- **PAG-RN-33** Disponible (V6a). Un Propietario, o un Administrador en sus salones, acepta el abono en Cobros. Al aceptarlo el abono cuenta como cobrado, confirma el apartado si llega al anticipo mínimo, genera la comisión con la base que quedaba por comisionar en ese momento y su recibo se emite de nuevo con «Aceptado». Quien registró el abono y es Administrador o Propietario también puede aceptarlo; el Vendedor nunca revisa. Si el evento ya no admite ese abono (por ejemplo, un cancelado por encima del cargo pendiente), no se acepta y el abono sigue en revisión. Si dos personas lo revisan a la vez, la segunda ve «Ya fue revisado por …» y su pantalla se actualiza sola (CAJ-RN-17). Fuente: D-27; alcance de V6a (decisiones 6 y 10).
- **PAG-RN-34** Disponible (V6a). Rechazar pide un motivo (de 3 a 500 caracteres) y no cambia el saldo, ni la comisión, ni el estado del evento. El abono queda en la lista como «Rechazado el … · Motivo: …» y su recibo se emite de nuevo con «Rechazado», sin el motivo. Un abono rechazado no se reabre: si el cliente manda otro comprobante, se registra un abono nuevo. Fuente: D-27; alcance de V6a (decisión 7).
- **PAG-RN-35** Disponible (V6a). Mientras un abono espera revisión, el apartado no vence solo aunque pase su plazo: la cabecera y Inicio lo marcan («Apartado vencido con abono en revisión»). Si se rechaza el abono y no queda otro dinero, el apartado vuelve a poder vencer. Si se acepta un abono que se registró antes del vencimiento, el apartado se confirma aunque ya haya pasado el plazo. Fuente: D-14; alcance de V6a (decisiones 5 y 6 bis).
- **PAG-RN-36** Disponible (V6a). La fecha efectiva de un abono es la que se capturó al registrarlo, no el día en que se acepta: una transferencia registrada el 30 de octubre y aceptada el 3 de noviembre queda en octubre. La fecha de registro y la de la revisión quedan guardadas. Fuente: spec §8.5; alcance de V6a (decisión 8).
- **PAG-RN-37** Disponible (V6a). El enlace «Ver comprobante» lo ve quien ya ve los pagos de ese evento, incluido el Vendedor del salón asignado. Con un evento de un salón fuera de su alcance, la dirección responde como no encontrada. Fuente: CA-1; alcance de V6a (decisión 14).

## Límites actuales

- **Revisión de comprobantes**: un solo comprobante por abono, no se acepta el formato HEIC de algunos teléfonos y no hay lectura automática del comprobante: la persona lo compara a ojo con lo capturado.
- **Detalles pendientes de la revisión (V6a)**: el recibo de un abono «Pendiente» o «Rechazado» todavía muestra el renglón «Saldo después del abono», que solo tiene sentido con un abono aceptado; y la subida de comprobantes todavía no responde «en mantenimiento» durante una ventana de mantenimiento (llega con V9). Sin prueba automática propia; QA lo cubrirá.
- **Cobros y caja**: «Cobros» solo tiene la cola «Por revisar» (V6a); no hay reporte de caja por método ni por periodo (V6b). Al Vendedor la opción le aparece deshabilitada.
- **Pendientes del Propietario y el Administrador en Inicio**: desde V6a Inicio avisa los abonos por revisar y los apartados vencidos con dinero solo en revisión (CAJ-RN-18); los demás (apartados vencidos con abono cobrado, confirmados con anticipo insuficiente) son Planeado (V7) y hoy solo se ven en la cabecera de cada evento (H-23).
- **Abonar desde la captura rápida**: no se ofrece (H-07).
- **Editar un abono**: no existe. Para corregir se anula y se registra otro.
- **Pagos en línea**: fuera del alcance del producto (spec §2.3).
- **Anticipo y liquidación**: el anticipo de la empresa y el de cada salón se editan en Políticas y Salones; los días para liquidar, en Políticas (ver CFG-RN-11 y CFG-RN-13).
- **Comisiones**: los asientos se escriben, pero sin pantalla (V6; ver [Comisiones](comisiones.md)).
- **Recibo de una devolución**: no existe; solo hay recibo por abono.

## Dónde se ve

- Detalle del evento (`/eventos/[id]`): la cabecera con Contratado, Cobrado, Pendiente y Saldo a favor y sus avisos; la pestaña Pagos con «Registrar abono», «Anular abono», «Devolver de este abono» y «Anular devolución»; la pestaña Datos con «Registrar abono ahora» en «Apartar», «Re-apartar» y «Extender apartado».
- Ficha del cliente (`/clientes/[id]`): sección Pagos.
- Menú: «Cobros» está disponible para el Propietario y el Administrador; al Vendedor le aparece deshabilitado («Cobros (pronto)»).
- Cobros (/cobros): la cola «Por revisar» para el Propietario y el Administrador (ver CAJ-RN-15).

## Referencias

- Spec del producto §2.3, §3.2, §3.4, §3.6, §4.1, §4.3, §5.4, §5.5, §5.6, §7.2; decisiones D-11, D-12, D-14, D-15, D-16, D-19, D-20, D-26 y D-27 (en [docs/decisions.md](../decisions.md)); criterios CA-1, CA-4, CA-9, CA-12, CA-16, CA-17, CA-18 y CA-23.
- Alcance de la entrega: [V3 pagos y saldo](../superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md). Planes: [V3a pagos](../superpowers/plans/2026-10-16-v3a-pagos-implementation.md) y [V3b devoluciones](../superpowers/plans/2026-10-16-v3b-devoluciones-lineas-implementation.md).
- Pruebas por regla:
  - PAG-RN-01, PAG-RN-02, PAG-RN-04 y PAG-RN-17: `tests/db/register-payment.test.ts`, `tests/unit/movements.test.ts`, `tests/db/hold-payments-expiry.test.ts`.
  - PAG-RN-03: `tests/db/hold-and-pay.test.ts`, `tests/e2e/v3a-pagos.spec.ts`.
  - PAG-RN-05 y PAG-RN-25: `tests/e2e/v3a-pagos.spec.ts`, `tests/db/payments-queries.test.ts`.
  - PAG-RN-07: `tests/unit/money.test.ts`, `tests/db/register-payment.test.ts`.
  - PAG-RN-08: `tests/unit/movements.test.ts`, `tests/db/register-payment.test.ts`.
  - PAG-RN-09: `tests/e2e/v3a-pagos.spec.ts`.
  - PAG-RN-11: `tests/db/register-payment.test.ts`, `tests/db/reverse-payment.test.ts`, `tests/db/register-refund.test.ts`, `tests/db/void-refund.test.ts`, `tests/db/idempotency.test.ts`, `tests/db/idempotency-replay.test.ts`.
  - PAG-RN-12 y PAG-RN-13: `tests/db/register-payment.test.ts`, `tests/unit/balance.test.ts`.
  - PAG-RN-14: `tests/db/reverse-payment.test.ts`, `tests/db/hold-payments-expiry.test.ts`, `tests/unit/balance.test.ts`, `tests/e2e/v3a-pagos.spec.ts`.
  - PAG-RN-15, PAG-RN-16 y PAG-RN-18: `tests/unit/balance.test.ts`.
  - PAG-RN-19 a PAG-RN-23: `tests/db/reverse-payment.test.ts`, `tests/db/register-refund.test.ts`, `tests/db/void-refund.test.ts`, `tests/e2e/v3a-pagos.spec.ts`, `tests/e2e/v3b-devoluciones.spec.ts`.
  - PAG-RN-24: `tests/db/register-payment.test.ts` (CA-16 a), `tests/db/register-refund.test.ts` (CA-16 b), `tests/db/void-refund.test.ts` (CA-16 e), `tests/db/hold-payments-expiry.test.ts` (CA-16 d).
  - PAG-RN-26: `tests/db/receipt-issue.test.ts`.
  - PAG-RN-27: `tests/db/ca12-commissions.test.ts`.
  - PAG-RN-28: `tests/db/register-payment.test.ts` (CA-1, CA-23), `tests/db/reverse-payment.test.ts`, `tests/db/register-refund.test.ts`, `tests/e2e/v3b-devoluciones.spec.ts` (ficha del cliente).
  - PAG-RN-29: `tests/db/line-changes.test.ts`.
  - PAG-RN-10: sin prueba automática propia; QA la cubrirá.
  - PAG-RN-06 y PAG-RN-32: `tests/db/register-payment-review.test.ts`, `tests/unit/balance.test.ts`, `tests/unit/payment-review-domain.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-30 y PAG-RN-31: `tests/unit/payment-proof-file.test.ts`, `tests/unit/payment-proof-image.test.ts`, `tests/unit/proof-upload-check.test.ts`, `tests/db/payment-proofs.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-33 y PAG-RN-34: `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-35: `tests/db/expire-pending-review.test.ts`, `tests/db/accept-payment.test.ts`.
  - PAG-RN-36: `tests/db/accept-payment.test.ts`.
  - PAG-RN-37: `tests/db/payment-proofs.test.ts`, `tests/db/review-queries.test.ts`.
