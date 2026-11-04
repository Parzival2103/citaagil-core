<?php
// Vigilante externo de Cita Ágil (diseño V9 §3). Vive en el hosting del operador, no en el VPS.
// Cron cada 5 min: php vigia.php        Latido del VPS: GET vigia.php?latido=<token>
// Prueba sin enviar: php vigia.php --prueba  (escribe las alertas en la salida)
declare(strict_types=1);
$dir = __DIR__;
$cfg = parse_ini_file($dir . '/vigia.ini', true, INI_SCANNER_RAW);
if ($cfg === false) { fwrite(STDERR, "falta vigia.ini\n"); exit(1); }
// Zona del operador para el resumen diario; si no se indica, la del hosting.
if (isset($cfg['vigia']['zona']) && $cfg['vigia']['zona'] !== '') @date_default_timezone_set((string) $cfg['vigia']['zona']);
$latidoPath = $dir . '/vigia-latido.txt';

if (PHP_SAPI !== 'cli') {
    $token = (string) ($cfg['vigia']['token_latido'] ?? '');
    if ($token !== '' && hash_equals($token, (string) ($_GET['latido'] ?? ''))) {
        // Si no se puede guardar el latido, no se responde 204: el VPS debe poder notar el fallo.
        http_response_code(@file_put_contents($latidoPath, (string) time(), LOCK_EX) === false ? 500 : 204);
    } else {
        http_response_code(404);
    }
    exit;
}

$prueba = in_array('--prueba', $argv, true);
$estadoPath = $dir . '/vigia-estado.json';
$estado = is_file($estadoPath) ? (json_decode((string) file_get_contents($estadoPath), true) ?: []) : [];
$ahora = time();

function alertar(string $texto): void {
    global $cfg, $prueba;
    $texto = '[Cita Ágil] ' . $texto;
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

/** Avisa al pasar a falla, recuerda cada 2 h y avisa al recuperarse. */
function marcar(string $clave, bool $ok, string $falla, string $recupera): void {
    global $estado, $ahora;
    $prev = $estado['marcas'][$clave] ?? ['falla' => false, 'ultimo' => 0];
    if (!$ok) {
        if (!$prev['falla'] || $ahora - $prev['ultimo'] >= 7200) { alertar($falla); $prev['ultimo'] = $ahora; }
        $prev['falla'] = true;
    } else {
        if ($prev['falla']) alertar($recupera);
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

$inst = $cfg['instalaciones'] ?? [];
$caidas = [];
foreach ($inst as $nombre => $url) {
    $n = ($estado['seguidas'][$nombre] ?? 0);
    $n = salud($url) ? 0 : $n + 1;
    $estado['seguidas'][$nombre] = $n;
    if ($n >= 2) $caidas[] = $nombre;
}
$todas = count($inst) > 1 && count($caidas) === count($inst);
marcar('vps', !$todas, 'FALLA el VPS no responde: ninguna instalación contesta', 'OK el VPS responde otra vez');
foreach ($inst as $nombre => $url) {
    if (!$todas) marcar("app.$nombre", !in_array($nombre, $caidas, true), "FALLA $nombre no responde desde fuera", "OK $nombre responde desde fuera");
    $dias = diasCertificado($url);
    if ($dias !== null) marcar("tls.$nombre", $dias >= 14, "FALLA el certificado de $nombre vence en $dias días", "OK certificado de $nombre renovado");
    $diarios = glob(rtrim($cfg['respaldos']['ruta'], '/') . "/$nombre/diarios/db-*") ?: [];
    $reciente = $diarios ? max(array_map('filemtime', $diarios)) : 0;
    // Dos corridas seguidas sin respaldo: un dump en curso o una carpeta recién montada no deben alertar.
    $seg = ($ahora - $reciente < 93600) ? 0 : (($estado['seguidas']["resp.$nombre"] ?? 0) + 1);
    $estado['seguidas']["resp.$nombre"] = $seg;
    marcar("resp.$nombre", $seg < 2, "FALLA $nombre sin respaldo de menos de 26 h en el hosting", "OK $nombre con respaldo al día en el hosting");
}
$latido = is_file($latidoPath) ? (int) filemtime($latidoPath) : 0;
marcar('latido', $ahora - $latido < 900, 'FALLA el vigilante del VPS dejó de correr (sin latido en 15 min)', 'OK el vigilante del VPS volvió a latir');

$hoy = date('Y-m-d');
if ((int) date('G') === (int) $cfg['vigia']['resumen_hora'] && ($estado['resumen'] ?? '') !== $hoy) {
    $malas = array_keys(array_filter($estado['marcas'] ?? [], fn ($m) => $m['falla']));
    alertar($malas ? 'Resumen: con fallas abiertas: ' . implode(', ', $malas)
                   : 'Resumen: ' . count($inst) . ' instalaciones bien y respaldos al día');
    $estado['resumen'] = $hoy;
}
file_put_contents($estadoPath, json_encode($estado), LOCK_EX);
