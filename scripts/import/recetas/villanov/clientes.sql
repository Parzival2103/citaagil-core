-- Receta villanov → clientes.csv. Solo consulta; nunca datos.
-- El sistema viejo guarda el cliente en línea en cada evento. Los eventos con el mismo teléfono (en dígitos)
-- son un cliente. Su clave NO es el teléfono (iría al reporte, la bitácora e import_records, diseño §5.5,
-- §5.6, §6): es «C» + el id más bajo de sus eventos; sin teléfono, «E» + el id del evento. eventos.sql usa
-- la misma expresión. Nombre y teléfono del evento más antiguo de cada clave; creado = su fechacreacion.
-- La fusión por teléfono normalizado (52…, 01…) la hace el importador con aviso.
WITH e AS (
  SELECT id, nombre, telefono, fechacreacion, REGEXP_REPLACE(telefono, '[^0-9]', '') AS digitos
  FROM Eventos
  WHERE fecha < '2050-01-01'
), k AS (
  SELECT e.*, IF(digitos = '', CONCAT('E', id), CONCAT('C', MIN(id) OVER (PARTITION BY digitos))) AS clave FROM e
), r AS (
  SELECT k.*, ROW_NUMBER() OVER (PARTITION BY clave ORDER BY fechacreacion, id) AS n FROM k
)
SELECT
  clave,
  nombre,
  telefono,
  DATE_FORMAT(fechacreacion, '%Y-%m-%d %H:%i') AS creado
FROM r
WHERE n = 1
ORDER BY clave;
