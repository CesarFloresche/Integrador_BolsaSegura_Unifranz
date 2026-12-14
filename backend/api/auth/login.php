<?php
declare(strict_types=1);

require_once __DIR__ . '/../common.php';
require_once __DIR__ . '/../../auth.php';
configureApiCors();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$data = requestBody();
$correo = strtolower(trim((string) ($data['correo'] ?? '')));
$contrasena = $data['contrasena'] ?? null;
if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || !is_string($contrasena) ||
    $contrasena === '' || strlen($contrasena) > 200) {
    jsonResponse(['error' => 'Correo o contraseña incorrectos.'], 401);
}

$statement = DetectorModel::database()->prepare(
    'SELECT id, nombre, correo, rol, contrasena_hash
     FROM usuarios WHERE correo = :correo AND activo = 1 LIMIT 1'
);
$statement->execute([':correo' => $correo]);
$user = $statement->fetch();
if (!$user || !$user['contrasena_hash'] || !password_verify($contrasena, $user['contrasena_hash'])) {
    jsonResponse(['error' => 'Correo o contraseña incorrectos.'], 401);
}

startBioScanSession();
session_regenerate_id(true);
$_SESSION['bioscan_user_id'] = (int) $user['id'];

jsonResponse([
    'user' => [
        'id' => (int) $user['id'],
        'nombre' => $user['nombre'],
        'correo' => $user['correo'],
        'rol' => $user['rol'],
    ],
]);
