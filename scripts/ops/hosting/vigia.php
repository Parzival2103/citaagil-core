<?php
// Vigilante externo de Cita Ágil (diseño V9 §3). Vive en el hosting del operador, no en el VPS.
// Cron cada 5 min: php vigia.php
// Latido del VPS: GET vigia.php?latido=<token>&fallas=<k1,k2>&recuperadas=<k:desde:hasta,…>
// Prueba sin enviar: php vigia.php --prueba  (escribe las alertas en la salida)
// Avisos sin ruido (parche 2026-11-08): solo fallas, con la instalación en la cabecera; las
// recuperaciones y las fallas del VPS van al resumen diario, que es el único aviso de que todo está bien.
declare(strict_types=1);

// Claves que manda el VPS en el latido: `<instalación>.<verificación>`. Solo claves y horas, sin datos.
const CLAVE_VPS = '[a-z0-9-]+\.(?:app|mant|worker|disco|check|resp|subida)';
const TOPE = 200;
// Texto de cada verificación en el resumen. En el VPS la verificación va después del punto
// (`prueba.subida`); en el vigía, antes (`resp.prueba`), o es la clave entera (`vps`, `latido`).
const ETIQUETAS = [
    'vps' => [
        'app' => 'la app no responde',
        'mant' => 'más de 30 min en mantenimiento',
        'worker' => 'el worker no late',
        'disco' => 'poco disco libre',
        'check' => 'pendientes de avisos o documentos',
        'resp' => 'respaldo local atrasado',
        'subida' => 'subida al hosting atrasada',
    ],
    'vigia' => [
        'app' => 'no responde desde fuera',
        'tls' => 'certificado por vencer',
        'resp' => 'sin respaldo reciente en el hosting',
        'vps' => 'el VPS no responde',
        'latido' => 'el vigilante del VPS no late',
    ],
];

$dir = __DIR__;
$cfg = parse_ini_file($dir . '/vigia.ini', true, INI_SCANNER_RAW);
if ($cfg === false) { fwrite(STDERR, "falta vigia.ini\n"); exit(1); }
// Zona del operador para el resumen diario; si no se indica, la del hosting.
if (isset($cfg['vigia']['zona']) && $cfg['vigia']['zona'] !== '') @date_default_timezone_set((string) $cfg['vigia']['zona']);
$latidoPath = $dir . '/vigia-latido.txt';
$vpsPath = $dir . '/vigia-vps.json';
$ahora = time();

function leerJson(string $path): array {
    if (!is_file($path)) return [];
    $d = json_decode((string) @file_get_contents($path), true);
    return is_array($d) ? $d : [];
}

/** Lista separada por comas de un parámetro GET, con tope. Un parámetro ausente o no textual es lista vacía. */
function lista($valor): array {
    if (!is_string($valor) || $valor === '') return [];
    return array_slice(explode(',', $valor, TOPE + 1), 0, TOPE);
}

/** Guarda lo que trae el latido: fallas abiertas del VPS (con la primera hora en que llegaron) y sus recuperaciones. */
function guardarVps(string $path, array $q, int $ahora): bool {
    $prev = leerJson($path);
    $desdePrev = is_array($prev['desde'] ?? null) ? $prev['desde'] : [];
    $fallas = []; $desde = [];
    foreach (lista($q['fallas'] ?? null) as $k) {
        if (!preg_match('/^' . CLAVE_VPS . '$/', $k) || in_array($k, $fallas, true)) continue;
        $fallas[] = $k;
        $desde[$k] = is_int($desdePrev[$k] ?? null) ? $desdePrev[$k] : $ahora;
    }
    $recuperadas = [];
    foreach (lista($q['recuperadas'] ?? null) as $r) {
        if (!preg_match('/^(' . CLAVE_VPS . '):(\d{1,12}):(\d{1,12})$/', $r, $m)) continue;
        $recuperadas[] = ['clave' => $m[1], 'desde' => (int) $m[2], 'hasta' => (int) $m[3]];
    }
    $datos = ['hora' => $ahora, 'fallas' => $fallas, 'desde' => (object) $desde, 'recuperadas' => $recuperadas];
    return @file_put_contents($path, json_encode($datos), LOCK_EX) !== false;
}

if (PHP_SAPI !== 'cli') {
    $token = (string) ($cfg['vigia']['token_latido'] ?? '');
    if ($token !== '' && hash_equals($token, (string) ($_GET['latido'] ?? ''))) {
        // Si no se puede guardar el latido, no se responde 204: el VPS debe poder notar el fallo.
        $ok = @file_put_contents($latidoPath, (string) $ahora, LOCK_EX) !== false;
        $ok = guardarVps($vpsPath, $_GET, $ahora) && $ok;
        http_response_code($ok ? 204 : 500);
    } else {
        http_response_code(404);
    }
    exit;
}

$prueba = in_array('--prueba', $argv, true);
$estadoPath = $dir . '/vigia-estado.json';
$estado = leerJson($estadoPath);

/** Envía por Green API. Con $quien, la cabecera nombra la instalación y su dominio. */
function alertar(string $texto, string $quien = ''): void {
    global $cfg, $prueba;
    $texto = '[Cita Ágil' . ($quien !== '' ? " · $quien" : '') . '] ' . $texto;
    if ($prueba) { echo $texto, "\n"; return; }
    $g = $cfg['green_api'];
    $url = rtrim($g['url'], '/') . '/waInstance' . $g['instancia'] . '/sendMessage/' . $g['token'];
    $ctx = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => 20,
        'header' => "Content-Type: application/json\r\n",
        'content' => json_encode(['chatId' => $g['chat_id'], 'message' => $texto]),
    ]]);
    // Sin ignore_errors: un 4xx/5xx de Green API cuenta como no enviado y se reintenta.
    for ($i = 0; $i < 3; $i++) {
        if (@file_get_contents($url, false, $ctx) !== false) return;
        sleep(5);
    }
    fwrite(STDERR, "no se pudo enviar: $texto\n");
}

/** «<nombre> · <host>» para la cabecera; sin host, solo el nombre. */
function quienDe(string $nombre, string $url): string {
    $host = parse_url($url, PHP_URL_HOST);
    return is_string($host) && $host !== '' ? "$nombre · $host" : $nombre;
}

/** Avisa al pasar a falla y recuerda cada 2 h. Al recuperarse no avisa: anota la recuperación para el resumen. */
function marcar(string $clave, bool $ok, string $falla, string $quien = ''): void {
    global $estado, $ahora;
    $prev = $estado['marcas'][$clave] ?? ['falla' => false, 'ultimo' => 0];
    if (!$ok) {
        if (empty($prev['falla'])) $prev['desde'] = $ahora;
        if (empty($prev['falla']) || $ahora - (int) $prev['ultimo'] >= 7200) { alertar($falla, $quien); $prev['ultimo'] = $ahora; }
        $prev['falla'] = true;
    } else {
        if (!empty($prev['falla'])) {
            // Marcas de antes del parche no tienen `desde`: se toma el último aviso.
            $estado['recuperadas'][] = ['clave' => $clave, 'desde' => (int) ($prev['desde'] ?? $prev['ultimo']), 'hasta' => $ahora];
        }
        $prev = ['falla' => false, 'ultimo' => 0];
    }
    $estado['marcas'][$clave] = $prev;
}

function salud(string $base): bool {
    $ctx = stream_context_create(['http' => ['timeout' => 15, 'ignore_errors' => true]]);
    $s = @fopen(rtrim($base, '/') . '/api/health', 'r', false, $ctx);
    if ($s === false) return false;
    $meta = stream_get_meta_data($s);
    $body = stream_get_contents($s);
    fclose($s);
    $code = 0;
    foreach (($meta['wrapper_data'] ?? []) as $line) {
        if (is_string($line) && preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) $code = (int) $m[1];
    }
    return $body !== false && $code === 200 && (json_decode($body, true)['status'] ?? '') === 'ok';
}

function diasCertificado(string $base): ?int {
    $host = parse_url($base, PHP_URL_HOST);
    if (parse_url($base, PHP_URL_SCHEME) !== 'https' || !$host || !function_exists('openssl_x509_parse')) return null;
    $ctx = stream_context_create(['ssl' => ['capture_peer_cert' => true, 'SNI_enabled' => true]]);
    $s = @stream_socket_client("ssl://$host:443", $e, $m, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$s) return null;
    $peer = stream_context_get_params($s)['options']['ssl']['peer_certificate'] ?? null;
    fclose($s);
    if (!$peer) return null;
    $cert = @openssl_x509_parse($peer);
    if (!isset($cert['validTo_time_t'])) return null; // Un certificado ilegible no debe tumbar las demás revisiones.
    return (int) floor(($cert['validTo_time_t'] - time()) / 86400);
}

/** Instalación de una entrada del estado; null si no es de una instalación (`vps`, `latido`). */
function instDe(string $grupo, string $k): ?string {
    if (preg_match('/^(?:app|tls|resp)\.(.+)$/', $k, $m)) return $m[1];
    return $grupo === 'marcas' ? null : $k; // en `vista` y `seguidas`, el nombre a secas
}

/** «<inst>: <texto>» de una clave del vigía (`resp.prueba`) o del VPS (`prueba.subida`). */
function describir(string $clave, string $origen): string {
    if ($origen === 'vps') {
        $p = (int) strrpos($clave, '.');
        $inst = substr($clave, 0, $p); $v = substr($clave, $p + 1);
    } else {
        [$v, $inst] = array_pad(explode('.', $clave, 2), 2, '');
    }
    $texto = ETIQUETAS[$origen][$v] ?? $v;
    return $inst === '' ? $texto : "$inst: $texto";
}

/** El único aviso de OK del día: fallas abiertas del vigía y del VPS, y recuperaciones de 24 h de los dos. */
function resumen(int $instalaciones, array $estado, array $vps, int $ahora): string {
    $fallas = [];
    foreach ($estado['marcas'] ?? [] as $k => $m) {
        if (!empty($m['falla'])) $fallas[] = describir((string) $k, 'vigia') . ' (desde ' . date('H:i', (int) ($m['desde'] ?? $m['ultimo'] ?? $ahora)) . ')';
    }
    $hora = (int) ($vps['hora'] ?? 0);
    if ($ahora - $hora < 900) {
        foreach ($vps['fallas'] ?? [] as $k) {
            $d = $vps['desde'][$k] ?? null;
            $fallas[] = describir((string) $k, 'vps') . (is_int($d) ? ' (desde ' . date('H:i', $d) . ')' : '');
        }
    } else {
        $fallas[] = $hora > 0 ? 'sin datos del VPS desde ' . date('H:i', $hora) : 'sin datos del VPS';
    }
    $todas = array_merge(
        array_map(fn ($r) => $r + ['origen' => 'vigia'], $estado['recuperadas'] ?? []),
        array_map(fn ($r) => $r + ['origen' => 'vps'], $vps['recuperadas'] ?? [])
    );
    usort($todas, fn ($a, $b) => (int) $a['hasta'] <=> (int) $b['hasta']);
    $recuperadas = [];
    foreach ($todas as $r) {
        if ((int) $r['hasta'] < $ahora - 86400) continue;
        $recuperadas[] = describir((string) $r['clave'], $r['origen'])
            . ' (de ' . date('H:i', (int) $r['desde']) . ' a ' . date('H:i', (int) $r['hasta']) . ')';
    }
    $texto = 'Resumen: ' . ($fallas
        ? 'fallas abiertas — ' . implode('; ', $fallas) . '.'
        : $instalaciones . ($instalaciones === 1 ? ' instalación bien' : ' instalaciones bien') . ' y respaldos al día.');
    if ($recuperadas) $texto .= ' Se recuperó en 24 h — ' . implode('; ', $recuperadas) . '.';
    return $texto;
}

$inst = $cfg['instalaciones'] ?? [];
// Una instalación que sale de vigia.ini pierde su `vista`, sus cuentas y sus marcas (no es una recuperación).
foreach (['vista', 'seguidas', 'marcas'] as $grupo) {
    foreach (array_keys($estado[$grupo] ?? []) as $k) {
        $n = instDe($grupo, (string) $k);
        if ($n !== null && !array_key_exists($n, $inst)) unset($estado[$grupo][$k]);
    }
}
$caidas = [];
foreach ($inst as $nombre => $url) {
    $nombre = (string) $nombre;
    $n = ($estado['seguidas'][$nombre] ?? 0);
    $n = salud((string) $url) ? 0 : $n + 1;
    $estado['seguidas'][$nombre] = $n;
    if ($n >= 2) $caidas[] = $nombre;
}
$todas = count($inst) > 1 && count($caidas) === count($inst);
marcar('vps', !$todas, 'FALLA: el VPS no responde: ninguna instalación contesta');
foreach ($inst as $nombre => $url) {
    $nombre = (string) $nombre; $url = (string) $url; $q = quienDe($nombre, $url);
    // Primera vez que el vigía ve la instalación. Si ya tenía marcas (estado de antes del parche), no es nueva.
    if (!isset($estado['vista'][$nombre])) $estado['vista'][$nombre] = isset($estado['marcas']["resp.$nombre"]) ? 0 : $ahora;
    if (!$todas) marcar("app.$nombre", !in_array($nombre, $caidas, true), 'FALLA: no responde desde fuera', $q);
    $dias = diasCertificado($url);
    if ($dias !== null) marcar("tls.$nombre", $dias >= 14, "FALLA: el certificado vence en $dias días", $q);
    $diarios = glob(rtrim($cfg['respaldos']['ruta'], '/') . "/$nombre/diarios/db-*") ?: [];
    $reciente = $diarios ? max(array_map('filemtime', $diarios)) : 0;
    if (!$diarios && $ahora - (int) $estado['vista'][$nombre] < 93600) {
        $seg = 0; // Alta nueva sin ningún dump todavía: 26 h de gracia (parche 2026-11-08).
    } else {
        // Dos corridas seguidas sin respaldo: un dump en curso o una carpeta recién montada no deben alertar.
        $seg = ($ahora - $reciente < 93600) ? 0 : (($estado['seguidas']["resp.$nombre"] ?? 0) + 1);
    }
    $estado['seguidas']["resp.$nombre"] = $seg;
    marcar("resp.$nombre", $seg < 2, 'FALLA: sin respaldo de menos de 26 h en el hosting', $q);
}
$latido = is_file($latidoPath) ? (int) filemtime($latidoPath) : 0;
marcar('latido', $ahora - $latido < 900, 'FALLA: el vigilante del VPS dejó de correr (sin latido en 15 min)');

// Recuperaciones del vigía: 48 h bastan para el resumen de 24 h.
$estado['recuperadas'] = array_values(array_filter(
    $estado['recuperadas'] ?? [],
    fn ($r) => is_array($r) && (int) ($r['hasta'] ?? 0) >= $ahora - 172800
));
$hoy = date('Y-m-d');
if ((int) date('G') === (int) $cfg['vigia']['resumen_hora'] && ($estado['resumen'] ?? '') !== $hoy) {
    alertar(resumen(count($inst), $estado, leerJson($vpsPath), $ahora));
    $estado['resumen'] = $hoy;
}
file_put_contents($estadoPath, json_encode($estado), LOCK_EX);
