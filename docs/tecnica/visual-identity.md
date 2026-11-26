# Identidad visual

Carácter visual de Cita Ágil: color, tipo, superficie, espacio, densidad, elevación y movimiento. Los valores de esta página son los que ya están en `src/app/globals.css`, `src/lib/theme/tokens.ts` y `src/lib/theme/apply.ts`. No añade una escala nueva.

El contrato de marca, contraste y revisión de pantalla está en el [spec §7.1](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md) (D-25, CA-25, CA-26) y en [docs/decisions.md](../decisions.md). Si esta página discrepa, gana el spec. Las decisiones de una pantalla están en [guías por pantalla](screen-guidelines.md). El uso de cada componente está en [patrones](ui-patterns.md).

Revisado: 2026-10-28 contra el código en `main` (`9880805`) y los tokens de ese árbol. No describe trabajo local sin verificar.

## Color

Hay dos capas. La paleta de producto (fondos, textos, bordes y estados) cambia con el esquema claro u oscuro. El color principal lo elige la instalación y solo pinta la identidad, la selección y la acción primaria.

Paleta clara actual (`PRODUCT_LIGHT`):

| Token                                | Valor                             | Uso                                                                             |
| ------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------- |
| `--background`                       | `#EEF1F4`                         | Fondo de página                                                                 |
| `--foreground`                       | `#1B2430`                         | Texto                                                                           |
| `--card`                             | `#F8F9FB`                         | Superficie elevada                                                              |
| `--muted`                            | `#E2E7EC`                         | Relleno suave y carril                                                          |
| `--muted-foreground`                 | `#4E5966`                         | Texto secundario                                                                |
| `--border`                           | `#D5DCE3`                         | Divisiones                                                                      |
| `--border-control`                   | `#7E8A96`                         | Borde de campo y de hoja                                                        |
| `--success`                          | `#145C38`                         | Entrada, hecho favorable                                                        |
| `--warning`                          | `#6E4A12`                         | Aviso                                                                           |
| `--danger`                           | `#8C2F2F`                         | Salida, error, daño                                                             |
| `--info`                             | `#1E3A5F`                         | Información                                                                     |
| `--lilac`                            | `#6B538F`                         | Lavanda reservada al resultado del mes de Inicio. No es estado, botón ni enlace |
| `--mark-danger`                      | `#DC2626`                         | Rojo vivo de marcas sin texto: punto y franja «Apartado» del calendario         |
| `--mark-warning`                     | `#EAB308`                         | Amarillo vivo de marcas sin texto: punto y franja «Pendiente»                   |
| `--kpi-success-bg` / `-tile` / `-fg` | `#D1FACF` / `#A8F0A4` / `#15803D` | Tarjeta «Cobrado» de Inicio: fondo, círculo del icono y glifo                   |
| `--kpi-lilac-bg` / `-tile` / `-fg`   | `#EDE9FE` / `#DDD6FE` / `#6D28D9` | Tarjeta «Flujo neto» de Inicio                                                  |
| `--kpi-warning-bg` / `-tile` / `-fg` | `#FCEEB3` / `#F9DC6E` / `#A35400` | Tarjeta «Pendiente» de Inicio                                                   |

En oscuro (`PRODUCT_DARK`) los mismos nombres pasan a fondo `#14181E`, tarjeta `#1C222B`, texto `#E8EDF2`, y los estados se aclaran (`success` `#8FCBB0`, `warning` `#E2C48A`, `danger` `#F0B4B0`, `info` `#B9D0EA`, `lilac` `#D9C8F2`, `mark-danger` `#F87171`, `mark-warning` `#FACC15`; KPI fondo/círculo/glifo: `success` `#173A27`/`#1F5236`/`#4ADE80`, `lilac` `#2A2440`/`#3B3163`/`#C4B5FD`, `warning` `#3A3115`/`#5A4A12`/`#FACC15`). `--destructive` apunta a `--danger`.

Los tokens `--kpi-*` son solo para las tarjetas KPI de Inicio y nunca se usan para texto en otras partes. La tarjeta «Eventos del mes» no tiene hex fijo: mezcla el primario de la instalación con la superficie de la tarjeta (14 % el fondo, 26 % el círculo).

`--danger` y `--warning` son oscuros para que el texto se lea; en un punto pequeño se ven vino y café. Por eso el calendario pinta con `--mark-danger` y `--mark-warning`, que nunca se usan para texto. El amarillo no llega a 3:1 contra el fondo claro: el punto siempre va con la leyenda y con la descripción del día en palabras (D-25).

El primario de producto, si la instalación no eligió otro, es `#366EDD` (`DEFAULT_PRIMARY`, el azul del logo actual). Cada instalación puede cambiarlo en Configuración → Apariencia o en el paso Empresa del asistente; el valor guardado manda sobre el de fábrica. De ese hex salen `--primary`, `--primary-foreground` y `--primary-on-page`. Este último es el primario solo si llega al contraste de primer plano; si no, cae al texto neutro (`apply.ts`).

El primario se usa en el botón principal, en el segmento activo, en el anillo de foco y en enlaces de texto (`text-primary-on-page`). No significa dinero. El signo de un importe va en el color de texto, en `success` o en `danger`, y siempre con palabra. Un importe en primario, cuando una pantalla lo hace, es acento de «esta es la cifra del bloque», no una regla de contabilidad. Eso se anota en la guía de esa pantalla.

Los componentes no escriben estos hex. Usan las variables. Una prueba (`tests/unit/no-brand-hex.test.ts`) vigila los de marca fuera de `src/lib/theme`.

## Tipografía

No hay una escala con nombre en el código. Hay papeles ya usados. La familia es `ui-sans-serif, system-ui, sans-serif`. Los importes y las fechas numéricas llevan `tabular-nums`.

| Papel                     | Cómo está                                              | Dónde                     |
| ------------------------- | ------------------------------------------------------ | ------------------------- |
| Título de página          | `text-2xl`, semibold, `tracking-tight`                 | `PageHeader`              |
| Título de sección         | `text-lg`, semibold                                    | `Section`                 |
| Título de un grupo        | `text-base`, semibold                                  | Grupos de un día en Citas |
| Cuerpo del marco          | `0.9375rem` / `leading-6`; desde `md`, `text-base`     | `AppShell`                |
| Texto secundario          | `text-sm`, `text-muted-foreground`                     | Metadatos, descripciones  |
| Ayuda de campo y pastilla | `0.8125rem`                                            | `Field`, `Badge`          |
| Día en `DateMark`         | `text-xl`; mes y semana `0.625rem`                     | `DateMark`                |
| Cifra de un KPI           | `text-2xl` hasta 8 caracteres; baja en 3 pasos desde 9 | `kpiFigureClass`          |

El spec pide tipografía base de 16 px. El marco está a 15 px por debajo de `md`. La autoridad es el spec; el código no se toca en este documento. Ver [contradicciones](screen-guidelines.md#contradicciones).

Un `text-3xl` en un resumen de Cobros o de Comisiones es de esa pantalla. No es el título del sistema ni el tamaño de toda cifra.

## Espaciado

Escala con nombre en `@theme` (comentario H-05 del CSS: en pantallas nuevas no se inventan píxeles sueltos):

| Token               | Valor   | Utilidad                |
| ------------------- | ------- | ----------------------- |
| `--spacing-tight`   | 0.25rem | `gap-tight`, `p-tight`  |
| `--spacing-related` | 0.5rem  | `gap-related`           |
| `--spacing-inset`   | 0.75rem | `px-inset`, `gap-inset` |
| `--spacing-card`    | 1rem    | `p-card`                |
| `--spacing-section` | 1.5rem  | `p-section`             |
| `--spacing-page`    | 2rem    | Separación de página    |

Los pasos 1, 2, 3, 4, 6 y 8 de Tailwind coinciden con esa escala (4 px, 8 px, 12 px, 16 px, 24 px, 32 px). `p-4` y `p-card` son el mismo paso. Lo que no está en la escala (`gap-2.5`, `gap-1.5`) queda en pantallas viejas; una pantalla nueva usa la escala.

`Page` aplica `px-4 py-4`, `sm:px-6`, `md:py-6`, `lg:px-8`. El ancho máximo del contenido es `max-w-6xl` (72rem), igual que `--content-max`.

## Radios

Escala con nombre, la que usan las superficies:

| Token              | Valor   | Uso                          |
| ------------------ | ------- | ---------------------------- |
| `--radius-surface` | 1.5rem  | Panel de sección (`Surface`) |
| `--radius-card`    | 1rem    | Tarjeta, fila elevada, grupo |
| `--radius-control` | 0.75rem | Botón, campo, segmento       |
| `--radius-tile`    | 0.75rem | `DateMark`                   |

`--radius` (0.625rem) y sus múltiplos (`rounded-sm` … `rounded-4xl`) vienen del tema base. Las superficies nuevas usan los cuatro nombres de arriba, no un radio suelto.

## Superficies y elevación

No hay un token `--elevation`. Hay tres niveles descritos en `surface.tsx`:

1. **Página.** `--background`. Sin sombra.
2. **Superficie.** `Surface`: `rounded-surface`, `bg-card`, `shadow-md`, anillo `ring-foreground/10`. Padding `px-inset py-card`, y más aire desde `sm` y `md`.
3. **Fila o tarjeta elevada.** `rounded-card`, `bg-card`, `shadow-sm`, el mismo anillo. Es la fila de `ScheduleRow` con tono `raised`, la `Card` y el grupo de citas.

Dentro de una superficie blanca, la fila hundida usa `bg-background` (`insetRowClass`, `ScheduleRow` con tono `inset`). Un grupo de filas puede ser una sola tarjeta con `divide-y` (`ScheduleList`), no una sombra por fila.

La hoja modal no tiene sombra propia: velo `bg-foreground/30` y borde `border-border-control`. El indicador del control segmentado suave lleva `shadow-sm`.

## Densidad

La densidad la pide el contenido, no una regla única.

- **Cómoda.** Fila con fecha o persona: alto mínimo de 5rem (`min-h-20`) cuando lleva `DateMark`, o 4rem (`min-h-16`) en la lista de clientes. El nombre y una o dos líneas secundarias se leen sin abrir.
- **Media.** Fila de lista `min-h-11`, que es también el mínimo táctil.
- **Compacta.** Tabla (`py-3`, `text-sm`) y pastilla (`min-h-7`). La pastilla no es un control: si se puede tocar, el destino es la fila, de al menos 44 px.

Una lista principal de personas o de citas va en densidad cómoda. Una comparación de columnas puede ir en tabla. Meter cada fila en su propia tarjeta con sombra es una opción cuando la fila se escanea sola; un grupo del mismo día puede compartir una superficie.

## Composición

El marco (`AppShell`) es una columna hasta `md` (48rem / 768 px): cabecera en dos niveles y barra inferior de `--bottom-nav-h` (4rem más el área segura). Desde `md` aparece la barra lateral (`md:w-60`) y desaparece la barra inferior.

`PageGrid` deja el contenido en una columna hasta `lg` (64rem / 1024 px). Desde ahí, un lateral de 20rem se pega arriba (`lg:sticky`).

Esas medidas son del marco, no del contenido de una tarjeta. Si una fila tiene que reacomodar un vendedor o el alto de una celda según el ancho de su propio contenedor, usa container query, como ya hacen el mes (`@container` y `@min-[30rem]`) y la lista de citas (`@container` y `@min-[36rem]`). No se ata ese reflujo al ancho de la ventana.

En un flex o un grid, el hijo que lleva texto tiene `min-w-0`. El nombre parte con `[overflow-wrap:anywhere]`. La página no se desplaza en horizontal. Un importe no se corta con puntos suspensivos: si no cabe, baja de talla y se siguen viendo los centavos.

## Movimiento

| Token                | Valor                            | Uso actual                                                         |
| -------------------- | -------------------------------- | ------------------------------------------------------------------ |
| `--motion-fast`      | 180 ms                           | Entrada de hoja y del panel del día                                |
| `--motion-reveal`    | 420 ms                           | Indicador del control segmentado suave; aparición corta            |
| `--motion-crossfade` | 640 ms                           | Fundido del mes y la agenda                                        |
| `--motion-ease`      | `cubic-bezier(0.22, 1, 0.36, 1)` | Esas curvas, salvo el fundido del calendario, que es `ease-in-out` |

Con `prefers-reduced-motion: reduce`, las animaciones y transiciones bajan a 0.01 ms. Un control que espera a que termine la animación para navegar no espera en ese caso.

## Contraste y objetivo táctil

El contraste verificable es CA-26: el color principal se rechaza o se ajusta si no deja un par legible. El foco visible global es un contorno de 2 px en `--primary-on-page`, con 2 px de separación. El campo, además, pasa su borde a `--primary-on-page` y un anillo de 3 px al 40 %.

El destino táctil de un control es al menos 44 px (`min-h-11`, o `size-11` en un botón de icono). El área segura del teléfono entra en la barra inferior y en el pie de las hojas. El estado no se comunica solo con color: lleva palabra.
