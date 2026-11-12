# Documentación técnica

Esta carpeta es para programadores y agentes que van a leer o cambiar el código. Explica el porqué y el mapa del sistema; el detalle exacto se enlaza al [spec del producto](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md), a [`AGENTS.md`](../../AGENTS.md) y al código, sin copiarlos.

Empieza por la arquitectura, sigue con el mapa de módulos y los datos, y deja la operación y la guía para contribuir para cuando las necesites. Las reglas del producto viven en el [catálogo de funciones](../funciones/README.md).

## Páginas

Orden de lectura:

1. [Arquitectura](arquitectura.md): las capas, el recorrido real de «registrar un abono» y las piezas transversales (permisos, dinero, tiempo, errores, idempotencia).
2. [Módulos y casos de uso](modulos.md): una fila por módulo y por caso de uso, con las tablas que posee cada módulo y quién lo usa.
3. [Datos](datos.md): el diagrama de entidades del esquema de Prisma y una frase por entidad.
4. [Trabajos y comandos](trabajos.md): las colas de pg-boss, sus handlers y los comandos de `pnpm cli`.
5. [Operación](operacion.md): imagen, Compose, preparación del VPS y del hosting, publicación de versiones, actualización con ventana, alertas, respaldos y restauración, salud del sistema, variables de entorno, la importación de datos de un sistema anterior y la página pública de un cliente.
6. [Importación](importacion.md): formato canónico, mapa, recetas SQL, `import_records`, guardias, reporte y códigos de salida (importador, En construcción).
7. [Página pública](pagina-publica.md): la tabla `landing`, el formato de `contenido.json`, las fotos, las rutas públicas, la excepción de lectura sin sesión y los límites por IP (D-31, En construcción).
8. [Cómo contribuir](como-contribuir.md): el ciclo de una entrega, los comandos de verificación y dónde se documenta.
9. [Interfaz](interfaz.md): mapa de la identidad visual, los patrones de componentes y las decisiones por pantalla.

Las reglas de arquitectura que no se negocian están en [AGENTS.md](../../AGENTS.md#arquitectura-que-no-se-negocia-en-una-tarea); aquí se explican con ejemplos.
