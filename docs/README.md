# Documentación de Cita Ágil

Cita Ágil organiza reservas, clientes y pagos de salones, jardines y espacios de eventos en un solo lugar, en lugar de libretas, hojas de cálculo y conversaciones de WhatsApp. Prioriza capturar rápido, ver con claridad cuánto falta por cobrar y confiar en la disponibilidad de las fechas, sobre todo desde el celular.

## ¿Quién eres?

| ¿Quién eres?         | Empieza aquí                   | Luego                                                         |
| -------------------- | ------------------------------ | ------------------------------------------------------------- |
| Programador o agente | [Técnica](tecnica/README.md)   | [`AGENTS.md`](../AGENTS.md), [Funciones](funciones/README.md) |
| Marketing            | [Producto](producto/README.md) | [Glosario](glosario.md)                                       |
| QA                   | [QA](qa/README.md)             | [Funciones](funciones/README.md)                              |
| Usuario del producto | [Manual](manual/README.md)     |                                                               |

## Cómo está organizada

Una regla, un lugar legible: el [spec del producto](superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md) es el contrato y manda si hay diferencias. El [catálogo de funciones](funciones/README.md) es el único lugar donde cada regla se explica en lenguaje llano y con su fuente. Las demás carpetas enlazan al catálogo en vez de copiarlo, y solo resumen en una frase cuando la lectura lo necesita.

Cada función del catálogo, del manual y de QA lleva una de tres etiquetas de disponibilidad:

- **Disponible** (desde Vn): ya está en `main` y cerrada; la página describe el comportamiento real.
- **En construcción** (Vn): tiene alcance o plan aprobado y se está programando; lo escrito puede cambiar.
- **Planeado** (Vn): solo existe en el spec o en el plan maestro; puede cambiar y no se debe probar ni anunciar como existente.

Si un término no te suena, búscalo en el [glosario](glosario.md).

## Importar datos de un sistema anterior

Para cargar en una instalación nueva los clientes, eventos, abonos y gastos de otro sistema: las reglas están en [Importación desde un sistema anterior](funciones/importacion.md), el formato y las recetas en [Importación (técnica)](tecnica/importacion.md), el paso a paso del operador en [Importar datos de un sistema anterior](tecnica/operacion.md#importar-datos-de-un-sistema-anterior) y el caso de QA en [QA-IMP-01](qa/casos/importacion.md#qa-imp-01--importar-el-juego-ficticio-en-una-instalación-nueva). Es una entrega **En construcción**.

## Página pública de la instalación

Para mostrar a quien aún no es cliente las fotos, los espacios y los paquetes del salón y dejarle consultar una fecha: las reglas están en [Página pública](funciones/pagina-publica.md), el formato, las rutas y los límites en [Página pública (técnica)](tecnica/pagina-publica.md), el paso a paso del operador en [Página pública de un cliente](tecnica/operacion.md#página-pública-de-un-cliente) y el caso de QA en [QA-PUB-01](qa/casos/pagina-publica.md#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas). Es una entrega **En construcción**. Si el Propietario marca paquetes y servicios del catálogo como públicos, el visitante también arma una cotización rápida ([PUB-RN-16 a PUB-RN-19](funciones/pagina-publica.md#reglas), [QA-PUB-02](qa/casos/pagina-publica.md#qa-pub-02--marcar-paquetes-y-armar-una-cotización)).

## Documentos de coordinación

Estos documentos los mantiene el coordinador de cada entrega; no se reorganizan aquí.

- [Spec del producto](superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md): el contrato con decisiones, reglas, permisos y criterios de aceptación.
- [`status.md`](status.md): estado actual, pendientes, siguiente tarea y registro de cierres.
- [`decisions.md`](decisions.md): índice de decisiones aprobadas y su motivo.
- [Plan maestro](superpowers/plans/2026-10-12-cita-agil-master-plan.md): índice de entregas y sus dependencias.
- [Notas de la 1.1.0](versiones/1.1.0.md): qué hay de nuevo para el salón y notas técnicas del operador.
- [Notas de la 1.1.1](versiones/1.1.1.md): avisos al centro, ajustes del calendario y la página pública desde la consola.
- [Notas de la 1.1.3](versiones/1.1.3.md): calendario más claro, citas en el mes, ventanas flotantes en pagos, motivo del precio solo cuando hace falta, Inicio y barra del celular, y el arreglo de los 502.
- [Notas de la 1.1.2](versiones/1.1.2.md): calendario en tres colores, avisos al cancelar, reprogramar y marcar realizado, y la barra del celular.
