<?php
declare(strict_types=1);

require_once __DIR__ . '/../model/model.php';
require_once __DIR__ . '/../view/view.php';

$model = new DetectorModel();
$dashboard = $model->dashboard();

renderDashboard($dashboard);
