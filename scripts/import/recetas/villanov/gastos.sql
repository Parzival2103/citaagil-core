-- Receta villanov → gastos.csv. Solo consulta; nunca datos.
-- Categoría y proveedor: el nombre del proveedor; el mapa lo traduce a categoría («*» = OTHER).
-- eventoid = 0 es un gasto general (sin evento).
-- Los gastos con fecha 0000-00-00 quedan fuera aquí (WHERE fecha > '1900-01-01'): no tienen fecha que
-- importar. No llegan al CSV, así que el reporte no los cuenta como rechazados; el operador los revisa
-- en el sistema viejo si importan.
SELECT
  CAST(g.id AS CHAR) AS clave,
  FORMAT(g.monto, 2, 'en_US') AS importe,
  IFNULL(p.nombre, '') AS categoria,
  DATE_FORMAT(g.fecha, '%Y-%m-%d %H:%i') AS fecha,
  g.concepto AS concepto,
  IF(g.eventoid = 0, '', CAST(g.eventoid AS CHAR)) AS evento,
  IFNULL(p.nombre, '') AS proveedor,
  CAST(g.statusid AS CHAR) AS estado
FROM Gastos g
LEFT JOIN Proveedores p ON p.id = g.proveedorid
WHERE g.fecha > '1900-01-01'
ORDER BY g.id;
