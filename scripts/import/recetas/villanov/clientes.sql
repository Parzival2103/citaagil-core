-- Receta villanov → clientes.csv. Solo consulta; nunca datos.
-- El sistema viejo guarda el cliente en línea en cada evento. Una fila por clave de cliente (la misma de
-- eventos.sql): nombre y teléfono del evento más antiguo con esa clave; creado = su fechacreacion.
-- La fusión por teléfono normalizado (52…, espacios) la hace el importador con aviso.
WITH e AS (
  SELECT
    id, nombre, telefono, fechacreacion,
    IF(REGEXP_REPLACE(telefono, '[^0-9]', '') = '', CONCAT('E', id), REGEXP_REPLACE(telefono, '[^0-9]', '')) AS clave
  FROM Eventos
  WHERE fecha < '2050-01-01'
), r AS (
  SELECT e.*, ROW_NUMBER() OVER (PARTITION BY clave ORDER BY fechacreacion, id) AS n FROM e
)
SELECT
  clave,
  nombre,
  telefono,
  DATE_FORMAT(fechacreacion, '%Y-%m-%d %H:%i') AS creado
FROM r
WHERE n = 1
ORDER BY clave;
