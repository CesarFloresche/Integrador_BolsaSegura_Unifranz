<?php
declare(strict_types=1);

require_once __DIR__ . '/../model/model.php';

$database = DetectorModel::database();
$columns = $database->query('SHOW COLUMNS FROM usuarios')->fetchAll(PDO::FETCH_COLUMN);

if (!in_array('contrasena_hash', $columns, true)) {
    $database->exec('ALTER TABLE usuarios ADD COLUMN contrasena_hash VARCHAR(255) NULL AFTER rol');
}
if (!in_array('activo', $columns, true)) {
    $database->exec('ALTER TABLE usuarios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1 AFTER contrasena_hash');
}

$database->exec(
    "CREATE TABLE IF NOT EXISTS eventos_sensor (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        senal ENUM('buzzer', 'vibracion') NOT NULL,
        inspeccion_id BIGINT UNSIGNED NULL,
        recibido_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_eventos_sensor_inspeccion FOREIGN KEY (inspeccion_id)
            REFERENCES inspecciones(id) ON DELETE SET NULL,
        INDEX idx_eventos_sensor_inspeccion (inspeccion_id, id)
    ) ENGINE=InnoDB"
);

$database->exec(
    "CREATE TABLE IF NOT EXISTS estado_sensor (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        ultimo_contacto TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB"
);

echo "Esquema de autenticación, eventos y estado del sensor actualizado.\n";
