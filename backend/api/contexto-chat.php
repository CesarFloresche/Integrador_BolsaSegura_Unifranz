<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../auth.php';
requireBioScanInternalRequest();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

try {
    $database = DetectorModel::database();
    $resumen = $database->query(
        "SELECT COUNT(*) AS inspecciones,
                COALESCE(SUM(estado = 'riesgo'), 0) AS con_detecciones,
                COALESCE(SUM(estado = 'segura'), 0) AS sin_detecciones
         FROM inspecciones"
    )->fetch();

    $objetos = $database->query(
        "SELECT COALESCE(NULLIF(c.objeto_real, ''), d.categoria) AS objeto,
                COUNT(*) AS detecciones,
                COALESCE(SUM(c.coincide = 1), 0) AS confirmadas,
                COALESCE(SUM(c.coincide = 0), 0) AS corregidas
         FROM detecciones d
         LEFT JOIN confirmaciones_deteccion c ON c.deteccion_id = d.id
         GROUP BY COALESCE(NULLIF(c.objeto_real, ''), d.categoria)
         ORDER BY detecciones DESC, objeto ASC
         LIMIT 20"
    )->fetchAll();

    $catalogo = $database->query(
        'SELECT nombre FROM objetos_detectables WHERE activo = 1 ORDER BY nombre'
    )->fetchAll(PDO::FETCH_COLUMN);

    $registros = $database->query(
        'SELECT i.id, i.estado, i.creado_en, d.categoria, d.confianza,
                c.coincide, c.objeto_real
         FROM (
             SELECT id, estado, creado_en
             FROM inspecciones ORDER BY creado_en DESC, id DESC LIMIT 12
         ) i
         LEFT JOIN detecciones d ON d.inspeccion_id = i.id
         LEFT JOIN confirmaciones_deteccion c ON c.deteccion_id = d.id
         ORDER BY i.creado_en DESC, i.id DESC, d.id ASC'
    )->fetchAll();

    $recientes = [];
    foreach ($registros as $fila) {
        $id = (int) $fila['id'];
        if (!isset($recientes[$id])) {
            $recientes[$id] = [
                'id' => $id,
                'fecha' => $fila['creado_en'],
                'estado' => $fila['estado'],
                'detecciones' => [],
            ];
        }
        if ($fila['categoria'] !== null) {
            $recientes[$id]['detecciones'][] = [
                'prediccion' => $fila['categoria'],
                'confianza' => (float) $fila['confianza'],
                'coincide' => $fila['coincide'] === null ? null : (bool) $fila['coincide'],
                'objeto_confirmado' => $fila['objeto_real'],
            ];
        }
    }

    jsonResponse([
        'base_de_datos' => 'bioscan_hospitalario',
        'resumen' => [
            'inspecciones' => (int) $resumen['inspecciones'],
            'con_detecciones' => (int) $resumen['con_detecciones'],
            'sin_detecciones' => (int) $resumen['sin_detecciones'],
        ],
        'objetos_configurados' => $catalogo,
        'objetos_detectados' => $objetos,
        'inspecciones_recientes' => array_values($recientes),
    ]);
} catch (Throwable $error) {
    handleApiError($error);
}
