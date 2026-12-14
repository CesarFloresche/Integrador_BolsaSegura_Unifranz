<?php
declare(strict_types=1);

final class DetectorModel
{
    private const DB_HOST = '127.0.0.1';
    private const DB_NAME = 'bioscan_hospitalario';
    private const DB_USER = 'root';
    private const DB_PASSWORD = '';

    public static function database(): PDO
    {
        $host = getenv('BIOSCAN_DB_HOST') ?: self::DB_HOST;
        $name = getenv('BIOSCAN_DB_NAME') ?: self::DB_NAME;
        $user = getenv('BIOSCAN_DB_USER') ?: self::DB_USER;
        $password = getenv('BIOSCAN_DB_PASSWORD');
        $password = $password === false ? self::DB_PASSWORD : $password;
        $dsn = 'mysql:host=' . $host . ';dbname=' . $name . ';charset=utf8mb4';
        return new PDO($dsn, $user, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    }

    public function dashboard(): array
    {
        $objects = ['Jeringa'];
        $databaseStatus = 'BD pendiente de configurar';

        try {
            $database = self::database();
            $query = $database->query("SELECT nombre FROM objetos_detectables WHERE activo = 1 ORDER BY nombre");
            $objects = array_column($query->fetchAll(), 'nombre') ?: $objects;
            $databaseStatus = 'MySQL conectado';
        } catch (PDOException $error) {
            error_log('BioScan database unavailable: ' . $error->getMessage());
        }

        $models = glob(__DIR__ . '/../servidor_yolo/*.pt') ?: [];
        $modelFiles = array_values(array_filter(
            array_map('basename', $models),
            static fn (string $file): bool => strtolower($file) !== 'last.pt'
        ));
        sort($modelFiles);
        $modelName = $modelFiles ? 'YOLO · ' . implode(' + ', $modelFiles) : 'YOLO · sin modelos';

        return [
            'appName' => 'BioScan Hospitalario',
            'subtitle' => 'Monitoreo inteligente de residuos cortopunzantes',
            'yoloEndpoint' => 'http://localhost:5000/clasificar',
            'modelName' => $modelName,
            'modelStatus' => $databaseStatus,
            'supportedObjects' => $objects,
        ];
    }
}
