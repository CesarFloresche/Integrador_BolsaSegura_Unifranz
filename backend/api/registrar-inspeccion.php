<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../auth.php';
$usuario = requireBioScanUser();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$data = requestBody();
$detecciones = $data['detecciones'] ?? null;
$eventosSensor = $data['eventos_sensor'] ?? [];
if (!is_array($detecciones) || count($detecciones) > 50 ||
    !is_array($eventosSensor) || count($eventosSensor) > 25) {
    jsonResponse(['error' => 'La lista de detecciones no es válida.'], 400);
}
$eventosSensor = array_values(array_unique(array_filter(
    array_map(static fn ($id) => filter_var($id, FILTER_VALIDATE_INT), $eventosSensor),
    static fn ($id): bool => $id !== false && $id > 0
)));
if (count($eventosSensor) !== count($data['eventos_sensor'] ?? [])) {
    jsonResponse(['error' => 'La lista de eventos del sensor no es válida.'], 400);
}

$validaciones = [];
$confianzaMaxima = 0.0;
foreach ($detecciones as $deteccion) {
    if (!is_array($deteccion) || !isset($deteccion['categoria'], $deteccion['certeza'], $deteccion['caja'])) {
        jsonResponse(['error' => 'Una detección no tiene los datos requeridos.'], 400);
    }

    $categoria = trim((string) $deteccion['categoria']);
    $certeza = filter_var($deteccion['certeza'], FILTER_VALIDATE_FLOAT);
    $caja = $deteccion['caja'];
    $coincide = $deteccion['coincide'] ?? null;
    $objetoReal = isset($deteccion['objeto_real']) ? trim((string) $deteccion['objeto_real']) : null;
    if ($categoria === '' || strlen($categoria) > 80 || $certeza === false || $certeza < 0 || $certeza > 100 ||
        !is_array($caja) || count($caja) !== 4 || !in_array($coincide, [true, false], true)) {
        jsonResponse(['error' => 'Una detección contiene valores inválidos o no fue confirmada.'], 400);
    }
    if ($coincide === false && ($objetoReal === null || $objetoReal === '' || strlen($objetoReal) > 80)) {
        jsonResponse(['error' => 'Indica cuál era el objeto cuando la predicción fue incorrecta.'], 400);
    }

    $coordenadas = array_map('filter_var', $caja, array_fill(0, 4, FILTER_VALIDATE_FLOAT));
    if (in_array(false, $coordenadas, true)) {
        jsonResponse(['error' => 'Las coordenadas de una detección no son válidas.'], 400);
    }
    $validaciones[] = [
        'categoria' => $categoria,
        'certeza' => $certeza,
        'coordenadas' => $coordenadas,
        'coincide' => $coincide,
        'objeto_real' => $objetoReal,
    ];
    $confianzaMaxima = max($confianzaMaxima, $certeza);
}

$database = null;
try {
    $database = DetectorModel::database();
    $database->beginTransaction();
    $estado = ($detecciones || $eventosSensor) ? 'riesgo' : 'segura';
    $inspeccion = $database->prepare(
        'INSERT INTO inspecciones (usuario_id, estado, confianza_maxima, cantidad_detecciones)
         VALUES (:usuario_id, :estado, :confianza, :cantidad)'
    );
    $inspeccion->execute([
        ':usuario_id' => $usuario['id'],
        ':estado' => $estado,
        ':confianza' => $confianzaMaxima,
        ':cantidad' => count($detecciones),
    ]);
    $inspeccionId = (int) $database->lastInsertId();

    $insertarDeteccion = $database->prepare(
        'INSERT INTO detecciones (inspeccion_id, categoria, confianza, x1, y1, x2, y2)
         VALUES (:inspeccion_id, :categoria, :confianza, :x1, :y1, :x2, :y2)'
    );
    $insertarConfirmacion = $database->prepare(
        'INSERT INTO confirmaciones_deteccion (deteccion_id, coincide, objeto_real)
         VALUES (:deteccion_id, :coincide, :objeto_real)'
    );

    foreach ($validaciones as $validacion) {
        $insertarDeteccion->execute([
            ':inspeccion_id' => $inspeccionId,
            ':categoria' => $validacion['categoria'],
            ':confianza' => $validacion['certeza'],
            ':x1' => $validacion['coordenadas'][0],
            ':y1' => $validacion['coordenadas'][1],
            ':x2' => $validacion['coordenadas'][2],
            ':y2' => $validacion['coordenadas'][3],
        ]);
        $insertarConfirmacion->execute([
            ':deteccion_id' => $database->lastInsertId(),
            ':coincide' => $validacion['coincide'] ? 1 : 0,
            ':objeto_real' => $validacion['coincide'] ? null : $validacion['objeto_real'],
        ]);
    }

    if ($eventosSensor) {
        $placeholders = implode(',', array_fill(0, count($eventosSensor), '?'));
        $adjuntarEventos = $database->prepare(
            "UPDATE eventos_sensor SET inspeccion_id = ?
             WHERE inspeccion_id IS NULL AND id IN ({$placeholders})"
        );
        $adjuntarEventos->execute([$inspeccionId, ...$eventosSensor]);
        if ($adjuntarEventos->rowCount() !== count($eventosSensor)) {
            throw new RuntimeException('Uno o más eventos del sensor ya fueron asociados a otra inspección.');
        }
    }

    $database->commit();
    jsonResponse([
        'status' => 'success',
        'inspeccion_id' => $inspeccionId,
        'eventos_sensor' => $eventosSensor,
    ]);
} catch (Throwable $error) {
    if ($database !== null && $database->inTransaction()) {
        $database->rollBack();
    }
    handleApiError($error);
}
