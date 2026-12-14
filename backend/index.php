<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
if (currentBioScanUser() === null) {
    header('Location: http://127.0.0.1:4200/');
    exit;
}

require __DIR__ . '/controller/controller.php';
