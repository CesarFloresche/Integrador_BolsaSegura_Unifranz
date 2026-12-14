<?php
declare(strict_types=1);

require_once __DIR__ . '/../model/model.php';

$nombre = trim(getenv('BIOSCAN_ADMIN_NAME') ?: '');
$correo = strtolower(trim(getenv('BIOSCAN_ADMIN_EMAIL') ?: ''));
$contrasena = getenv('BIOSCAN_ADMIN_PASSWORD');

if ($nombre === '' || strlen($nombre) > 120 || !filter_var($correo, FILTER_VALIDATE_EMAIL) ||
    $contrasena === false || strlen($contrasena) < 12 || strlen($contrasena) > 200) {
    fwrite(STDERR, "Se requieren nombre, correo y una contraseña de 12 a 200 caracteres.\n");
    exit(2);
}

$database = DetectorModel::database();
$admins = (int) $database->query(
    "SELECT COUNT(*) FROM usuarios WHERE rol = 'administrador'"
)->fetchColumn();
if ($admins > 0) {
    fwrite(STDERR, "Ya existe un administrador. Inicia sesión para crear cuentas desde la sección Usuarios.\n");
    exit(1);
}

$statement = $database->prepare(
    "INSERT INTO usuarios (nombre, correo, rol, contrasena_hash, activo)
     VALUES (:nombre, :correo, 'administrador', :hash, 1)"
);
$statement->execute([
    ':nombre' => $nombre,
    ':correo' => $correo,
    ':hash' => password_hash($contrasena, PASSWORD_DEFAULT),
]);

echo "Cuenta administradora creada para {$correo}.\n";
