# Registro de ejecuciones

Cada fila es una ejecución real. Un caso que falla por error del caso se corrige en su archivo; uno que falla por el producto se registra como hallazgo.

Entorno de esta sesión: worktree `docs-mantenimiento`, base `citaagil_docs`, `http://localhost:3200`, `pnpm worker` en marcha, paquete «Paquete Básico Demo» a `$12,000.00` cargado en la base (H-12). Usuarios de prueba creados según [Preparación](preparacion.md) (correos y contraseñas fuera del repositorio).

| Fecha      | Commit  | Caso                       | Rol               | Dispositivo   | Resultado             | Nota                                                                                                                                                                                                                                                         |
| ---------- | ------- | -------------------------- | ----------------- | ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-10-22 | b76c0b2 | QA-REC-01                  | Vendedor (Jardín) | Móvil 390×844 | pasa                  | Pasos 1–9 verificados en pantalla: cliente Laura Recorrido, borrador, paquete, apartado, abonos 1000+2600, Confirmado, contrato C-000001 con Descargar/Compartir, Historial Abono→Confirmado por anticipo→Abono. Paso 10 (punto en calendario) no reabierto. |
| 2026-10-22 | b76c0b2 | QA-REC-02                  | Administrador     | Escritorio    | no ejecutado (sesión) | Preparación lista (admin con dos salones). Queda pendiente por tiempo de sesión; ver ruling en la bitácora SDD.                                                                                                                                              |
| 2026-10-22 | b76c0b2 | (prep)                     | Propietario       | Escritorio    | pasa                  | Preparación: dos salones, admin, vendedor, create-owner CLI, paquete por SQL. Hydration warning en login/shell → H-51.                                                                                                                                       |
| 2026-10-22 | b76c0b2 | (duda)                     | Vendedor          | Móvil         | pasa (observación)    | «Compartir» aparece junto a Descargar en recibos y contrato (punto dudoso de 10b). No se abrió la hoja nativa del SO en este entorno.                                                                                                                        |
| 2026-10-22 | b76c0b2 | restantes alta Disponibles | —                 | —             | no ejecutado (sesión) | 87 casos `Prioridad: alta` en áreas Disponibles; solo REC-01 corrido de punta a punta. DOC-CA-06 queda parcialmente verificado.                                                                                                                              |

## Pruebas de lectura

Fecha: 2026-10-22 · Commit de la guía al preguntar: `b76c0b2` (producto) → corrección WhatsApp en el commit de esta tarea.

### Marketing (`docs/producto/*` + `docs/glosario.md`)

| #   | Pregunta                                   | Esperado                          | Obtenido (1.ª pasada) | Obtenido (tras corrección) |
| --- | ------------------------------------------ | --------------------------------- | --------------------- | -------------------------- |
| 1   | ¿Sirve para un negocio con varios salones? | Sí                                | Sí                    | —                          |
| 2   | ¿Se puede cobrar en línea con tarjeta?     | No                                | No                    | —                          |
| 3   | ¿Manda recordatorios por WhatsApp hoy?     | Próximamente (En construcción V5) | No                    | Próximamente               |
| 4   | ¿Emite facturas CFDI?                      | No                                | No                    | —                          |
| 5   | ¿Hay que instalar una app en el celular?   | No; funciona en el navegador      | No                    | —                          |

Corrección: `docs/producto/README.md` y `lo-que-no-hace.md` dejan claro que los avisos de cita por WhatsApp están **Próximamente** (hoy no) y que los recordatorios de cobro al cliente son En el plan.

### Vendedor (`docs/manual/vendedor.md` + `docs/glosario.md`)

| #   | Pregunta                                                        | Esperado                                          | Obtenido |
| --- | --------------------------------------------------------------- | ------------------------------------------------- | -------- |
| 1   | Pasos para apartar una fecha y cobrar el anticipo               | Pasos de la tarea del manual («Apartar y abonar») | Coincide |
| 2   | Si el cliente no paga nada en el plazo del apartado             | Se libera (Vencido)                               | Coincide |
| 3   | Si pagó una parte, no el anticipo completo, y se acaba el plazo | No se libera; decide el administrador (D-14)      | Coincide |
| 4   | ¿Puedes cobrar sobre un borrador?                               | No; hay que apartar (D-15)                        | Coincide |
