# QA

Esta carpeta es para quien prueba Cita Ágil. Reúne la preparación del entorno, la matriz de permisos y los casos de prueba manuales por área. Cada caso cita las reglas del [catálogo de funciones](../funciones/README.md) que comprueba y se escribe para ejecutarse sin leer la base de datos.

Un caso tiene prioridad `alta` si cubre el recorrido principal, dinero, permisos o la pérdida de una fecha; el resto es `normal`. Solo se ejecutan los casos de áreas **Disponibles**; los de áreas en construcción llevan la marca «no ejecutar». Las carreras de concurrencia, la idempotencia con clave repetida y el redondeo no se pueden reproducir a mano: se cubren solo con pruebas automáticas.

## Páginas

| Página                        | Para qué sirve                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| [Preparación](preparacion.md) | Levantar el entorno local, crear un usuario por rol y los datos mínimos de prueba   |
| [Permisos](permisos.md)       | Qué puede hacer, ver o no ver cada rol, acción por acción, para los casos negativos |
