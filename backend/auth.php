<?php
declare(strict_types=1);

require_once __DIR__ . '/model/model.php';

function startBioScanSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_name('BIOSCAN_SESSION');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function currentBioScanUser(): ?array
{
    startBioScanSession();
    $userId = filter_var($_SESSION['bioscan_user_id'] ?? null, FILTER_VALIDATE_INT);
    if ($userId === false || $userId === null || $userId < 1) {
        return null;
    }

    $statement = DetectorModel::database()->prepare(
        'SELECT id, nombre, correo, rol FROM usuarios WHERE id = :id AND activo = 1'
    );
    $statement->execute([':id' => $userId]);
    $user = $statement->fetch();
    if (!$user) {
        $_SESSION = [];
        session_destroy();
        return null;
    }

    return [
        'id' => (int) $user['id'],
        'nombre' => $user['nombre'],
        'correo' => $user['correo'],
        'rol' => $user['rol'],
    ];
}

function requireBioScanUser(): array
{
    $user = currentBioScanUser();
    if ($user === null) {
        jsonResponse(['error' => 'Inicia sesión para continuar.'], 401);
    }
    return $user;
}

function requireBioScanAdmin(): array
{
    $user = requireBioScanUser();
    if ($user['rol'] !== 'administrador') {
        jsonResponse(['error' => 'Esta operación requiere permisos de administrador.'], 403);
    }
    return $user;
}

function requireBioScanInternalRequest(): void
{
    $token = getenv('BIOSCAN_CONTEXT_TOKEN');
    $provided = $_SERVER['HTTP_X_BIOSCAN_INTERNAL_TOKEN'] ?? '';
    if ($token === false || $token === '' || !hash_equals($token, $provided)) {
        jsonResponse(['error' => 'La consulta interna no está autorizada.'], 401);
    }
}
