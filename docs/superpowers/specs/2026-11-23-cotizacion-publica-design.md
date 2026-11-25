# Cotización rápida en la página pública — diseño

**Estado:** borrador para revisión del usuario · 2026-11-23 · contrastado con `main` en `dbb35c2` (1.2.0).
**Versión objetivo:** 1.3.0 (MENOR: una migración).
**Relacionados:** `2026-11-07-landing-design.md` (página pública, D-31), `2026-10-12-cita-agil-single-tenant-design.md` D-20 (catálogo), `docs/funciones/pagina-publica.md`, `docs/funciones/configuracion.md` (CFG-RN-22).

## 1. Problema y objetivo

Hoy el visitante de la página pública ve tarjetas de paquetes con un precio «Desde» que escribe el operador a mano, y solo puede pedir cotización por WhatsApp. No puede ver cuánto costaría armar lo que le interesa, y el Propietario no decide qué se muestra.

Objetivo: que el visitante arme en el mismo navegador una cotización rápida con un paquete y servicios extras del catálogo que el Propietario haya marcado como públicos, y vea un **subtotal estimado**. No imprime, no descarga y no se guarda nada: es una vista rápida. Si quiere seguir, escribe por WhatsApp con su selección ya redactada.

## 2. Decisiones tomadas con el usuario (2026-11-23)

| #   | Decisión                                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1 | Los paquetes y precios salen del **catálogo de la aplicación**, con una **marca pública** que enciende el Propietario. No salen del contenido que carga el operador.                                                              |
| D-2 | El visitante elige **un paquete** y, si quiere, **servicios** con su cantidad. El subtotal es paquete más servicios.                                                                                                              |
| D-3 | Al terminar, un botón abre **WhatsApp con la selección y el subtotal** en el mensaje. Es un enlace: la aplicación no guarda nada. El botón solo se activa con un paquete elegido.                                                |
| D-4 | La cotización es un **bloque nuevo debajo de las tarjetas de paquetes**. Las tarjetas actuales (texto del operador) no cambian.                                                                                                   |
| D-5 | Enfoque **A**: el servidor entrega la lista pública al pintar la página y el navegador suma en memoria. Sin ruta nueva. Se descartan la ruta que calcula en el servidor y copiar el catálogo al contenido al cargar la página. |

## 3. Alcance

**Entra:** el campo «público» en paquetes y servicios y su migración; el interruptor en Configuración → Catálogo; la lectura pública de esos elementos; el bloque «Arma tu cotización»; el mensaje de WhatsApp con la selección; pruebas y documentación.

**No entra:** el interruptor en el asistente de arranque; elegir fecha o salón dentro de la cotización (la consulta de disponibilidad sigue aparte); descuentos, impuestos o anticipo; varios paquetes a la vez; reemplazar las tarjetas actuales; que el Propietario edite el contenido de la página; guardar, imprimir o descargar la cotización; cualquier rastro del visitante.

## 4. Arquitectura

### 4.1 Datos

- `Package` y `Service` ganan `isPublic Boolean @default(false) @map("is_public")`. Una migración nueva, aditiva y sin recalcular nada: todo lo existente queda **no público**, así que nada se publica por accidente al actualizar.
- Archivar un paquete o servicio lo saca de la página aunque conserve la marca. Desarchivar lo devuelve con la marca que tenía.
- Dinero como siempre: `bigint` en centavos, viaja como cadena (`AGENTS.md`).

### 4.2 Quién lo escribe

- Solo el **Propietario** enciende o apaga la marca, igual que cualquier edición del catálogo (D-20, CFG-RN-22). El catálogo existe en Plus y Max (`areaOn(plan, 'catalog')`).
- El cambio pasa por el servicio del catálogo (`src/modules/catalog`), dentro de una transacción con su entrada de auditoría, como las demás ediciones. Usa la acción `catalog.manage` que ya tienen las demás ediciones del catálogo (solo el Propietario); no se agrega ninguna acción de permisos nueva.

### 4.3 Quién lo lee

- La lectura pública vive junto a `landingQueries.getPublished()` y ya lee `venue` y `company` por la misma razón (D-31: lectura pública sin `ctx`). Devuelve solo `{ id, nombre, precio }` de los paquetes y servicios con `isPublic = true` y `archivedAt = null`, en orden de nombre. **Nada más del catálogo sale** (ni fechas, ni ids internos de otros registros, ni conteos).
- Si la instalación no tiene el área de catálogo (Starter) o no hay ningún paquete público, el bloque no se pinta. No hay mensaje vacío.
- La página sigue sin cookies propias ni analítica (PUB-RN-10).

### 4.4 El bloque «Arma tu cotización»

- Un componente de cliente (`'use client'`) recibe la lista ya leída y guarda la selección **solo en memoria de React**: sin `localStorage`, sin cookies, sin petición al servidor al cotizar.
- **Paquete:** una lista de opciones de selección única. Mientras no elija uno, no hay subtotal ni botón de WhatsApp, y los servicios no se ofrecen.
- **Servicios:** cada uno con un control de cantidad de 0 a 99 (táctil, mínimo 44 px, con etiqueta además del número). Cantidad 0 equivale a no elegirlo.
- **Subtotal:** suma de `precio del paquete + Σ(precio × cantidad)` en `bigint`, formateada con el formateador de importes ya existente. Se muestra con la leyenda «Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha».
- **Botón «Enviar mi cotización por WhatsApp»:** abre `https://wa.me/52<teléfono>?text=…` con `enlaceWhatsapp` (el mismo helper de hoy). El texto lo arma una función pura nueva, sin usar la plantilla del operador, con este formato:

  ```
  Hola, quiero cotizar con <Empresa>:
  • <Paquete> — $X
  • 2 × <Servicio> — $Y
  Subtotal estimado: $Z
  ¿Me confirman disponibilidad y el precio final?
  ```

- Un restablecer deja el bloque en blanco. Nada de lo elegido sobrevive a recargar la página, y es a propósito.
- Sin WhatsApp configurado en el contenido de la página, el botón no se pinta y el subtotal sigue funcionando.

### 4.5 Qué cambia en la pantalla del Propietario

En Configuración → Catálogo, cada fila de paquete y de servicio gana un interruptor **«Mostrar en la página pública»**, apagado por omisión, con su etiqueta visible (no solo color) y un aviso de éxito solo cuando el servidor confirma. No cambia el resto de la lista.

## 5. Reglas nuevas (números provisionales; se fijan al editar `docs/funciones`)

- **PUB-RN-16** Quién decide. Solo salen en la cotización los paquetes y servicios que el Propietario marcó como públicos y que no están archivados. Por omisión nada es público.
- **PUB-RN-17** Qué calcula. Un paquete más servicios con cantidad, a los precios vigentes del catálogo. Es un cálculo estimado: no incluye impuestos, descuentos ni anticipo, no depende de la fecha ni del salón, y no aparta nada.
- **PUB-RN-18** Sin rastro. La cotización vive solo en la pantalla del visitante: no se guarda, no se imprime ni se descarga, y la aplicación no registra qué cotizó (se suma a PUB-RN-10).
- **PUB-RN-19** Contacto. «Enviar mi cotización por WhatsApp» lleva la selección y el subtotal en el mensaje y exige un paquete elegido. Es un enlace, como el resto (PUB-RN-08).
- **CFG-RN-22** se amplía: el interruptor «Mostrar en la página pública», su efecto y su valor por omisión.

## 6. Casos límite

| Caso                                                         | Qué pasa                                                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Starter o ningún paquete público                             | El bloque no aparece.                                                                                      |
| Paquete público sin servicios públicos                       | Solo el paquete y su subtotal, sin sección de servicios.                                                   |
| El Propietario cambia un precio mientras el visitante cotiza | El visitante ve el precio que cargó la página; recargar muestra el nuevo. El salón confirma el precio final. |
| Precio 0                                                     | Se muestra y suma igual.                                                                                   |
| Nombre muy largo o muchos servicios                          | El texto se parte (`overflow-wrap`); sin desborde horizontal a 390 px.                                     |
| Un servicio con cantidad 99                                  | Suma en `bigint`; sin pérdida de precisión.                                                                |
| Navegador sin JavaScript                                     | La página sigue siendo la de hoy; el bloque no se pinta (necesita JavaScript).                             |

## 7. Pruebas

- **Unitarias:** la suma en centavos (paquete, servicios, cantidad 0 y 99, precio 0, importes grandes); el texto del mensaje de WhatsApp (con y sin servicios, caracteres especiales, acentos, longitud); la regla «sin paquete no hay botón».
- **Base de datos:** la lectura pública devuelve solo lo marcado y no archivado; por omisión nada; un archivado con la marca no sale; solo el Propietario cambia la marca (Administrador y Vendedor reciben prohibido); la edición deja auditoría; Starter no ve el bloque.
- **E2E:** el Propietario enciende dos paquetes y un servicio; en `/` aparece el bloque, el subtotal cambia al elegir y el enlace de WhatsApp lleva la selección; con la marca apagada no aparece; el bloque no hace ninguna petición de red al cotizar.
- **Revisión renderizada** (D-25, CA-25): 390×844 y 1280×800 en carga, vacío, contenido extenso y con el subtotal grande. La página pública usa los colores del salón; la revisión incluye ver que el bloque los respeta.

## 8. Documentación y contrato

Cambia contrato, así que **requiere aprobación del usuario antes de implementarse**:

- Spec: D-20 (el catálogo gana la marca pública) y D-31 (la página pública suma la cotización), con su fila nueva en la tabla de revisiones y en `docs/decisions.md`. Sin permisos nuevos y sin CA nuevo, salvo que el usuario pida uno.
- `docs/funciones/pagina-publica.md` (PUB-RN-16 a PUB-RN-19 y «Límites actuales») y `docs/funciones/configuracion.md` (CFG-RN-22).
- `docs/manual/propietario.md` (cómo marcar lo público), `docs/qa/casos/pagina-publica.md` y `docs/qa/casos/configuracion.md`, `docs/tecnica/pagina-publica.md` y `docs/tecnica/datos.md` (el campo nuevo).
- `CHANGELOG.md` y `docs/versiones/1.3.0.md`.

## 9. Versión

MENOR (1.3.0): lleva una migración aditiva. No hay variables de entorno nuevas ni scripts que subir. Es un cambio de producto, así que va en su propio PR, no dentro de la tanda de ajustes 1.2.1.

## 10. Riesgos

- **Precio visible en público.** Es la parte delicada: por eso nada es público por omisión y la marca es una decisión explícita del Propietario. Mitigación: texto claro en el interruptor («los visitantes de tu página verán este nombre y precio»).
- **Cotización distinta al precio real.** Un visitante puede ver un subtotal y esperar ese precio. Mitigación: la leyenda de estimado y que el salón confirma; sin impuestos ni descuentos prometidos.
- **Dos listas de paquetes en la misma página** (tarjetas del operador y catálogo público) pueden decir cosas distintas. Es una consecuencia aceptada de la decisión D-4; la documentación del operador lo dice y queda como siguiente paso unificarlas si estorba.
- **Carga de la página.** La lectura añade una consulta pequeña (dos tablas pequeñas) a una página que ya hace varias; no hace falta caché.
