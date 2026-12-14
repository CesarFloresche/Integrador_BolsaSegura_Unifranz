CREATE DATABASE IF NOT EXISTS bioscan_hospitalario
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bioscan_hospitalario;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  correo VARCHAR(160) NOT NULL UNIQUE,
  rol ENUM('administrador', 'supervisor', 'operador') NOT NULL DEFAULT 'operador',
  contrasena_hash VARCHAR(255) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS objetos_detectables (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  clase_yolo INT UNSIGNED NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inspecciones (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NULL,
  estado ENUM('segura', 'riesgo', 'sin_resultado') NOT NULL DEFAULT 'sin_resultado',
  confianza_maxima DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  cantidad_detecciones SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  imagen_referencia VARCHAR(255) NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inspecciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS detecciones (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inspeccion_id BIGINT UNSIGNED NOT NULL,
  objeto_id INT UNSIGNED NULL,
  categoria VARCHAR(80) NOT NULL,
  confianza DECIMAL(5,2) NOT NULL,
  x1 DECIMAL(10,2) NOT NULL,
  y1 DECIMAL(10,2) NOT NULL,
  x2 DECIMAL(10,2) NOT NULL,
  y2 DECIMAL(10,2) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_detecciones_inspeccion FOREIGN KEY (inspeccion_id) REFERENCES inspecciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_detecciones_objeto FOREIGN KEY (objeto_id) REFERENCES objetos_detectables(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS confirmaciones_deteccion (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  deteccion_id BIGINT UNSIGNED NOT NULL UNIQUE,
  coincide TINYINT(1) NOT NULL,
  objeto_real VARCHAR(80) NULL,
  confirmado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_confirmaciones_deteccion FOREIGN KEY (deteccion_id) REFERENCES detecciones(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS eventos_sensor (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  senal ENUM('buzzer', 'vibracion') NOT NULL,
  inspeccion_id BIGINT UNSIGNED NULL,
  recibido_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_eventos_sensor_inspeccion FOREIGN KEY (inspeccion_id) REFERENCES inspecciones(id) ON DELETE SET NULL,
  INDEX idx_eventos_sensor_inspeccion (inspeccion_id, id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS estado_sensor (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  ultimo_contacto TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO usuarios (nombre, correo, rol)
VALUES ('Operador de prueba', 'operador@bioscan.local', 'operador')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);

INSERT INTO objetos_detectables (nombre, clase_yolo)
VALUES ('Jeringa', 0)
ON DUPLICATE KEY UPDATE clase_yolo = VALUES(clase_yolo);

INSERT INTO objetos_detectables (nombre, clase_yolo)
VALUES ('Bisturi', 0)
ON DUPLICATE KEY UPDATE clase_yolo = VALUES(clase_yolo);