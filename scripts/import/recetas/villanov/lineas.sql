-- Receta villanov → lineas.csv. Solo consulta; nunca datos.
-- Una línea base por evento con total > 0 y una línea
-- servicio por cada extra activo (Extraseventos.statusid = 1). Con líneas, el importador ignora eventos.total.
-- La cantidad del extra puede traer decimales: se redondea hacia arriba (mínimo 1) y el precio unitario
-- es total / cantidad con dos decimales.
SELECT evento, tipo, descripcion, cantidad, precio_unitario
FROM (
  SELECT
    e.id AS orden_evento, 0 AS orden_linea,
    CAST(e.id AS CHAR) AS evento,
    'base' AS tipo,
    'Contratado en el sistema anterior' AS descripcion,
    '1' AS cantidad,
    FORMAT(e.total, 2, 'en_US') AS precio_unitario
  FROM Eventos e
  WHERE e.fecha < '2050-01-01' AND e.total > 0
  UNION ALL
  SELECT
    e.id, x.id,
    CAST(e.id AS CHAR),
    'servicio',
    IFNULL(NULLIF(TRIM(ex.nombre), ''), 'Extra'),
    CAST(GREATEST(CEIL(x.cantidad), 1) AS CHAR),
    FORMAT(x.total / GREATEST(CEIL(x.cantidad), 1), 2, 'en_US')
  FROM Extraseventos x
  JOIN Eventos e ON e.id = x.eventoid
  LEFT JOIN Extras ex ON ex.id = x.extraid
  WHERE x.statusid = 1 AND e.fecha < '2050-01-01'
) l
ORDER BY orden_evento, orden_linea;
