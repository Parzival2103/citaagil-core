-- Receta villanov → abonos.csv. Solo consulta; nunca datos.
-- Método: con comprobante es transferencia; sin comprobante (NULL o vacío), efectivo.
-- estado = statusid crudo; el mapa lo traduce (11 aceptado, 0/1 por revisar, 12 rechazado).
SELECT
  CAST(a.id AS CHAR) AS clave,
  CAST(a.eventoid AS CHAR) AS evento,
  FORMAT(a.monto, 2, 'en_US') AS importe,
  IF(IFNULL(a.comprobanteUrl, '') = '', 'efectivo', 'transferencia') AS metodo,
  DATE_FORMAT(a.fecha, '%Y-%m-%d %H:%i') AS fecha,
  a.referencia AS referencia,
  CAST(a.statusid AS CHAR) AS estado
FROM Abonos a
ORDER BY a.id;
