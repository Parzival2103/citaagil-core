-- Receta villanov → eventos.csv (diseño §1.1, §2). Solo consulta; nunca datos.
-- Cliente en línea: la clave del cliente es «C» + el id más bajo de los eventos con su mismo teléfono (en
-- dígitos) o, sin teléfono, «E<id>». Nunca el teléfono: es un dato personal. Igual en clientes.sql.
-- Horario: horarioid → inicio/fin (0 = sin horario); fechaFinal en otro día → termina_dia_siguiente.
-- Un horario que termina a las 00:00 se escribe 23:59 del mismo día.
-- Las fechas desde 2050 quedan fuera; clientes.sql y lineas.sql usan el mismo filtro.
SELECT
  CAST(e.id AS CHAR) AS clave,
  IF(REGEXP_REPLACE(e.telefono, '[^0-9]', '') = '', CONCAT('E', e.id),
    CONCAT('C', MIN(e.id) OVER (PARTITION BY REGEXP_REPLACE(e.telefono, '[^0-9]', '')))) AS cliente,
  '' AS salon,
  CAST(e.usuarioid AS CHAR) AS vendedor,
  CAST(e.statusid AS CHAR) AS estado,
  DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
  IFNULL(h.horainicio, '') AS inicio,
  IFNULL(IF(h.horafinal = '00:00', '23:59', h.horafinal), '') AS fin,
  IF(e.fechaFinal IS NOT NULL AND DATE(e.fechaFinal) > DATE(e.fecha) AND h.horafinal <> '00:00', 'si', 'no') AS termina_dia_siguiente,
  IFNULL(t.descripcion, '') AS tipo,
  IFNULL(CAST(p.sillas AS UNSIGNED), '') AS asistentes,
  e.comentario AS notas,
  FORMAT(e.total, 2, 'en_US') AS total,
  DATE_FORMAT(e.fechacreacion, '%Y-%m-%d %H:%i') AS creado,
  '' AS motivo_cancelacion,
  '' AS cargo_cancelacion
FROM Eventos e
LEFT JOIN Horarios h ON h.id = e.horarioid
LEFT JOIN Tipos t ON t.id = e.tipoid
LEFT JOIN Personas p ON p.id = e.personasid
WHERE e.fecha < '2050-01-01'
ORDER BY e.id;
