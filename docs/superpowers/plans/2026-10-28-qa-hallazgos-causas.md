# QA — causas de los hallazgos (2026-10-28)

Búsqueda de causa, sin corrección de código. Debajo de cada hallazgo: si conviene corregirlo y de qué tamaño es el cambio. El agrupamiento está al final.

## 1. El logo no se aplica en la vista superior

El logo se guarda y se usa en Apariencia y en los PDF. La cabecera de la app no lo pinta.

- `settingsQueries.getCompany()` ya lee `logoPath` (`src/modules/settings/queries.ts`). El comentario dice que esos datos son de cabecera.
- El layout de la app solo pasa el nombre: `AppShell` recibe `companyName={company.name}` y no el logo (`src/app/(app)/layout.tsx`).
- La marca de la cabecera es `ShellMark`: dos iniciales del nombre, o el icono de edificio si hay varios salones y el nombre comercial sigue siendo «Mi empresa» (`src/components/shell/app-shell.tsx`, `src/components/shell/shell-identity.ts`). No hay `<img>`.
- En Apariencia el logo sí se muestra, como imagen del formulario (`appearance-form.tsx`). «Vista previa» solo manda color y esquema; no el archivo del logo.
- El catálogo (CFG-RN-19) dice que un WebP «solo se ve en la app». Hoy en la app solo se ve dentro de Apariencia, no en la barra de arriba.

**¿Se debería corregir?** Sí. La cabecera ya tiene el dato y el catálogo dice que el logo se ve en la app.

**Cambio medio.** Pasar el archivo al shell y pintarlo en el teléfono y en escritorio, dejando las iniciales cuando no hay logo. Hay que servir la imagen con la misma cautela que en Apariencia. Sin migración.

## 2. En detalles de evento no se pueden editar los detalles de un gasto

No hay formulario de edición, y la base rechazaría el cambio.

- En la pestaña Pagos, «Gastos del evento» solo lista concepto, importe, categoría y estado, más el botón «Registrar gasto» (`src/app/(app)/eventos/[id]/payments-tab.tsx`, `EventExpensesSection`). La consulta ni pide `note` ni `supplierName` (`src/app/(app)/eventos/[id]/page.tsx`).
- `expensesService` solo tiene `register` y `void`. No hay caso de uso de actualización (`src/modules/expenses/service.ts`).
- El trigger `expenses_guard` aborta cualquier cambio de importe, categoría, método, fecha, concepto, proveedor, nota o quién lo registró, con `I-03: un gasto no se edita; se anula` (`prisma/migrations/20261025001700_expenses_guard_follows_event/migration.sql`).
- Eso sigue la regla de producto: un gasto no se reescribe; se anula y se registra otro (spec I-03, CAJ-RN-05). I-03 nombra importe, fecha, método y beneficiario. El trigger también congela concepto, proveedor y nota.
- Desde el evento tampoco se puede anular. «Anular gasto» está en el detalle del movimiento de Cobros (`src/app/(app)/cobros/movement-detail.tsx`).

**¿Se debería corregir?** No el gasto ya guardado: la regla y la base dicen que se anula y se registra otro. Sí hace falta «Anular gasto» en el evento, porque hoy solo está en Cobros.

**Cambio mínimo** para ese botón: el formulario de anular ya existe. **Mayor** si se quiere editar importe, concepto o nota: hay que cambiar I-03, el trigger y el historial del dinero.

## 3. El descuento pide un signo menos y no hay descuento por porcentaje

El formulario y el servidor tratan el descuento como un importe negativo escrito a mano. No existe un modo de porcentaje.

- En Precio, el tipo «Descuento» muestra el campo «Importe (negativo)» con placeholder `-500.00` (`src/app/(app)/eventos/[id]/event-price-tab.tsx`).
- `resolveLine` hace `parseMoney(input.amount, { allowNegative: true })` y, si el importe es ≥ 0, lanza «El descuento debe ser negativo» (`src/usecases/quote-event-line.ts`).
- La regla escrita es esa: EVT-RN-10 dice que un descuento es una línea de importe negativo. No hay campo de porcentaje en el esquema `DISCOUNT` (`src/modules/events/schemas.ts`): solo descripción e importe.
- El único porcentaje relacionado es el tope del vendedor (`sellerMaxDiscountBps` en Políticas). Acota cuánto puede descontar un vendedor; no es una forma de capturar el descuento.

**¿Se debería corregir?** Sí. El signo menos no aporta, y el porcentaje es otra forma de decir el mismo descuento.

**Cambio medio.** Quitar el signo es chico: el formulario pide un importe positivo y el servidor lo guarda negativo, cuidando el tope del vendedor. El porcentaje es el resto: calcularlo sobre las líneas positivas, redondear a centavos y seguir guardando una línea negativa. Sin tabla nueva. Hay que tocar la regla EVT-RN-10, que hoy exige el importe negativo.

## 4. En la pestaña Datos del evento siguen las acciones de administrador

Quedaron ahí a propósito cuando se creó la pestaña Acciones. No es un resto olvidado del render.

- Datos siempre pinta `SchedulingActions` debajo del formulario o del resumen (`src/app/(app)/eventos/[id]/event-detail-view.tsx`).
- Con Propietario o Administrador (`canManage = role !== 'SELLER'`) esa sección «Reserva» muestra, según el estado: Confirmar sin anticipo, Extender apartado, Reprogramar y Marcar realizado (`src/app/(app)/eventos/[id]/scheduling-actions.tsx`). Apartar también está ahí, y lo ve el vendedor.
- La pestaña Acciones solo tiene Ajustar comisión, Cambiar vendedor y Cancelar evento (`src/app/(app)/eventos/[id]/event-actions.tsx`).
- El plan de V5.5 lo dejó escrito: `SchedulingActions` no se mueve y sigue en Datos; moverlo quedó fuera de alcance (`docs/superpowers/plans/2026-10-23-v5.5-ajustes-movil-campos.md`, tarea 2 y «Fuera de alcance»).

**¿Se debería corregir?** Sí, si Datos debe quedar en los datos del evento. No es un permiso roto: esas acciones están ahí por una decisión anterior.

**Cambio medio.** Mover los formularios de reserva a la pestaña Acciones. Apartar también lo ve el vendedor, así que hay que decidir si ese se queda. Las pruebas de extremo a extremo y los manuales dicen que esas acciones siguen en Datos.

**Resuelto (2026-11-03).** El plan `2026-11-03-pulido-movil-implementation.md` sacó Apartar, Re-apartar, Confirmar sin anticipo y Extender apartado a la pestaña Pagos (detrás de «Registrar abono») y Reprogramar y Marcar realizado a Acciones; Datos quedó solo con los datos del evento. Rama `cursor/pulido-movil`, commits `b143a89`…`9229eb2`, E2E 71/71.

## 5. La tarjeta de gastos no muestra la nota

La nota se guarda al registrar. Ninguna tarjeta la vuelve a leer.

- El alta la pide y la persiste: campo «Nota» en `expense-sheet.tsx`, columna `expenses.note`.
- La lista del evento no la selecciona ni la pinta. `ExpenseView` es `id`, `amount`, `categoryLabel`, `concept`, `status`.
- En Cobros, la vista `cash_movements` proyecta `concept` del gasto y no la nota (`prisma/migrations/20261024201802_v6b_cash_expenses_commissions/migration.sql`). La tarjeta muestra categoría, concepto y método (`movements-view.tsx`). El detalle del movimiento muestra concepto, no nota (`movement-detail.tsx`).

**¿Se debería corregir?** Sí. La nota ya está guardada.

**Cambio mínimo.** En el evento, pedirla en la consulta y pintarla en la tarjeta. En Cobros, leer `expenses.note` al armar el detalle, sin cambiar la vista de caja.

## 6. No se puede adjuntar una imagen o un documento al gasto, ni después

El comprobante existe solo para abonos. Un gasto no tiene archivo.

- El alta de gasto pide importe, categoría, método, fecha, concepto, proveedor y nota (`src/app/(app)/cobros/expense-sheet.tsx`). No hay `<input type="file">`.
- `Expense` no tiene ruta de archivo ni relación con un adjunto (`prisma/schema.prisma`). `PaymentProof` es de abonos: `paymentId` puede nacer nulo y engancharse después (`attachedAt`). No hay un equivalente para gastos.
- La subida de comprobante (`ProofField`, `/api/payment-proofs`) solo se usa al registrar un abono por transferencia o depósito.
- Aunque se quisiera guardar el archivo en el mismo gasto más tarde, el trigger `expenses_guard` rechaza cambiar cualquier dato del gasto ya registrado (hallazgo 2). Un adjunto posterior tendría que ser otra fila, como el comprobante del abono, y esa tabla no existe.

**¿Se debería corregir?** Sí, si la factura debe quedar junto al gasto, también cuando llega después.

**Cambio mayor.** Hace falta una fila de adjunto aparte, porque el gasto no se puede actualizar. Subida al registrar y otra después, archivos en disco y permiso de quién los ve. El patrón existe en el comprobante del abono, pero no es un campo más del formulario.

## 7. «Saltar» en la revisión regresa a Movimientos

El enlace de saltar no conserva la pestaña.

- «Saltar» es un `<Link>` a `skipHref` (`src/app/(app)/cobros/review-actions.tsx`).
- `skipHref` arma `/cobros?omitidos=<ids>` y, si hay salón, `&salon=`. No pone `tab=revisar` (`src/app/(app)/cobros/skip.ts`). La prueba unitaria lo fija: `'/cobros?omitidos=a'`.
- Sin `tab`, `parseTab` devuelve `'movimientos'` (`src/app/(app)/cobros/page.tsx`). La cola sí se saltó (los ids van en la URL), pero se pinta la otra pestaña.
- La pestaña Por revisar solo se abre con `?tab=revisar`. Al cambiar de pestaña con el control, `hrefForTab` sí conserva `omitidos`; el enlace de Saltar no hace lo mismo al revés.

**¿Se debería corregir?** Sí. Saltar debe seguir en Por revisar.

**Cambio mínimo.** Incluir `tab=revisar` en `skipHref` y actualizar la prueba que hoy fija la URL sin esa pestaña.

## 8. No hay dos cuentas bancarias ni un beneficiario al registrar el abono

No está modelado. El «beneficiario» del código es el vendedor de la comisión, no una cuenta.

- `Company` guarda nombre, razón social, RFC, dirección, teléfono, correo, logo y zona. No hay CLABE, banco ni lista de cuentas (`prisma/schema.prisma`, formulario de Empresa).
- Al registrar un abono los campos son importe, método (Efectivo, Transferencia, Depósito u otro), comprobante si no es efectivo, fecha, referencia y nota (`payment-fields.tsx`). No hay selector de cuenta destino.
- El alcance de la revisión lo dice como contexto, no como dato: quien revisa suele ser el titular de la cuenta, y el sistema no separa quién registra de quién acepta (`docs/superpowers/plans/2026-10-23-v6a-comprobantes-revision-scope.md`, decisión 10). No hay pantalla para dar de alta cuentas.

**¿Se debería corregir?** Sí, si al abonar hay que decir a cuál de las cuentas llegó.

**Cambio mayor.** Cuentas de la empresa, pantalla para darlas de alta, selector en el abono, y mostrarlo en la revisión y en el recibo. Hoy no existe el dato.

## 9. Confirmar el abono deja una pantalla en blanco

> **Reparado.** El usuario confirmó el 2026-11-03 que la pantalla en blanco ya no sale. La causa probable era la de abajo: el comprobante se abría fuera de la app. Eso lo arregló el hallazgo 11 en la ola de QA (commit `92b1504`, «el comprobante se abre y se cierra dentro de la app»). No hubo cambio en el botón de confirmar. Lo que sigue es el análisis original.

«Confirmar aceptación» no navega a ninguna ruta vacía. El blanco no está escrito como una vista. Esto es lo que hace el código, y lo que esta búsqueda no pudo cerrar.

- El botón está en Por revisar (`src/app/(app)/cobros/review-actions.tsx`). Al tener éxito, la acción llama `revalidatePath` de Cobros, Inicio, el evento y el calendario (`actions.ts`) y el cliente solo vuelve a los botones (`setMode('idle')`) y limpia el aviso. No llama `router.refresh()` ni cambia de URL.
- Esa pestaña siempre pinta una de tres cosas: la tarjeta, «¡Todo en orden!» o «Saltaste el abono…». No hay `return null`.
- La prueba de extremo a extremo, en escritorio, espera que desaparezca el nombre del cliente. No cubre un teléfono ni una página vacía.
- En esa misma tarjeta, el comprobante es un enlace a `/api/payment-proofs/[id]`, fuera del layout de la app (sin menú inferior). La imagen lleva `target="_blank"`. No lo abrí en un teléfono: si el visor sustituye la vista y la imagen no pinta, esa respuesta sí queda sin la app. No es el botón de confirmar.
- Si el repintado de la cola falla, la página de error dice «Ocurrió un error» y ofrece Reintentar e Ir a Inicio (`src/app/(app)/error.tsx`). Tampoco es una pantalla en blanco.

**¿Se debería corregir?** Todavía no. No hay una vista vacía que cambiar. Primero hay que ver el blanco en el teléfono. Si es el comprobante el que sustituye la página, el arreglo es el del hallazgo 11.

**Tamaño:** sin categoría hasta reproducirlo.

## 10. Exportar CSV en el teléfono no deja volver a la app

«Exportar CSV» no es una pestaña de la app: es un enlace que sale del layout.

- Cada bloque de Reportes usa `<a href={reportHref(...)}>`. La URL es `/api/exports/<reporte>?from&to` (`src/app/(app)/reportes/links.ts`, `report-blocks.tsx`). No lleva `download` ni `target="_blank"`.
- Esa ruta responde el archivo, no una página: `Content-Type: text/csv` y `Content-Disposition: attachment` (`src/app/api/exports/[report]/route.ts`). No pasa por `AppShell`, así que en el teléfono no están el menú inferior ni un «Volver».
- El PDF del comprobante sí fuerza el guardado con `download` y, para verlo, abre otra vista (`review-card.tsx`). El CSV no. En el teléfono, seguir el enlace en la misma vista sustituye Reportes por la respuesta del archivo; desde ahí no hay control de la app para regresar.

**¿Se debería corregir?** Sí. Exportar no debe sacar al usuario de Reportes.

**Cambio mínimo.** Descargar el archivo sin navegar a esa URL, como ya se hace con el PDF del comprobante. Hay que probarlo en el teléfono: Safari a veces ignora `download`.

## 11. La imagen del comprobante no es un modal: abre otra pestaña

No hay visor dentro de la app. El toque sale a la ruta del archivo.

- En la revisión, la foto y «Abrir la imagen completa» son enlaces con `target="_blank"` a `/api/payment-proofs/[id]` (`src/app/(app)/cobros/proof-image.tsx`). En el evento, «Ver comprobante» hace lo mismo (`payments-tab.tsx`).
- Esa ruta responde la imagen o el PDF como documento (`Content-Disposition: inline`), no una página con menú ni «Cerrar» (`src/app/api/payment-proofs/[paymentId]/route.ts`).
- No existe un cuadro modal ni un visor. En el teléfono, la pestaña nueva es solo el archivo: no trae la barra de la app ni un regreso propio. Volver depende del navegador.

**¿Se debería corregir?** Sí. La imagen debe verse y cerrarse dentro de la app.

**Cambio medio.** Un visor con cerrar, para imagen y PDF, en la revisión y en el evento. La ruta del archivo se queda; deja de ser la página a la que se navega.

## 12. La tarjeta del abono en Cobros no dice quién lo autorizó

Ese dato se guarda y se muestra en el evento. Cobros no lo lee.

- `PaymentReview` guarda quién aceptó o rechazó (`byId`, `at`, `decision`) (`prisma/schema.prisma`).
- En el evento, un abono aceptado dice «Aceptado el … por …» (`payments-tab.tsx`).
- En Cobros, la vista `cash_movements` de un abono trae `registered_by_id`: quien lo registró, no quien lo revisó. El detalle pide el nombre de ese `byId` y lo rotula «Registrado por» (`movements.tsx`, `movement-detail.tsx`). La consulta extra del abono solo pide importe y devoluciones; no une `payment_reviews`.
- La tarjeta y la hoja de Cobros no tienen campo de autorizador. Un abono en efectivo ni siquiera tiene revisión.

**¿Se debería corregir?** Sí. Quien aceptó ya está guardado, y en el evento ya se muestra.

**Cambio mínimo.** Al abrir el detalle del abono, leer la revisión y escribir «Aceptado por …». No hace falta cambiar la vista de caja. Un abono en efectivo no tiene autorizador.

## 13. En el teléfono, arrastrar la barra inferior mueve toda la app y deja blanco

La barra no está dentro del área que se desplaza, y el documento sí puede rebotar.

- El shell es un bloque de alto `h-dvh` en el flujo normal, no fijo a la ventana (`src/components/shell/app-shell.tsx`). El scroll con `overscroll-contain` está solo en `<main id="contenido">`.
- La barra inferior es hermana de ese `main`, fuera de él (`nav` con `h-[var(--bottom-nav-h)]`, solo en `md:hidden`). Un arrastre que empieza ahí no lo contiene el `main`.
- `html` y `body` no fijan el alto ni `overflow: hidden` ni `overscroll-behavior`. El `body` es `min-h-dvh` (`src/app/layout.tsx`). En iOS, ese gesto rebota el documento entero; lo que aparece detrás del shell es el lienzo del navegador, blanco, no el fondo de la app.
- Inicio es el caso fácil: si el contenido no llena el `main`, el rebote se nota al tomar la barra. No hay un estado de «pantalla blanca» pintado en Inicio.

**¿Se debería corregir?** Sí. La barra no debería mover la app.

**Cambio medio.** Fijar el documento para que el rebote no arrastre el shell. Toca todas las pantallas, las hojas y el teclado, y hay que probarlo en el teléfono. Sin cambio de datos.

## 14. Los puntos del calendario son muy chicos y de tonos parecidos

En el mes, el estado es un círculo de 6 px. En el teléfono no hay otra marca visual.

- Cada día pinta `size-1.5` (6 px) con 3 px de separación (`src/components/calendar/month-grid.tsx`). La leyenda usa el mismo tamaño.
- Los colores, en claro, son todos oscuros y apagados: Interés `#4E5966`, Apartado `#6E4A12`, Confirmado `#1E3A5F`, Realizado `#145C38`, Bloqueo `#1B2430` (`CALENDAR_PAINT` en `status-paint.ts`, paleta en `src/lib/theme/tokens.ts`). A 6 px, gris, café, azul marino, verde oscuro y casi negro se confunden.
- El nombre del evento en la celda solo aparece si el calendario mide 30 rem (480 px) o más (`@min-[30rem]:flex` y `hidden` si no). En el teléfono queda el punto. El texto del estado sí va en el `aria-label` del día, no a la vista.
- Ya se separó Bloqueo de Interés porque compartían el mismo punto (`status-paint.ts`). Siguen siendo dos oscuros distintos solo por el token.

**¿Se debería corregir?** Sí. A 6 px esos cinco oscuros no se distinguen, y en el teléfono no hay otra marca.

**Cambio mínimo.** Puntos más grandes y colores de los tokens que ya existen, más claros entre sí, en la celda y en la leyenda. Sigue haciendo falta la etiqueta, no solo el color. Un texto corto en la celda del teléfono cabe en el mismo componente.

## 15. No hay aviso flotante al guardar

No existe un toast. Varios guardados no dicen nada cuando salen bien.

- No hay componente ni librería de toasts en `src/`.
- Lo más cercano es `FormMessage`: un párrafo dentro del formulario, «Guardado» por defecto, en el mismo color del texto (`src/components/form-message.tsx`, `FormAlert`). Lo usan Empresa, Políticas, Apariencia, Perfil y plantillas. No flota ni se va solo.
- En el evento, «Guardar datos» solo escribe el error. Si el servidor responde bien, no cambia el texto (`event-data-tab.tsx`). Registrar un abono, al tener éxito, vacía el importe y no anuncia nada (`payments-tab.tsx`). Otros envíos con `useSubmit` cierran la hoja o limpian campos, sin mensaje de éxito.

**¿Se debería corregir?** Sí, junto con el 23: un solo aviso, no uno distinto por pantalla.

**Cambio medio.** Un contenedor flotante al centro, que se vaya solo, y usarlo en los guardados que hoy escriben una frase distinta o no escriben nada. Sin migración. El 18 queda cubierto por este mismo aviso.

## 16. No se puede registrar un abono en dólares

Todo el dinero es pesos. No hay moneda en el abono.

- `Company.currency` solo acepta `MXN` (`src/modules/settings/schemas.ts`). El formulario de Empresa ni siquiera pide moneda.
- `Payment.amount` es un entero de centavos, sin columna de moneda (`prisma/schema.prisma`). `formatMoney` pone `$` y asume MXN si no le dicen otra cosa (`src/lib/money.ts`).
- El recibo escribe el importe con letra como «PESOS … M.N.» (`src/modules/documents/domain/amount-in-words.ts`).
- Un pago en dólares se guardaría como si fueran pesos. No hay tipo de cambio ni un segundo importe.

**¿Se debería corregir?** Sí, solo si de verdad se cobra en dólares. No como un símbolo más en el importe.

**Cambio mayor.** Moneda del abono, cómo se suma con pesos, tipo de cambio o cuentas separadas, y el recibo en letra. Mezclar monedas en el saldo es una decisión de producto. Hay migración.

## 17. El teléfono solo acepta 10 dígitos, sin lada ni máscara

La regla de captura es exactamente diez números seguidos. Lo demás se rechaza antes de guardar.

- Cliente, cita, captura de reserva, equipo y perfil validan `/^\d{10}$/` y dicen «Teléfono a 10 dígitos» (`src/modules/customers/schemas.ts`, citas, eventos, equipo). El campo es texto libre (`inputMode="tel"`); no formatea `(##) ####-####` ni quita `+`, espacios o guiones al escribir.
- En Equipo sí se borran los no-dígitos y luego se exigen 10. `+52 664 123 4567` queda en 12 dígitos y falla. `01`, `+1` y `52` solos también.
- WhatsApp, ya con el número guardado, solo entiende 10 dígitos (les antepone `52`) o 12–13 que ya empiezan por `52` (`src/modules/notifications/domain/phone.ts`). Un `+1` de Estados Unidos no entra en esa regla. La lada vieja `01` no se contempla.
- El catálogo lo deja escrito: 10 dígitos seguidos, sin espacios ni guiones (CLI-RN-01, EVT-RN-03).

**¿Se debería corregir?** Sí para números de México escritos con lada o con máscara. `+1` es otro país, no el mismo arreglo.

**Cambio mayor** por el `+1`. Aceptar `52`, `+52`, `01` y `(664) 123-4567`, y guardar siempre 10 dígitos, es medio: un normalizador en cliente, cita, reserva, equipo y perfil, y la máscara del campo. Guardar un teléfono de Estados Unidos rompe el «10 dígitos» único y WhatsApp, que asume lada 52. Eso pide decidir cómo se guarda y cómo se avisa.

## 18. El aviso de «creado» en Catálogo se ve gris, aprieta el título y no se va

No es un toast. Es un texto de éxito pegado a los botones del título, y no tiene cómo desaparecer.

- «Paquete creado» y «Servicio creado» son un `FormAlert` de éxito al lado del botón, dentro de la misma fila (`catalog-forms.tsx`, `NewCatalogItem`). El éxito usa `text-sm text-foreground`: sin fondo, sin el verde de éxito. Por eso se lee como texto suelto, gris, y no como aviso.
- Esa fila va en `titleAction` del encabezado, con `flex-nowrap` y `shrink-0`, frente a «Catálogo» en `justify-between` (`page.tsx`, `page-header.tsx`). Al aparecer el texto, la fila de botones crece y aplasta o parte el título. Hay dos, uno por paquete y otro por servicio.
- El texto sale mientras `state.ok` sea verdad. `useActionState` no lo borra: no hay temporizador ni limpieza al salir. Si al volver la página conserva ese estado (atrás o caché del enrutador), los dos siguen. Un montaje nuevo empezaría vacío; el código no fuerza el reinicio.

**¿Se debería corregir?** Sí. No debe vivir en la fila del título ni quedarse al volver.

**Cambio mínimo** si se arregla solo: sacar el texto de esa fila y borrarlo al salir. Si se hace el aviso del 15 y del 23, este no se corrige aparte.

## 19. En los importes se pueden teclear letras y más de dos decimales

El rechazo es al enviar, no al escribir.

- Abono, gasto, precio, descuento, catálogo, devolución y comisión usan `<input type="text" inputMode="decimal">`. `inputMode` solo sugiere el teclado; no impide letras ni un tercer decimal.
- `parseMoney` sí rechaza letras («Importe inválido») y más de dos decimales («Máximo 2 decimales») cuando el formulario llega al servidor (`src/lib/money.ts`). Hasta entonces el campo acepta lo escrito.
- Los campos `type="number"` (asistentes, porcentajes, capacidad) dependen del navegador: igual dejan `e`, signos y, en varios, más decimales de los que el servidor luego acepta.

**¿Se debería corregir?** Sí. El servidor ya rechaza el envío; el campo no debería aceptar lo que luego va a fallar.

**Cambio medio.** Un campo de importe que, al escribir, deje solo dígitos y dos decimales, y usarlo en abono, gasto, precio, catálogo, devolución y comisión. La base no cambia.

## 20. Asistentes no avisa si pasa la capacidad del salón

La capacidad y los asistentes no se comparan. El guardado no bloquea ni advierte.

- El salón guarda `capacity` (0 a 100 000) en su alta (`src/modules/venues/schemas.ts`). No se usa al crear ni al editar el evento.
- La captura rápida del calendario no pide asistentes. El único campo está en Datos del evento: `type="number"` `min={0}`, sin tope del salón (`event-data-tab.tsx`).
- El servidor acepta de 0 a 100 000 (`src/modules/events/schemas.ts`) y no lee la capacidad. La ficha del evento ni siquiera recibe ese número: el salón que llega a la vista trae id, nombre y modo de ocupación.

**¿Se debería corregir?** Sí, y solo como aviso. El guardado debe seguir permitido.

**Cambio medio.** Pasar la capacidad a Datos y mostrar el aviso sin rechazar. La captura rápida no pide asistentes; si el aviso debe salir al crear la reserva, hay que agregar el campo ahí. Sin migración.

## 21. El mes no se elige: solo se avanza de uno en uno

El nombre del mes es un título, no un control.

- Calendario, Cobros y Reportes usan la misma pieza: flecha anterior, un `<h2>` con el nombre del mes, flecha siguiente. En Calendario hay además «Hoy» (`src/app/(app)/calendario/page.tsx`, `cobros/movements.tsx`, `reportes/page.tsx`). No hay `<input type="month">` ni lista de meses.
- El mes viaja en `?mes=`. Para llegar a otro hay que pulsar la flecha tantas veces como meses haya de por medio.
- En Inicio, la tarjeta de hoy abre el calendario de ese mes (`home-date.tsx`). No elige otro. En Citas el rango es «Anterior», «Hoy» y «Siguiente», de día o de semana, tampoco un mes.

**¿Se debería corregir?** Sí en Calendario, Cobros y Reportes. Citas no lleva mes.

**Cambio medio.** Un selector de mes compartido. La dirección ya trae `?mes=`, así que no hay datos nuevos.

## 22. El día de hoy se marca; los pasados no, y sí dejan registrar

Hoy y el resto de los días se pintan casi igual, y un día vacío abre la reserva.

- La celda de hoy lleva `bg-primary/10` y `aria-current="date"`. Cualquier otro día, pasado o futuro, lleva `bg-background` (`month-grid.tsx`). No hay comparación `iso < today` ni un tono más oscuro o rojo.
- Tocar un día sin eventos pone `reserva=1` y abre «Nueva reserva» (`calendario/page.tsx`). La fecha de interés es `<input type="date">` sin `min` (`quick-capture-sheet.tsx`).
- Apartar tampoco mira si la fecha ya pasó (`src/usecases/hold-event.ts`). La única regla de “no hacia el futuro, sí hacia atrás para P/A” es la fecha efectiva de abonos, gastos y devoluciones, no la del evento.

**¿Se debería corregir?** Pintar los pasados, sí. Cerrar el registro, solo si se acepta no capturar un evento que ya ocurrió: hoy eso está permitido.

**Cambio medio** si se hacen las dos cosas. El color es chico. Impedir la reserva toca la celda, la captura, el apartado y el mínimo de la fecha.

## 23. Cada pantalla confirma a su manera; no hay un aviso flotante común

Sigue el hallazgo 15: no existe un toast. Lo que hay son textos distintos, pegados al formulario que los produjo.

- Configuración usa `FormMessage` dentro del formulario: «Guardado», «Políticas guardadas», «Perfil guardado», «Contraseña restablecida».
- Catálogo, salones, equipo y clientes usan un `FormAlert` al lado del botón: «Paquete creado», «Salón creado», «Salón guardado», «Usuario creado», «Cliente creado.», «Cliente actualizado.». En Catálogo ese texto queda en la fila del título (hallazgo 18).
- Una reserva nueva sustituye la hoja por el título «Guardado como borrador». Guardar datos del evento y registrar un abono no dicen nada si salió bien.
- Ninguno es un cuadro flotante al centro. Cada uno vive en el componente que guardó y se va solo si ese componente se desmonta.

**¿Se debería corregir?** Sí. Es el mismo trabajo que el 15: un aviso, al centro, igual en todas las pantallas.

**Cambio medio.** Un contenedor y sustituir las frases sueltas. El 18 entra aquí. Sin migración.

## 24. Los reportes son de un mes; no hay vista de año

La pantalla y las consultas están armadas alrededor de un solo mes.

- El encabezado dice «Resumen de la actividad de tu negocio por mes.» El control es el mes anterior y el siguiente (`reportes/page.tsx`).
- Flujo, venta, vendedores, ocupación y resultado piden `from`/`to` de ese mes, o el mes `YYYY-MM` en la ocupación. Lo único que mira otro mes es la variación contra el mes previo (`changeLabel`), no los doce del año.
- El pendiente a 7 y 30 días ignora el mes y cuenta desde hoy. No hay ruta, bloque ni CSV de año. El catálogo (REP-RN-02 a REP-RN-10) describe esas cifras como del mes.

**¿Se debería corregir?** Sí, si el año debe verse junto y no mes por mes.

**Cambio mayor.** Los siete bloques, la variación contra el mes previo y el CSV están escritos para un mes. El rango de fechas se puede ampliar, pero ocupación y «del mes» hay que redefinirlos para doce meses. Sin tabla nueva, y el catálogo de reportes cambia.

## 25. No hay temporada alta ni baja, ni una sugerencia de precio

No existe el reporte anual del hallazgo 24, y tampoco una clasificación de meses.

- La ocupación ya dice, por el mes elegido, cuántas fechas se vendieron de las que se podían vender («8 de 30» y un porcentaje, REP-RN-09). La venta contratada es la del mismo mes. No se juntan los doce para ver cuál fue el pico.
- No hay campo de temporada en el salón ni en el evento, ni una regla que marque meses altos o bajos comparándolos entre sí.
- El precio del catálogo es un importe fijo por paquete o servicio. Nada en Reportes propone subirlo o bajarlo según el mes.

**¿Se debería corregir?** Sí, después del 24. Sin el año no hay con qué comparar los meses.

**Cambio mayor.** Una regla que compare los doce meses, marque temporada alta y baja, y diga en cuáles conviene mover el precio. Se puede calcular con los eventos ya guardados. No hay temporada ni precio por mes en la base. El spec no define esa clasificación.

## Por tamaño de cambio

El 15 y el 23 son un solo aviso. El 18 entra en ese aviso; si se hace antes, el arreglo suelto es mínimo. El 9 no está en ninguna lista: quedó reparado con el 11. El 4 se resuelve en `2026-11-03-pulido-movil-implementation.md`, repartiendo la reserva: apartar, confirmar y extender pasan a Pagos (Apartar lo sigue viendo el vendedor); Reprogramar y Marcar realizado pasan a Acciones.

### Cambio mínimo

- **2.** Anular el gasto desde el evento. No editarlo.
- **5.** Mostrar la nota del gasto.
- **7.** Dejar «Saltar» en Por revisar.
- **10.** Descargar el CSV sin salir de Reportes.
- **12.** Decir quién aceptó el abono.
- **14.** Agrandar y separar los puntos del calendario.
- **18.** Solo si no se espera al aviso común: sacar el texto del título y borrarlo al salir.

### Cambio medio

- **1.** Logo en la cabecera.
- **3.** Descuento sin signo menos, y por porcentaje.
- **4.** Sacar las acciones de reserva de Datos.
- **11.** Ver el comprobante dentro de la app.
- **13.** Que la barra inferior no deslice la pantalla.
- **15 y 23.** Un aviso flotante al centro, igual en todas las pantallas.
- **19.** Impedir letras y más de dos decimales al escribir.
- **20.** Avisar si los asistentes pasan la capacidad, y dejar guardar.
- **21.** Elegir el mes, no solo avanzar de uno en uno.
- **22.** Oscurecer los días pasados y no registrar en ellos.

### Cambio mayor

- **6.** Factura del gasto, también después de registrarlo.
- **8.** Dos cuentas bancarias y elegirla al abonar.
- **16.** Abonos en dólares.
- **17.** Teléfono con lada, máscara y `+1`. La parte de México sola sería media.
- **24.** Reportes del año.
- **25.** Temporada alta y baja, y en qué meses mover el precio.
