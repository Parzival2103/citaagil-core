# Patrones de interfaz

Cuándo usar las piezas que ya existen. Los valores de color, tipo y espacio están en [identidad visual](visual-identity.md). Lo que solo aplica a una pantalla está en [guías por pantalla](screen-guidelines.md) y no se copia aquí como regla del producto.

Revisado: 2026-11-12 contra los componentes de `src/components/ui`.

## Listas, tarjetas y tablas

Se elige por el contexto y por la densidad, no porque toda entidad sea una tarjeta.

- **Lista agrupada.** Varias filas del mismo grupo comparten una superficie (`ScheduleList`, el día en Citas): una tarjeta, `divide-y`, sin sombra por fila. Sirve cuando el grupo (un día, un bloque) es lo que se escanea primero.
- **Tarjeta suelta.** Una fila con su propia sombra (`raisedRowClass`, la ficha de un cliente en la lista). Sirve cuando cada elemento se abre por su cuenta y no comparte un encabezado de grupo.
- **Fila hundida.** Dentro de una superficie ya blanca, `bg-background`, sin segunda sombra.
- **Tabla.** `Table`, o `DataList` cuando recibe `columns`: en viewports chicos sigue en filas y desde `lg` pasa a tabla. Sirve para comparar columnas (ocupación, un bloque de reporte). La tabla puede desplazarse en horizontal dentro de su caja; la página, no.

`DataList` sin `columns` es una lista de filas elevadas con chevron si hay enlace. No es la única forma de listar.

## Badge y Callout

`Badge` tiene dos variantes, no tres:

- **Contorno** (el valor por defecto): borde y texto del tono, sin relleno. Tonos `neutral`, `info`, `success`, `warning`, `danger`.
- **Suave** (`filled`): fondo del tono al 20 % (peligro con una mezcla propia) y el mismo texto. El punto de color, si se pone, es extra.

No hay variante sólida en `Badge`. El relleno sólido de primario existe en el segmento activo y en el botón principal, no en un estado de negocio.

El tono se elige por el significado (información, favorable, aviso, daño), y el texto es la etiqueta del producto. Cuál variante usa cada pantalla se decide ahí. El calendario de estados pinta borde y texto (`status-paint.ts`), que es contorno, no `filled`.

`Callout` es un aviso de bloque: borde, texto del tono (`info`, `warning`, `danger`), `rounded-md`, `text-sm`. `danger` es `role="alert"`; los otros, `role="status"`. No sustituye a un `Badge` de fila.

## DateMark y filas de agenda

`DateMark` es decorativo (`aria-hidden`). Muestra mes, día y día de la semana en un bloque `rounded-tile` con fondo `muted`. La fecha completa va en texto para el lector (`sr-only` o en el título), porque el bloque solo no se anuncia.

`ScheduleRow` arma la fila: `DateMark`, nombre, meta y detalle. El tono `raised` es tarjeta suelta, `inset` es celda hundida y `flush` es fila de una lista compartida, sin radio propio. `ScheduleList` envuelve filas `flush`.

Se usa cuando la fecha es lo primero que identifica la fila (cita, evento en agenda, Inicio). No hace falta en una lista cuyo ancla es la persona o el importe.

## Cifras

`Amount` formatea centavos y admite tono `default`, `muted` o `danger`. No pinta `success`: una entrada a favor, si lleva verde, lo pone la pantalla con la etiqueta al lado.

`KpiCard` es una columna: arriba la fila de icono, etiqueta y chevron (si lleva enlace), y debajo la cifra en su propia fila, a todo el ancho de la tarjeta, sin `pr-8` ni chevron encima. El tamaño lo decide `kpiFigureClass`: `text-2xl` hasta 8 caracteres y desde 9 baja en tres pasos (`$238,598.07` queda en `text-xl`), para que el importe completo quepa con 12 px de margen en media columna de 390 px. La tarjeta llena su celda (`h-full w-full`) y la rejilla no usa `items-start`: las tarjetas de una misma fila miden lo mismo, y la cifra queda alineada abajo (`mt-auto`). La tarjeta de ancho completo de la última fila no iguala a las de media columna. Si hay dos cifras en la misma tarjeta, van en dos columnas con su etiqueta, no una grande y otra escondida como regla general.

Una cifra grande (`text-3xl`) es una decisión de la pantalla que resume un periodo. No es el patrón de toda cantidad. El color primario en una cifra tampoco: ver [identidad visual](visual-identity.md#color).

## SegmentedControl y Tabs

`SegmentedControl` es navegación entre vistas hermanas, por enlace. Cada segmento apunta a su `href`. Tocarlo abre esa vista. Tocar el que ya está activo no cambia de vista.

Hay dos apariencias:

- `outline`: borde de control, el activo con relleno primario. Puede partirse en varias líneas.
- `soft`: carril `muted`, indicador primario que se desliza en `--motion-reveal`. `stretch` reparte el ancho.

`soft` pide que las etiquetas quepan en una fila. Si no caben, o si las vistas no son un cambio de modo sino secciones de un mismo documento, se usa `Tabs` (subrayado, repartido, con nombre corto por debajo de `sm`). El número de opciones no decide solo: deciden el espacio y el tipo de navegación.

El componente acepta `toggle` cuando hay exactamente dos ítems: cualquier toque, incluido el activo, va al otro. Eso no es el patrón. Solo lo usa Calendario, y esa decisión está en su guía. Una pantalla nueva no pasa `toggle`.

## Navegación en el tiempo

Anterior, Siguiente y Hoy significan siempre lo mismo: el periodo previo, el siguiente y el periodo de hoy. Si los tres se muestran, los tres conservan su control. Sustituir una flecha por Hoy es una interacción aparte y solo se documenta en la pantalla que la justificó. No es el patrón de todo navegador de fechas.

La pastilla con la etiqueta del periodo en el centro (`rounded-full`, fondo de página, anillo) es la forma ya usada para el mes del calendario y el rango de citas. El mes de Reportes sigue en dos botones de contorno: no se da por cambiado.

## Listas largas

Un listado principal se recorre con búsqueda, filtros o el periodo (nombre y teléfono en Clientes, vendedor y día o semana en Citas, tipo y método en Cobros). No se corta a un número fijo de filas.

Abrir el resto en el mismo sitio («Ver N más») es para un grupo anidado cuyo propósito es quedarse en la vista, no para la lista principal. El cinco de un día en Cobros es de esa pantalla. No hay un tope de producto.

No hay un componente de paginación. No se describe como si existiera.

## Vacío

Tres formas, según qué falta:

- **Aún no hay datos y la persona puede crear.** `EmptyState`: título, descripción opcional y la acción. El título del componente es `text-xl`. Conviene que la página no repita otro título del mismo peso encima sin necesidad. No se inventa otro vacío si este alcanza.
- **No hay filas en este filtro.** Una frase en `text-muted-foreground`, con el criterio que quedó vacío («Sin asientos en este alcance», «Sin clientes que coincidan»).
- **La cola de trabajo está al día.** Una composición propia de esa pantalla, con icono y una frase. La de Cobros → Por revisar está en su guía. No reemplaza a `EmptyState` en el resto.

## Sheet y paneles

`Sheet` está armado con el diálogo modal de Base UI y nunca se centra:

- En el teléfono, hoja desde abajo, sobre la barra (`bottom` en `--bottom-nav-h`), alto máximo `min(85dvh, 40rem)`, fondo de tarjeta, borde superior, velo `bg-foreground/30`.
- Desde `md`, el pie respeta el área segura y ya no reserva la barra.
- Desde `lg`, panel derecho de 28rem, borde izquierdo, alto completo.

Lleva título, descripción opcional, cierre «Cerrar» y pie opcional. Al abrir, bloquea el scroll de `#contenido`. El foco inicial se puede pasar con `initialFocus`.

Sirve para un alta o una confirmación con resumen (pagar comisión, anular, gasto, captura rápida). La confirmación de una acción irreversible sigue pidiendo el resumen en la hoja, como dice el spec: no un éxito antes de la respuesta del servidor.

Cuando un formulario debe salir al centro en escritorio, se usa `SheetOrDialog` (`src/components/ui/sheet-or-dialog.tsx`): hasta 1023 px es un `Sheet` tal cual; desde 1024 px es una ventana centrada de `max-w-lg` con el mismo velo y el mismo bloqueo de scroll de `#contenido`. Cerrado no pinta nada. Lleva título, descripción opcional y la X «Cerrar» de 44 px; Esc y el toque en el fondo cierran. Capas: velo `z-40`, ventana `z-50`; los avisos y las confirmaciones (`z-[60]`, `floating-dialog.tsx`) quedan por encima. El primer uso es «Editar» en la ficha del cliente. Una confirmación con botones propios sigue siendo `ConfirmDialog`, no `SheetOrDialog`.

El panel del día del calendario no es `Sheet`. Es un `motion-panel`: en el teléfono sube desde abajo sin velo modal; desde `lg` es una columna al lado del mes. No se sustituye por `Sheet` sin una decisión de esa pantalla.

## Acciones y campos

Una vista tiene una acción primaria: botón `default` (fondo primario, texto `--primary-foreground`). Si crea, el rótulo puede llevar «+»; no es obligatorio en toda acción primaria. Lo secundario es `outline` o `link` (`text-primary-on-page`). Lo destructivo es la variante `destructive` (fondo de peligro suave, no un rojo sólido).

El campo usa `controlClass`: alto mínimo 44 px, `rounded-control`, borde de 1.5 px `--border-control`, fondo de tarjeta, texto `text-base`. `Field` pone la etiqueta, la ayuda y el error (`role="alert"`, `text-destructive`). El `<select>` trae su chevron en el CSS global. Casillas y radios usan `accent-color: var(--primary-on-page)`.

`FormAlert` muestra el resultado en texto: error en `destructive` con `role="alert"`, éxito en el color de texto con `role="status"`. El éxito solo después de que el servidor confirmó. El aviso de «hecho» no va aquí: sale en el aviso central (ver [Aviso y confirmación](#aviso-y-confirmación)).

## Hover, foco, deshabilitado y carga

- **Hover.** Botón primario: `bg-primary/80`. Contorno y fantasma: fondo `muted`. Enlace: subrayado. No se define un hover distinto para filas; la fila entera es el enlace.
- **Foco.** Contorno global de 2 px. El campo añade borde y anillo, descritos en la identidad. El foco no se quita.
- **Deshabilitado.** Botón: `opacity-50` y sin puntero. Campo: `cursor-not-allowed`, fondo `muted`, texto muted.
- **Carga.** `Button` con `loading` pone `aria-busy`, se deshabilita y muestra el icono que gira. El esqueleto de página (`PageSkeleton`) es decorativo (`aria-hidden`): barras `bg-muted` con `animate-pulse`, sin encabezados que parezcan una región vacía.

## Aviso y confirmación

Tres modos de un mismo contenedor flotante, `FloatingDialog` (`src/components/ui/floating-dialog.tsx`): un panel centrado sobre la pantalla, con el fondo atenuado (`bg-foreground/…`), borde `border-border-control`, `bg-card` y `shadow-lg`, por encima de las hojas (`z-[60]`; `Sheet` usa `z-40` y `z-50`). Solo tokens, sin hex (D-25).

- **Aviso (`NoticeView`).** Para decir que algo salió bien. Dura 4 s en total (`TOAST_MS`); los últimos 700 ms (`TOAST_FADE_MS`) son el desvanecido. Sin botones, `role="status"` y `aria-live="polite"`, no bloquea clics (`pointer-events-none`) y su fondo (`bg-foreground/15`) es más tenue que el de la confirmación. Cambia de `key` con cada aviso para que el lector de pantalla lo anuncie otra vez aunque el texto se repita. Con «reducir movimiento» desaparece sin animación. **No cambió la API:** se sigue usando `useToast()` y `withToast()` con la misma firma.
- **Confirmación (`ConfirmDialog`).** Para una pregunta «¿seguro?» antes de una acción irreversible o destructiva. Sobre `AlertDialog` de Base UI: modal, `role="alertdialog"`, foco atrapado, foco inicial en el botón de cancelar y devuelto al botón de origen al cerrar. Esc y el toque en el fondo cancelan. Mientras envía no se puede cerrar; si el servidor responde con error, el diálogo sigue abierto y lo muestra dentro (`FormError`). El botón que la abre no se reemplaza: se queda donde estaba.

- **Continuar (`ContinueDialog`).** Para decir que algo salió bien y dejar elegir el siguiente paso: título, resumen opcional, una cruz «Cerrar» de 44 px y un solo enlace de continuar (`continueHref`, por ejemplo «Completar»). Sobre `AlertDialog` y la misma carcasa que la confirmación, así que es modal, `role="alertdialog"` y con foco atrapado; el foco inicial va en el enlace de continuar. La cruz, Esc y el toque en el fondo llaman al mismo `onClose`; quien llama decide a dónde vuelve (la captura rápida cierra también la hoja y vuelve al calendario; la ficha del cliente vacía el formulario). No lleva «cancelar» ni «confirmar»: no pregunta «¿seguro?», así que no es una confirmación. Se abre con la respuesta del servidor, nunca antes (D-25). Lo usa «Nueva reserva» (EVT-RN-01).

```tsx
<ConfirmDialog
  open={open}
  onOpenChange={setOpen}
  title="¿Archivar Salón Hoja?"
  description="…" // opcional: el resumen
  confirmLabel="Sí, archivar"
  pendingLabel="Archivando…"
  cancelLabel="No, conservar"
  destructive
  pending={pending}
  error={error}
  onConfirm={archive} // o `onSubmit` si lleva campos (children)
>
  {/* p. ej. el campo «Motivo» de cancelar cita */}
</ConfirmDialog>
```

Sin `children`, `onConfirm` se llama al pulsar el botón. Con `children` y `onSubmit`, el contenido se envuelve en un `<form>` y el botón es `submit` (sirve `useSubmit` tal cual). Quien llama pone `open=false` al tener éxito; si el elemento sale de la lista, se cierra antes de desmontarse.

**Regla:** no se pintan confirmaciones «¿seguro?» en línea reemplazando el botón (empujan el contenido y pueden quedar fuera de la vista). Siempre `ConfirmDialog`. Las confirmaciones que necesitan una nota escrita larga (reintentar o reenviar un mensaje) se quedan en línea hasta que se decida otra cosa.

**Regla del aviso:** un aviso (`NoticeView`) solo informa y se va solo. Si el éxito necesita una acción siguiente («Completar»), se usa `ContinueDialog`, no un aviso con botones.

Dentro de una `Sheet`, cerrar la confirmación no cierra la hoja y Esc cierra solo lo de arriba. El panel del día del calendario ignora Esc con un `[role="alertdialog"]` abierto (`PanelEscape`).
