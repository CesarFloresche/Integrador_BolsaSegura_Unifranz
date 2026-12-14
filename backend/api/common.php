<?php
declare(strict_types=1);

require_once __DIR__ . '/../model/model.php';

function configureApiCors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowedOrigins = ['http://localhost:4200', 'http://127.0.0.1:4200'];
    if (in_array($origin, $allowedOrigins, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
    }

    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-BioScan-Token, X-BioScan-Internal-Token');
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function jsonResponse(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function requestBody(): array
{
    $data = json_decode(file_get_contents('php://input'), true);
    if (!is_array($data)) {
        jsonResponse(['error' => 'El cuerpo de la solicitud debe ser JSON válido.'], 400);
    }
    return $data;
}

function handleApiError(Throwable $error): void
{
    error_log('BioScan API error: ' . $error->getMessage());
    jsonResponse(['error' => 'No se pudo completar la operación. Verifica MySQL y el esquema bioscan_hospitalario.'], 500);
}
