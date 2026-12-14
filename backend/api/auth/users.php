<?php
declare(strict_types=1);

require_once __DIR__ . '/../common.php';
require_once __DIR__ . '/../../auth.php';
configureApiCors();
requireBioScanAdmin();
$database = DetectorModel::database();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $users = $database->query(
        'SELECT id, nombre, correo, rol, activo, creado_en
         FROM usuarios ORDER BY activo DESC, nombre ASC'
    )->fetchAll();
    jsonResponse(['users' => $users]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido.'], 405);
}

$data = requestBody();
$nombre = trim((string) ($data['nombre'] ?? ''));
$correo = strtolower(trim((string) ($data['correo'] ?? '')));
$contrasena = $data['contrasena'] ?? null;
$rol = $data['rol'] ?? null;
if ($nombre === '' || strlen($nombre) > 120 || !filter_var($correo, FILTER_VALIDATE_EMAIL) ||
    !is_string($contrasena) || strlen($contrasena) < 12 || strlen($contrasena) > 200 ||
    !in_array($rol, ['administrador', 'supervisor', 'operador'], true)) {
    jsonResponse(['error' => 'Completa los datos; la contraseña debe tener al menos 12 caracteres.'], 400);
}

try {
    $statement = $database->prepare(
        'INSERT INTO usuarios (nombre, correo, rol, contrasena_hash, activo)
         VALUES (:nombre, :correo, :rol, :hash, 1)'
    );
    $statement->execute([
        ':nombre' => $nombre,
        ':correo' => $correo,
        ':rol' => $rol,
        ':hash' => password_hash($contrasena, PASSWORD_DEFAULT),
    ]);
    jsonResponse([
        'status' => 'success',
        'user' => [
            'id' => (int) $database->lastInsertId(),
            'nombre' => $nombre,
            'correo' => $correo,
            'rol' => $rol,
            'activo' => 1,
        ],
    ], 201);
} catch (PDOException $error) {
    if ($error->getCode() === '23000') {
        jsonResponse(['error' => 'Ya existe una cuenta con ese correo.'], 409);
    }
    throw $error;
}
