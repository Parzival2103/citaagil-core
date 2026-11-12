-- Mini volcado SINTÉTICO para la prueba de sql-a-csv.sh (diseño §8). Nombres, teléfonos (664000xxxx),
-- importes y textos son inventados. Los CREATE TABLE copian solo la estructura de villanov_db; ningún
-- INSERT viene del volcado real.
-- Igual que la cabecera de phpMyAdmin del volcado real: sin modo estricto en esta sesión, para que la
-- fecha 0000-00-00 de un gasto entre como en el sistema viejo.
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";
SET NAMES utf8mb4;

CREATE TABLE `Abonos` (
  `id` int(11) NOT NULL,
  `eventoid` int(11) NOT NULL,
  `monto` float(11,2) NOT NULL,
  `fecha` datetime NOT NULL DEFAULT current_timestamp(),
  `referencia` varchar(155) NOT NULL,
  `statusid` int(11) NOT NULL,
  `usuarioid` int(11) NOT NULL,
  `recibeid` int(11) NOT NULL,
  `comprobanteUrl` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Eventos` (
  `id` int(11) NOT NULL,
  `nombre` varchar(55) NOT NULL,
  `fecha` datetime DEFAULT NULL,
  `fechaFinal` datetime DEFAULT NULL,
  `fechacreacion` datetime NOT NULL DEFAULT current_timestamp(),
  `telefono` varchar(55) NOT NULL,
  `personasid` int(11) DEFAULT NULL,
  `total` float(11,2) NOT NULL,
  `comentario` varchar(155) NOT NULL,
  `statusid` int(11) NOT NULL,
  `usuarioid` int(11) NOT NULL,
  `clientefrecuenteid` int(11) DEFAULT NULL COMMENT 'Cliente frecuente dueno del evento (opcional)',
  `horarioid` int(11) NOT NULL,
  `tipoid` int(11) NOT NULL,
  `comision` int(11) NOT NULL,
  `deposito` decimal(10,2) NOT NULL DEFAULT 0.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `Extras` (
  `id` int(11) NOT NULL,
  `nombre` varchar(155) NOT NULL,
  `descripcion` varchar(255) NOT NULL,
  `precio` float(11,2) NOT NULL,
  `statusid` int(11) NOT NULL,
  `usuarioid` int(11) NOT NULL DEFAULT 1,
  `porcentaje` float(11,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Extraseventos` (
  `id` int(11) NOT NULL,
  `eventoid` int(11) NOT NULL,
  `extraid` int(11) NOT NULL,
  `cantidad` float(11,2) NOT NULL,
  `total` float(11,2) NOT NULL,
  `statusid` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Gastos` (
  `id` int(11) NOT NULL,
  `proveedorid` int(11) NOT NULL,
  `monto` float(11,2) NOT NULL,
  `fecha` datetime NOT NULL DEFAULT current_timestamp(),
  `concepto` varchar(155) NOT NULL,
  `statusid` int(11) NOT NULL,
  `eventoid` int(11) NOT NULL,
  `abonoid` int(11) DEFAULT NULL COMMENT 'Abono/deposito que financia este gasto',
  `usuarioid` int(11) DEFAULT NULL,
  `comprobanteUrl` varchar(255) NOT NULL,
  `reembolsado_caja` tinyint(1) NOT NULL DEFAULT 0 COMMENT '1 = caja ya liquidó al inversor',
  `reembolsado_en` datetime DEFAULT NULL,
  `reembolsado_por_usuarioid` int(10) UNSIGNED DEFAULT NULL,
  `registradoPor` int(11) DEFAULT NULL COMMENT 'Usuario sistema que dio de alta',
  `editadoPor` int(11) DEFAULT NULL COMMENT 'Último usuario que editó',
  `editadoUltimaFecha` datetime DEFAULT NULL COMMENT 'Última edición',
  `mes_estadistica` date DEFAULT NULL COMMENT 'Mes contable en estadísticas; YYYY-MM-01 o NULL'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `Horarios` (
  `id` int(11) NOT NULL,
  `descripcion` varchar(111) NOT NULL,
  `horainicio` varchar(111) NOT NULL,
  `horafinal` varchar(111) NOT NULL,
  `duracion` int(11) NOT NULL,
  `statusid` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Personas` (
  `id` int(11) NOT NULL,
  `descripcion` varchar(155) NOT NULL,
  `mesas` float(11,2) NOT NULL,
  `sillas` float(11,2) NOT NULL,
  `precio` float(11,2) NOT NULL,
  `statusid` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Proveedores` (
  `id` int(11) NOT NULL,
  `nombre` varchar(155) NOT NULL,
  `telefono` varchar(155) NOT NULL,
  `descripcion` varchar(255) NOT NULL,
  `porcentaje` float(11,3) NOT NULL,
  `statusid` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;
CREATE TABLE `Tipos` (
  `id` int(11) NOT NULL,
  `descripcion` varchar(111) NOT NULL,
  `statusid` int(11) NOT NULL,
  `deposito` decimal(10,2) NOT NULL DEFAULT 1000.00
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- Filas inventadas.
-- Horario 5 termina a las 00:00 (sale 23:59); el 7 cruza la noche.
INSERT INTO `Horarios` (`id`, `descripcion`, `horainicio`, `horafinal`, `duracion`, `statusid`) VALUES
(1, 'Matutino', '10:00', '15:00', 5, 1),
(2, 'Vespertino', '16:00', '21:00', 5, 1),
(5, 'Hasta medianoche', '18:00', '00:00', 6, 1),
(7, 'Nocturno', '20:00', '02:00', 6, 1);

INSERT INTO `Tipos` (`id`, `descripcion`, `statusid`, `deposito`) VALUES
(1, 'Boda', 1, 1000.00),
(2, 'XV años', 1, 1000.00),
(3, 'Cumpleaños', 1, 500.00);

INSERT INTO `Personas` (`id`, `descripcion`, `mesas`, `sillas`, `precio`, `statusid`) VALUES
(1, '100 personas', 10.00, 100.00, 0.00, 1),
(2, '50 personas', 5.00, 50.00, 0.00, 1),
(3, '80 personas', 8.00, 80.00, 0.00, 1);

INSERT INTO `Proveedores` (`id`, `nombre`, `telefono`, `descripcion`, `porcentaje`, `statusid`) VALUES
(1, 'Nomina', '', 'Pago de personal', 0.000, 1),
(2, 'CFE', '', 'Luz', 0.000, 1),
(3, 'Florería Prueba', '6640000901', 'Flores', 0.000, 1),
(4, 'Servicios Externos', '', 'Sonido y otros', 0.000, 1);

INSERT INTO `Extras` (`id`, `nombre`, `descripcion`, `precio`, `statusid`, `usuarioid`, `porcentaje`) VALUES
(1, 'Mesa de dulces', 'Mesa de dulces chica', 2500.00, 1, 1, 0.00),
(2, 'Brincolín', 'Brincolín inflable', 900.00, 1, 1, 0.00),
(3, 'Hora extra', 'Hora adicional de salón', 1000.00, 1, 1, 0.00);

-- 101: liquidado (15,000 + extras 2,500 + 1,500 = abonos 10,000 + 9,000), con extras.
-- 102: teléfono con 52, horario 7 (termina al día siguiente), notas con coma, comillas y salto de línea.
-- 103: sin teléfono, sin horario (0), cotizado, total 0.
-- 104: mismo cliente que 101 con otro formato de teléfono; cancelado; horario que termina a las 00:00.
-- 105: fecha de 2099, fuera del filtro de la receta.
INSERT INTO `Eventos` (`id`, `nombre`, `fecha`, `fechaFinal`, `fechacreacion`, `telefono`, `personasid`, `total`, `comentario`, `statusid`, `usuarioid`, `clientefrecuenteid`, `horarioid`, `tipoid`, `comision`, `deposito`) VALUES
(101, 'Ana Prueba', '2025-03-15 16:00:00', '2025-03-15 21:00:00', '2025-01-10 12:30:00', '664 000 0001', 1, 15000.00, 'Liquidado', 5, 2, NULL, 2, 1, 0, 0.00),
(102, 'Beto Ejemplo', '2026-12-20 20:00:00', '2026-12-21 02:00:00', '2026-06-01 09:15:00', '+52 664 000 0002', 2, 8500.50, 'Pidió \"brindis\", y luz tenue\nSegunda línea', 3, 4, NULL, 7, 2, 0, 1000.00),
(103, 'Carla Sin Teléfono', '2026-02-14 10:00:00', NULL, '2025-11-30 18:00:00', '', NULL, 0.00, '', 2, 2, NULL, 0, 3, 0, 0.00),
(104, 'Ana Prueba', '2026-08-08 18:00:00', '2026-08-09 00:00:00', '2026-03-01 10:00:00', '6640000001', 3, 12000.00, 'Cancelado por la clienta', 9, 2, NULL, 5, 3, 0, 0.00),
(105, 'Evento Lejano', '2099-01-01 00:00:00', NULL, '2026-01-01 00:00:00', '664 000 0005', 1, 1000.00, '', 3, 2, NULL, 1, 1, 0, 0.00);

-- El extra 3 está inactivo (statusid 0); el 2 trae cantidad 1.5 (sale 2 × 750.00).
INSERT INTO `Extraseventos` (`id`, `eventoid`, `extraid`, `cantidad`, `total`, `statusid`) VALUES
(1, 101, 1, 1.00, 2500.00, 1),
(2, 101, 3, 1.50, 1500.00, 1),
(3, 102, 2, 1.00, 900.00, 0),
(4, 104, 2, 1.00, 800.00, 1);

-- 202 revisado (con comprobante, aceptado); 203 por revisar; 204 negado.
INSERT INTO `Abonos` (`id`, `eventoid`, `monto`, `fecha`, `referencia`, `statusid`, `usuarioid`, `recibeid`, `comprobanteUrl`) VALUES
(201, 101, 10000.00, '2025-01-10 13:00:00', '', 11, 2, 2, NULL),
(202, 101, 9000.00, '2025-03-01 11:20:00', 'TRF-0001', 11, 2, 2, 'comprobantes/prueba-202.jpg'),
(203, 102, 2000.00, '2026-06-02 17:45:00', 'TRF-0002', 1, 4, 0, 'comprobantes/prueba-203.jpg'),
(204, 102, 500.00, '2026-06-03 08:00:00', 'Depósito dudoso', 12, 4, 4, 'comprobantes/prueba-204.png'),
(205, 104, 1000.00, '2026-03-01 10:30:00', '', 11, 2, 2, '');

-- 302 sin evento; 303 con fecha 0000-00-00 (queda fuera); 304 anulado con proveedor sin mapear.
INSERT INTO `Gastos` (`id`, `proveedorid`, `monto`, `fecha`, `concepto`, `statusid`, `eventoid`, `abonoid`, `usuarioid`, `comprobanteUrl`, `reembolsado_caja`, `reembolsado_en`, `reembolsado_por_usuarioid`, `registradoPor`, `editadoPor`, `editadoUltimaFecha`, `mes_estadistica`) VALUES
(301, 1, 3200.00, '2025-03-16 19:00:00', 'Meseros del evento', 1, 101, NULL, 2, '', 0, NULL, NULL, 2, NULL, NULL, NULL),
(302, 2, 1850.75, '2025-04-05 00:00:00', 'Recibo de luz, abril', 1, 0, NULL, 2, '', 0, NULL, NULL, 2, NULL, NULL, '2025-04-01'),
(303, 3, 600.00, '0000-00-00 00:00:00', 'Flores sin fecha', 1, 0, NULL, 2, '', 0, NULL, NULL, 2, NULL, NULL, NULL),
(304, 3, 450.00, '2025-05-10 12:00:00', 'Arreglo de mesa', 9, 0, NULL, 2, '', 0, NULL, NULL, 2, NULL, NULL, NULL),
(305, 4, 1200.00, '2026-01-20 15:30:00', 'Sonido', 1, 103, NULL, 4, '', 0, NULL, NULL, 4, NULL, NULL, NULL);
