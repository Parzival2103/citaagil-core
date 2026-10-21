# Documentación del proyecto — alcance y diseño

Fecha: 2026-10-21 · Estado: **aprobado en brainstorming, pendiente de revisión escrita** · Tipo: entrega de documentación (sin código de producto)

> **For agentic workers:** este documento fija qué documentación se escribe, para quién, dónde vive, con qué plantillas y cómo se mantiene. El plan ejecutable se escribe aparte con `writing-plans`: **un solo plan**, una rama y un merge. No toca `src/`, `prisma/` ni `tests/`. Corre en paralelo a V5: lee la sección «Convivencia con V5» antes de tocar cualquier archivo existente.

**Goal:** Que cualquier persona que llegue al proyecto encuentre, en menos de dos clics desde `docs/README.md`, lo que necesita según su papel. Programadores y agentes, cómo está hecho y cómo cambiarlo. Marketing, qué es el producto y qué hace, sin tecnicismos. QA, qué debe pasar en cada pantalla y cómo comprobarlo. Usuarios, cómo se hace cada tarea.

**Fuentes:** spec `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4), plan maestro, alcances `*-scope.md`, `docs/decisions.md` y el código y las pruebas en `main`. Lo que está **Disponible** se describe a partir del código y las pruebas; lo **Planeado**, a partir del spec.

## 1. Decisiones de alcance (acordadas con el usuario el 2026-10-21)

1. **Producto completo V0–V9.** Se documenta todo el producto planeado, no solo lo que ya existe. Cada función lleva una etiqueta de disponibilidad (§4) para que nadie pruebe ni anuncie algo que no existe.
2. **Cuatro audiencias:** programadores y agentes (semitécnico), marketing (lenguaje llano), QA (completo) y usuarios del producto por rol.
3. **QA recibe casos de prueba manuales y reglas de negocio.** Se excluye un mapa de las pruebas automáticas y una guía de entorno aparte, salvo lo mínimo para ejecutar los casos (§5.6).
4. **Marketing recibe una guía de producto:** material fuente exacto. No se escriben textos de venta, eslóganes ni comparativas con competidores.
5. **Manual de uso por rol** (propietario, administrador, vendedor), como base común para QA y marketing.
6. **Markdown en el repositorio**, dentro de `docs/`. No hay sitio publicado.
7. **Los documentos de coordinación existentes solo se corrigen donde están atrasados.** No se reorganizan ni cambian de función: spec, planes, `status.md`, `decisions.md` y `docs/agent/`.
8. **Mantenimiento como parte del cierre de cada entrega** (§8). Ninguna entrega se fusiona sin actualizar sus páginas.
9. **Enfoque híbrido** (§2): un catálogo de funciones es la única fuente legible de reglas; las carpetas por audiencia enlazan a él en lugar de copiarlo.

## 2. Principio: una regla, un lugar legible

`AGENTS.md` prohíbe repetir una regla en un tercer documento. Este trabajo crea una **excepción acotada**, que debe escribirse en `AGENTS.md` (§8):

- El **spec** sigue siendo el contrato. Si el spec y cualquier página de `docs/` discrepan, gana el spec, y la página se corrige o se reporta el hallazgo.
- El **catálogo de funciones** (`docs/funciones/`) es el **único** lugar donde una regla del producto se explica en lenguaje llano. Describe comportamiento observable («si el evento ya tiene un abono, el apartado no vence solo») y cita la fuente (`spec §3.2`, `D-14`, `CA-3`). **No copia** fórmulas, invariantes SQL, matrices completas ni nombres de tablas.
- Las páginas de `producto/`, `manual/`, `qa/` y `tecnica/` **enlazan** al catálogo para las reglas. Solo resumen en una frase cuando la lectura lo necesita, siempre con el enlace.
- Los detalles técnicos (tablas, transacciones, bloqueos) viven en `tecnica/` y en el spec, no en el catálogo.

## 3. Estructura

Los archivos existentes no se mueven. Todo lo nuevo cuelga de `docs/`:

```
docs/
  README.md                     Puerta de entrada: «¿quién eres?» → a dónde ir. Mapa de toda la documentación.
  glosario.md                   Términos del producto (apartado, anticipo, saldo a favor, folio…) con su nombre interno.
  funciones/                    Catálogo: una página por área funcional (§5.1). Fuente legible de reglas.
    README.md                   Tabla de áreas con estado y enlaces.
    <area>.md
  producto/                     Marketing (§5.2)
    README.md                   Qué es Cita Ágil, para quién, problema que resuelve.
    modulos.md                  Recorrido por áreas en lenguaje llano, con estado.
    lo-que-no-hace.md           Exclusiones y límites conocidos (spec §2.3, catálogo mínimo, etc.).
  manual/                       Usuarios por rol (§5.3)
    README.md                   Roles, qué ve cada uno, cómo entrar.
    propietario.md · administrador.md · vendedor.md
  qa/                           QA (§5.4)
    README.md                   Cómo usar los casos, formato, cómo reportar un fallo.
    preparacion.md              Entorno local o staging, usuarios por rol, datos mínimos.
    permisos.md                 Matriz rol × acción en lenguaje llano, enlazada al spec §4.3.
    casos/<area>.md             Casos manuales por área.
  tecnica/                      Programadores y agentes (§5.5)
    README.md                   Mapa técnico y orden de lectura.
    arquitectura.md             Monolito modular, capas, patrón Server Action → usecase, worker.
    modulos.md                  Cada `src/modules/<m>` y `src/usecases/*`: qué posee, de quién depende.
    datos.md                    Entidades y relaciones en prosa y diagrama; enlaza al schema y al spec §5.
    trabajos.md                 Colas pg-boss, crons, CLI.
    operacion.md                Instalar, actualizar, respaldar, restaurar, health, variables de entorno.
    como-contribuir.md          Cómo se agrega una función: spec → alcance → plan → SDD → cierre (enlaza a playbook).
```

`README.md` raíz se amplía: qué es el producto (dos frases), arranque (ya existe) y un enlace a `docs/README.md`.

## 4. Etiquetas de disponibilidad

Toda página de `funciones/`, `producto/modulos.md`, `manual/` y `qa/casos/` marca cada función o sección con una de tres etiquetas. El texto es literal, para que `scripts/docs/check.mjs` lo encuentre:

| Etiqueta | Significa | Qué se documenta |
|---|---|---|
| **Disponible** (desde Vn) | Fusionada en `main` y cerrada en `docs/status.md` | Comportamiento real, leído del código y las pruebas. Manual completo. Casos de QA ejecutables |
| **En construcción** (Vn) | Tiene alcance o plan aprobado y está en ejecución | Lo que fija el alcance aprobado. Manual y casos de QA en borrador, marcados «no ejecutar» |
| **Planeado** (Vn) | Solo existe en el spec o en el plan maestro | Qué hará, según el spec, con la advertencia «puede cambiar». Sin manual ni casos; solo los CA del spec que aplican |

Una función que se entregó incompleta lo dice con la misma etiqueta y una nota «Límites actuales». Por ejemplo, el catálogo de paquetes y servicios: Disponible (V2), solo nombre y precio, y solo el propietario lo edita.

El estado se toma de `docs/status.md` y de Git en el momento de escribir, nunca de memoria. Cada página lleva una línea de cabecera:

```
> Estado: Disponible (V3) · Revisado: 2026-10-22 contra `abc1234` · Fuente: spec §3.4, §3.6
```

## 5. Contenido por audiencia

### 5.1 Catálogo de funciones (`docs/funciones/`)

Áreas. Pueden fusionarse o dividirse al escribir el plan si el código lo pide, sin perder ninguna función del spec §2.1:

| Página | Cubre | Estado esperado hoy |
|---|---|---|
| `acceso-y-equipo.md` | Inicio de sesión, recuperación de acceso, roles, asignación a salones, Equipo | Disponible (V0) |
| `configuracion.md` | Empresa, salones (modo, buffers, turnos), apariencia, módulos habilitados, políticas | Disponible en parte (V0, V0.5). Onboarding: Planeado (V8) |
| `clientes.md` | Alta, búsqueda, ficha, aviso de teléfono duplicado, etapa comercial | Disponible (V1, V2) |
| `eventos-y-cotizaciones.md` | Captura rápida, borrador, cotización, líneas de precio, catálogo, descuentos | Disponible (V1–V3) |
| `calendario-y-disponibilidad.md` | Calendario, apartar, vencimiento, extender, confirmar, reprogramar, cancelar, bloqueo administrativo, realizado, re-apartar | Disponible (V1, V2) |
| `pagos-y-saldo.md` | Abonos, «Apartar y abonar», anulación, devolución, saldo, sobrepago, confirmación automática | Disponible (V3) |
| `documentos.md` | Recibo, contrato, estado de cuenta, folios, plantillas, PDF, compartir | Disponible (V4) |
| `citas.md` | Citas comerciales, solapamiento por vendedor | En construcción (V5) |
| `mensajes-whatsapp.md` | Recordatorios, plantillas, estados, reintentos, conciliación | En construcción (V5) |
| `comisiones.md` | Tasa congelada, asientos, ajustes, pagos de comisión | Planeado (V6). Revisar qué existe ya en `src/modules/commissions` |
| `caja-gastos-cobros.md` | Gastos, movimientos de caja, comprobantes, cola Aceptar/Rechazar | Planeado (V6) |
| `panel-y-reportes.md` | KPIs de Inicio, reportes, exportación CSV | Disponible en parte (Inicio V0/V1). Reportes: Planeado (V7) |
| `operacion.md` | Instalación, respaldo, restauración, demo, mantenimiento, health | Disponible en parte (V0). Completo: Planeado (V9) |

La columna «Estado esperado» es una hipótesis; quien escribe la página la confirma contra `status.md` y Git.

**Plantilla de página** (secciones obligatorias, en este orden; el script las comprueba):

1. Cabecera de estado (§4).
2. **Qué resuelve:** dos a cuatro frases sin jerga.
3. **Quién puede hacerlo:** tabla rol × acción del área, con enlace a `qa/permisos.md` y al spec §4.3.
4. **Estados y cambios de estado:** si el área los tiene. Diagrama Mermaid y una tabla «desde → hacia, quién, qué lo dispara».
5. **Reglas:** lista numerada `<AREA>-RN-01…`, cada una en forma «si… entonces…» con su fuente (`spec §x`, `D-xx`, `CA-xx`). Incluye lo que el sistema **impide** y el mensaje que ve la persona, cuando existe.
6. **Límites actuales:** lo que falta o se hizo mínimo, y lo diferido (`O-xx`, §2.2 del spec).
7. **Dónde se ve:** pantallas y rutas (`/eventos/[id]`, pestaña Pagos).
8. **Referencias:** spec, alcance y plan de la entrega, pruebas automáticas que cubren el área (solo nombres de archivo).

Las reglas tienen ID estable porque QA y el manual las citan. Un ID no se reutiliza: si una regla desaparece, se marca «retirada en Vn».

### 5.2 Guía de producto (`docs/producto/`) — marketing

- Lenguaje llano, segunda persona hacia el dueño del salón, frases cortas. Sin nombres de tablas, rutas ni siglas internas (`HOLD`, `bps`, `tx`); el glosario traduce.
- Cada beneficio se apoya en una función del catálogo y la enlaza. No se promete nada Planeado como si existiera: se presenta como «próximamente» con su etiqueta.
- `lo-que-no-hace.md` es obligatorio. Recoge las exclusiones del spec §2.3 y los límites actuales, para que marketing no venda lo que no hay (CFDI, pagos en línea, app nativa, etc.).
- Sin precios, planes ni condiciones comerciales: no están en el spec.

### 5.3 Manual de uso (`docs/manual/`)

- Una página por rol, organizada por **tareas** («Apartar una fecha», «Registrar un abono», «Anular un pago»), no por pantallas.
- Cada tarea: para qué sirve, quién puede hacerla, pasos numerados con el texto **exacto** de los botones y etiquetas de la interfaz, qué se ve al terminar, errores frecuentes y qué significan. Enlaza a las reglas del catálogo.
- Solo tareas Disponibles. Lo En construcción va al final, en borrador, marcado «aún no disponible».
- Sin capturas de pantalla en esta entrega. El texto exacto de la interfaz se toma del código (`src/app`, componentes) y se confirma en pantalla durante la verificación (§7).

### 5.4 QA (`docs/qa/`)

**Formato de caso** (tabla o bloque por caso, siempre los mismos campos):

| Campo | Contenido |
|---|---|
| ID | `QA-<AREA>-NN`, estable |
| Título | Qué se comprueba, en una línea |
| Prioridad | `alta` (recorrido principal, dinero, permisos, pérdida de fecha) o `normal` |
| Cubre | Reglas del catálogo (`PAG-RN-03`) y CA del spec (`CA-16`) |
| Rol | P, A o V (y salón asignado si importa) |
| Precondición | Estado de los datos antes de empezar |
| Pasos | Numerados, con texto exacto de la interfaz |
| Resultado esperado | Observable en pantalla, verificable sin leer la base de datos |
| Negativos | Variantes que deben fallar y el mensaje esperado |
| Dispositivo | Móvil (390×844), escritorio (≥1280) o ambos |
| Automatizado | `sí: tests/e2e/x.spec.ts` · `parcial` · `no` (informativo, no exime de ejecutar) |

**Cobertura mínima por área Disponible:**

- Camino feliz de cada tarea del manual.
- Cada regla del catálogo que tenga efecto visible tiene al menos un caso que la cubre.
- Permisos: por cada acción restringida, un caso con el rol que no puede (incluido V intentando un salón no asignado por URL directa, CA-1).
- Estados de pantalla de D-25 donde aplique: carga, error, vacío y contenido extenso.
- Un **recorrido completo** de punta a punta (cliente → captura → apartar → abono → confirmación → contrato), equivalente manual de CA-11.

Las carreras, la idempotencia con clave repetida, el redondeo y otros casos que no se pueden reproducir a mano **no** se escriben como casos manuales. Se listan en `qa/README.md` como «cubierto solo por pruebas automáticas», con el nombre del archivo de prueba.

`qa/permisos.md` traduce la matriz del spec §4.3 a una tabla rol × acción × resultado («permitido», «oculto», «bloqueado con mensaje»), solo para acciones Disponibles. Las celdas que el código resuelva distinto al spec se reportan como hallazgo (§6).

`qa/preparacion.md` explica cómo levantar local (`README.md` raíz) y cómo crear un propietario con `pnpm cli create-owner`, un administrador y un vendedor con salones asignados desde Configuración → Equipo, y los datos mínimos (dos salones, un paquete en el catálogo). No hay script de datos de prueba: el `seed-demo` es de V9. Staging se menciona solo como «pedir acceso al responsable». No se escriben hosts, credenciales ni variables secretas.

### 5.5 Técnica (`docs/tecnica/`) — programadores y agentes

- Semitécnico: explica el porqué y el mapa; el detalle exacto se enlaza (spec §5–§6, `AGENTS.md`, código). No copia las reglas de arquitectura de `AGENTS.md`: las enlaza y explica con un ejemplo real del repo.
- `arquitectura.md`: diagrama de capas (página → Server Action → `requireCtx` → usecase → servicios → Prisma), worker y CLI en la misma imagen, recorrido de una petición real (registrar un abono) con los archivos que toca.
- `modulos.md`: una fila por cada `src/modules/*` y `src/usecases/*` que existe en `main`, generada leyendo el árbol, no el plan: qué tablas posee, qué expone (`service`, `queries`, `schemas`), quién lo llama. Los módulos Planeados aparecen como tales.
- `datos.md`: entidades y relaciones en Mermaid `erDiagram` a partir de `prisma/schema.prisma`, con una frase por entidad. Enlaza al schema; no reproduce columnas.
- `trabajos.md`: colas, crons y CLI que existen (`src/jobs`, `src/cli`), qué disparan y su relación con §8.3 del spec.
- `operacion.md`: lo que existe en `scripts/ops/` y el Dockerfile, variables de entorno por nombre y propósito (nunca valores), y lo Planeado de V9.
- `como-contribuir.md`: el ciclo spec → alcance → plan → SDD → revisión → cierre, con enlaces a `AGENTS.md` y `docs/agent/playbook.md`, más la lista de documentación que se actualiza al cerrar (§8).

## 6. Exactitud y hallazgos

- Lo Disponible se escribe **leyendo el código y las pruebas**: rutas, textos de interfaz, permisos efectivos en `authorize`, estados de los enums. El spec sirve para entender la intención.
- Si el código y el spec discrepan, la documentación describe **lo que hace el código**, marca la regla con «⚠ difiere del spec» y registra el hallazgo en una lista del cierre de la entrega (archivo `docs/superpowers/plans/<fecha>-documentacion-hallazgos.md`). El coordinador decide si se corrige el código, el spec o ninguno. Esta entrega **no** corrige código ni spec.
- Hallazgos ya conocidos al escribir este spec:
  - H-01: `docs/agent/compilacion.md` describe V3b en curso; `main` ya tiene V4b y V5 está en ejecución.
  - H-02: la cabecera del spec dice «implementación no iniciada» (r4). Corregirla requiere aprobación del usuario.
  - H-03: el plan maestro lista V2 como «pendiente de brainstorm» y V4 como «pendiente», aunque ambas están fusionadas.
  - H-04: `src/modules/commissions` y `tests/db/ca12-commissions.test.ts` existen, pero comisiones es V6. Hay que aclarar qué está Disponible.
- Nada de la documentación incluye contraseñas, tokens, contenido de `.env`, hosts de producción ni datos reales de clientes. Los ejemplos usan datos inventados y evidentes («Salón Jardín Demo», teléfono `55 0000 0000`).

## 7. Verificación

Una página no se declara terminada sin:

1. `node scripts/docs/check.mjs` en verde. Script nuevo, sin dependencias, Node 24. Comprueba:
   - enlaces relativos y anclas `#` que existen;
   - cabecera de estado con una de las tres etiquetas en cada página de `funciones/`, `manual/` y `qa/casos/`;
   - secciones obligatorias del catálogo en orden (§5.1);
   - IDs `*-RN-*` y `QA-*` únicos;
   - todo `CA-xx` y `D-xx` citado existe en el spec;
   - toda regla citada por QA o el manual existe en el catálogo;
   - sin patrones de secretos (`BETTER_AUTH_SECRET=`, `postgres://…:…@`, `LEBYTEK_TOKEN=`).
2. `pnpm format` (Prettier) sin cambios en los archivos tocados.
3. **Ejecución real** de los casos QA de prioridad alta de cada área Disponible y del recorrido completo, en local (`pnpm dev` + `pnpm worker`) con el navegador, en móvil y escritorio. Se anota en el cierre qué casos se ejecutaron, con qué resultado y en qué commit. Un caso que falla se corrige en la documentación si el error es del caso, o se registra como hallazgo si el error es del producto.
4. **Lectura por audiencia:** un subagente sin contexto del repo recibe solo `docs/producto/` y responde cinco preguntas («¿sirve para varios salones?», «¿cobra en línea?», «¿manda WhatsApp?»…). Las respuestas deben coincidir con el catálogo. Lo mismo con `docs/manual/vendedor.md` y la tarea «apartar una fecha». Esto mide que el texto se entiende, no que exista.

## 8. Mantenimiento

Cambios en documentos de proceso (última tarea del plan, ver §9):

- **`AGENTS.md`:**
  - en «Documentos de referencia», filas para `docs/README.md`, `funciones/`, `producto/`, `manual/`, `qa/` y `tecnica/` con quién las edita;
  - la excepción de §2 de este spec, en dos frases;
  - en «Cierre», un renglón: «la entrega actualiza su documentación (lista en `docs/agent/playbook.md`) y `node scripts/docs/check.mjs` pasa».
- **`docs/agent/playbook.md`:** una sección nueva, «Documentar una entrega», con la lista de verificación:
  1. cambiar etiquetas de estado;
  2. catálogo: reglas nuevas, cambiadas o retiradas;
  3. manual: tareas nuevas;
  4. QA: casos nuevos y matriz de permisos;
  5. técnica: módulos, datos y trabajos si cambiaron;
  6. producto: solo si cambia lo que el producto hace para el cliente;
  7. glosario;
  8. correr el script.
- **Plan maestro:** en «Reglas de avance», que el cierre de cada Vn incluye la documentación; las filas de V2 y V4 se corrigen (H-03).
- **`package.json`:** script `docs:check` → `node scripts/docs/check.mjs`. Se añade solo en la última tarea, para no chocar con V5.

Quién edita qué, a partir de esta entrega:

- El ejecutor de cada entrega escribe la documentación de su área.
- El coordinador revisa y cierra.
- `producto/` la revisa el usuario antes del merge, porque es lo que se comunica hacia fuera.

## 9. Convivencia con V5 y forma de entrega

- Rama y worktree propios: `docs-mantenimiento` en `.worktrees/docs-mantenimiento`, desde `main`.
- **No se tocan** en ninguna tarea salvo la última: `src/`, `prisma/`, `tests/`, el spec principal, `docs/decisions.md`, `docs/status.md`, `docs/agent/compilacion.md`, `package.json` ni los planes de V5.
- V5 se documenta como **En construcción** según su alcance aprobado (`2026-10-20-v5-citas-whatsapp-scope.md`). Cuando V5 se fusione, su cierre aplica §8 y pasa sus páginas a Disponible. Esta entrega no espera a V5.
- **Última tarea** (después de `git merge main` en la rama para recoger lo que V5 haya fusionado):
  - correcciones H-01 y H-03;
  - `AGENTS.md`, playbook, plan maestro y `package.json` (§8);
  - `README.md` raíz.

  `docs/status.md` y `compilacion.md` los actualiza el coordinador en el cierre, no el ejecutor. H-02 queda para el usuario.
- Fases del plan, en orden. Cada fase es revisable sola:
  1. estructura, `docs/README.md`, glosario, plantillas y `scripts/docs/check.mjs`;
  2. `tecnica/`;
  3. `funciones/`, área por área;
  4. `manual/`;
  5. `qa/` (preparación, permisos, casos) y ejecución real (§7.3);
  6. `producto/`;
  7. lectura por audiencia (§7.4);
  8. mantenimiento y correcciones (§8, última tarea).
- Commits `docs(scope): …`, solo cuando el usuario lo pida (`AGENTS.md`).

## 10. Requisitos y criterios de aceptación

IDs propios con prefijo `DOC-` para no chocar con los `R-xx` y `CA-xx` del spec del producto.

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| DOC-R-01 | Entrada única por audiencia | **DOC-CA-01:** desde `docs/README.md`, cada audiencia llega a su primera página útil en ≤ 2 clics; `README.md` raíz enlaza a `docs/README.md` |
| DOC-R-02 | Catálogo completo del producto V0–V9 | **DOC-CA-02:** cada fila del spec §2.1 y cada entrega del plan maestro aparece en al menos una página de `funciones/` con etiqueta de estado; el script no reporta páginas sin etiqueta ni secciones faltantes |
| DOC-R-03 | Reglas legibles con fuente | **DOC-CA-03:** cada regla `*-RN-*` cita al menos una fuente (`§`, `D-xx` o `CA-xx`) que existe; ninguna página fuera de `funciones/` define una regla sin enlazarla |
| DOC-R-04 | Estado veraz | **DOC-CA-04:** cada etiqueta coincide con `docs/status.md` y Git en el commit de la revisión; ninguna función Planeada o En construcción aparece en `producto/` sin su etiqueta |
| DOC-R-05 | Manual por rol | **DOC-CA-05:** cada tarea Disponible que un rol puede hacer según `qa/permisos.md` aparece en el manual de ese rol con pasos y texto exacto de la interfaz |
| DOC-R-06 | QA ejecutable y completo | **DOC-CA-06:** cada regla con efecto visible tiene ≥ 1 caso; cada acción restringida tiene un caso negativo de permisos; existe el recorrido completo; los casos de prioridad alta y el recorrido se ejecutaron en móvil y escritorio y el resultado está registrado con commit |
| DOC-R-07 | Técnica fiel al árbol | **DOC-CA-07:** `tecnica/modulos.md` lista exactamente los directorios de `src/modules/` y los archivos de `src/usecases/` en `main` al cerrar; `datos.md` incluye todas las entidades de `prisma/schema.prisma` |
| DOC-R-08 | Marketing sin humo | **DOC-CA-08:** `producto/` no contiene rutas, nombres de tablas ni siglas internas fuera del glosario; existe `lo-que-no-hace.md`; la prueba de lectura (§7.4) responde las cinco preguntas en coincidencia con el catálogo |
| DOC-R-09 | Sin secretos | **DOC-CA-09:** el script no encuentra patrones de secretos; ninguna página contiene hosts ni datos reales |
| DOC-R-10 | Mantenimiento instalado | **DOC-CA-10:** `AGENTS.md`, playbook y plan maestro contienen la regla de §8; `pnpm docs:check` existe y pasa |
| DOC-R-11 | Hallazgos registrados, no corregidos | **DOC-CA-11:** existe el archivo de hallazgos con H-01…H-04 y los nuevos, cada uno con fuente y propuesta; ningún archivo de `src/`, `prisma/` ni `tests/` cambia en la rama |

## 11. Fuera de alcance

- Textos de venta, eslóganes, precios, comparativas y material gráfico.
- Capturas de pantalla y video.
- Sitio publicado, buscador y traducción a otros idiomas.
- Mapa detallado de las pruebas automáticas (solo la mención de §5.4).
- Script de datos de prueba o seed (es `seed-demo` de V9).
- Corregir código, el spec, `decisions.md` o `status.md`.
- Documentar las funciones de §2.2 del spec (entregas posteriores no priorizadas), salvo una línea en `lo-que-no-hace.md`.
