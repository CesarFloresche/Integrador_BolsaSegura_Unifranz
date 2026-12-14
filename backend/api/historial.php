<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../auth.php';
requireBioScanUser();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

try {
    $database = DetectorModel::database();
    $query = $database->query(
        'SELECT i.id, i.estado, i.confianza_maxima, i.cantidad_detecciones, i.creado_en,
                d.id AS deteccion_id, d.categoria, d.confianza, c.coincide, c.objeto_real
         FROM (
             SELECT id, estado, confianza_maxima, cantidad_detecciones, creado_en
             FROM inspecciones ORDER BY creado_en DESC, id DESC LIMIT 25
         ) i
         LEFT JOIN detecciones d ON d.inspeccion_id = i.id
         LEFT JOIN confirmaciones_deteccion c ON c.deteccion_id = d.id
         ORDER BY i.creado_en DESC, i.id DESC, d.id ASC'
    );

    $inspecciones = [];
    foreach ($query->fetchAll() as $row) {
        $id = (int) $row['id'];
        if (!isset($inspecciones[$id])) {
            $inspecciones[$id] = [
                'id' => $id,
                'estado' => $row['estado'],
                'confianza' => (float) $row['confianza_maxima'],
                'creado_en' => $row['creado_en'],
                'detecciones' => [],
            ];
        }
        if ($row['deteccion_id'] !== null) {
            $inspecciones[$id]['detecciones'][] = [
                'categoria' => $row['categoria'],
                'certeza' => (float) $row['confianza'],
                'coincide' => $row['coincide'] === null ? null : (bool) $row['coincide'],
                'objeto_real' => $row['objeto_real'],
            ];
        }
    }

    jsonResponse(['inspecciones' => array_values($inspecciones)]);
} catch (Throwable $error) {
    handleApiError($error);
}
