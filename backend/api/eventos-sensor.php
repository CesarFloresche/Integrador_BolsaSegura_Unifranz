<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../auth.php';
requireBioScanUser();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$afterId = filter_var($_GET['after_id'] ?? 0, FILTER_VALIDATE_INT);
if ($afterId === false || $afterId < 0) {
    jsonResponse(['error' => 'El cursor de eventos no es válido.'], 400);
}

$database = DetectorModel::database();
$statement = $database->prepare(
    'SELECT e.id, e.senal, e.recibido_en, e.inspeccion_id
     FROM eventos_sensor e
     WHERE e.id > :after_id
     ORDER BY e.id ASC
     LIMIT 25'
);
$statement->execute([':after_id' => $afterId]);
$events = array_map(
    static fn (array $row): array => [
        'id' => (int) $row['id'],
        'senal' => $row['senal'],
        'recibido_en' => $row['recibido_en'],
        'inspeccion_id' => $row['inspeccion_id'] === null ? null : (int) $row['inspeccion_id'],
    ],
    $statement->fetchAll()
);
$sensorStatus = $database->query(
    'SELECT ultimo_contacto >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 30 SECOND) AS conectado
     FROM estado_sensor WHERE id = 1'
)->fetch();

jsonResponse([
    'events' => $events,
    'sensor_online' => $sensorStatus !== false && (bool) $sensorStatus['conectado'],
    'next_after_id' => $events ? $events[array_key_last($events)]['id'] : $afterId,
    'has_more' => count($events) === 25,
]);
