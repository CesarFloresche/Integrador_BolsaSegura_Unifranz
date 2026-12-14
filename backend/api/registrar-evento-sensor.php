<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../auth.php';
configureApiCors();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$token = getenv('BIOSCAN_SENSOR_TOKEN');
$provided = $_SERVER['HTTP_X_BIOSCAN_TOKEN'] ?? '';
if ($token === false || strlen($token) < 32) {
    jsonResponse(['error' => 'Configura un token del sensor de al menos 32 caracteres.'], 503);
}
if (!hash_equals($token, $provided)) {
    jsonResponse(['error' => 'Token del sensor no autorizado.'], 401);
}

$data = requestBody();
$tipo = $data['tipo'] ?? null;
$database = null;
try {
    $database = DetectorModel::database();
    if ($tipo === 'heartbeat') {
        $database->exec(
            'INSERT INTO estado_sensor (id, ultimo_contacto) VALUES (1, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE ultimo_contacto = CURRENT_TIMESTAMP'
        );
        jsonResponse(['status' => 'success']);
    }

    $senal = $data['senal'] ?? null;
    if (!in_array($senal, ['buzzer', 'vibracion'], true)) {
        jsonResponse(['error' => 'La señal debe ser buzzer o vibracion.'], 400);
    }

    $statement = $database->prepare(
        'INSERT INTO eventos_sensor (senal) VALUES (:senal)'
    );
    $statement->execute([':senal' => $senal]);
    jsonResponse([
        'status' => 'success',
        'evento_id' => (int) $database->lastInsertId(),
    ], 201);
} catch (Throwable $error) {
    handleApiError($error);
}
