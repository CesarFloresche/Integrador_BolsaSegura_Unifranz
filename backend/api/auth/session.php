<?php
declare(strict_types=1);

require_once __DIR__ . '/../common.php';
require_once __DIR__ . '/../../auth.php';
configureApiCors();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$administradores = (int) DetectorModel::database()->query(
    "SELECT COUNT(*) FROM usuarios WHERE rol = 'administrador' AND activo = 1"
)->fetchColumn();

jsonResponse([
    'user' => currentBioScanUser(),
    'setup_required' => $administradores === 0,
]);
