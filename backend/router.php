<?php
declare(strict_types=1);

$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if ($path === '/') {
    require __DIR__ . '/index.php';
    exit;
}

$documentRoot = realpath(__DIR__);
$file = realpath($documentRoot . DIRECTORY_SEPARATOR . ltrim($path, '/\\'));
$relativePath = $file === false
    ? ''
    : str_replace('\\', '/', substr($file, strlen($documentRoot) + 1));
$blockedPrefixes = ['controller/', 'database/', 'model/', 'scripts/', 'servidor_yolo/', 'view/'];
foreach ($blockedPrefixes as $prefix) {
    if (str_starts_with($relativePath, $prefix)) {
        http_response_code(404);
        exit;
    }
}

if ($file === false || !str_starts_with($file, $documentRoot . DIRECTORY_SEPARATOR) ||
    preg_match('/\.(?:sql|pt|py|ini|log)$/i', $relativePath)) {
    http_response_code(404);
    exit;
}

if ($path !== '/' && is_file($file)) {
    return false;
}

http_response_code(404);
