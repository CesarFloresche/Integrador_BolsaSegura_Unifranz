<?php
$activeView = ($_GET['section'] ?? 'detection') === 'records' ? 'records' : 'detection';
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= htmlspecialchars($dashboard['appName'], ENT_QUOTES, 'UTF-8') ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/styles.css">
</head>
<body class="<?= $activeView ?>-view">
  <header class="topbar">
    <a class="brand" href="index.php" aria-label="BioScan Hospitalario">
      <span class="brand-mark"><span></span><span></span><span></span></span>
      <span><strong><?= htmlspecialchars($dashboard['appName'], ENT_QUOTES, 'UTF-8') ?></strong><small>CONTROL DE SEGURIDAD</small></span>
    </a>
    <div class="topbar-meta">
      <span class="live-dot"></span>
      <span id="systemStatus">SISTEMA LISTO</span>
      <span class="sensor-connection" id="sensorConnectionStatus">Verificando detector…</span>
      <span class="date-label" id="currentDate"></span>
    </div>
  </header>

  <main class="app-shell">
    <section class="intro-row">
      <div>
        <p class="eyebrow">CENTRO DE MONITOREO · RESIDUOS HOSPITALARIOS</p>
        <h1>Detección visual<br><em>en tiempo real.</em></h1>
        <p class="intro-copy"><?= htmlspecialchars($dashboard['subtitle'], ENT_QUOTES, 'UTF-8') ?>. Enciende la cámara y toma una captura para identificar y registrar las clases reconocidas por el modelo.</p>
      </div>
      <div class="model-chip"><span class="chip-icon">◎</span><span><strong><?= htmlspecialchars($dashboard['modelName'], ENT_QUOTES, 'UTF-8') ?></strong><small><?= htmlspecialchars($dashboard['modelStatus'], ENT_QUOTES, 'UTF-8') ?></small></span><i></i></div>
    </section>

    <section class="sensor-alert" id="sensorAlert" aria-live="polite" hidden>
      <span class="sensor-alert-icon" aria-hidden="true">!</span>
      <div class="sensor-alert-copy">
        <span class="section-kicker">DETECTOR DE METALES · ESP32</span>
        <strong id="sensorAlertTitle">Alerta del detector</strong>
        <p id="sensorAlertDescription">El detector registró una señal.</p>
      </div>
      <span class="sensor-alert-count" id="sensorAlertCount"></span>
      <button class="camera-button sensor-capture-button" id="sensorCaptureButton" type="button">Analizar alerta con YOLO</button>
    </section>

    <section class="workspace-grid">
      <article class="camera-panel panel-accent">
        <div class="panel-heading"><div><span class="section-kicker">01 / VISIÓN ARTIFICIAL</span><h2>Área de inspección</h2></div><span class="analysis-badge"><span></span> CAPTURA MANUAL</span></div>
        <div class="camera-stage">
          <video id="webcam" autoplay playsinline muted></video>
          <canvas id="canvas"></canvas>
          <div class="camera-corner corner-tl"></div><div class="camera-corner corner-tr"></div><div class="camera-corner corner-bl"></div><div class="camera-corner corner-br"></div>
          <div class="scan-line" id="scanLine"></div>
          <div class="camera-hint" id="cameraHint">Enciende la cámara para comenzar.</div>
        </div>
        <div class="camera-controls">
          <button class="camera-button camera-button-secondary" id="cameraToggle" type="button">Encender cámara</button>
          <button class="camera-button" id="captureButton" type="button" disabled>Tomar captura</button>
        </div>
        <div class="result-strip"><span class="result-pulse"></span><div><small>RESULTADO DEL ANÁLISIS</small><strong id="resultado">Esperando captura...</strong></div><span class="frame-counter" id="frameCounter">CAPTURA 0</span></div>
        <section class="review-panel" id="reviewPanel" hidden>
          <div class="panel-heading compact"><div><span class="section-kicker">VALIDACIÓN HUMANA</span><h2>¿La predicción fue correcta?</h2></div></div>
          <p>Confirma cada detección para guardar la captura y su resultado en el historial.</p>
          <div id="reviewList" class="review-list"></div>
          <button class="camera-button" id="saveReview" type="button">Guardar inspección</button>
          <span id="reviewMessage" role="status"></span>
        </section>
      </article>

      <aside class="side-column">
        <section class="metric-panel"><span class="section-kicker">02 / ESTADO</span><div class="metric-main"><span class="metric-icon">◉</span><div><small>OBJETOS DETECTADOS</small><strong id="objectsCount">0</strong></div></div><div class="metric-foot"><span id="confidenceText">Confianza máxima: --</span><span class="metric-live">POR CAPTURA</span></div></section>
        <section class="metric-panel sensor-status-panel" aria-live="polite"><div class="panel-heading compact"><div><span class="section-kicker">03 / ESTADO DEL EQUIPO</span><h2>Detector de metales</h2></div><span class="sensor-status-indicator" id="sensorStatusDot"></span></div><strong class="sensor-device-status" id="sensorDeviceStatus">Verificando conexión…</strong><p id="sensorDeviceDescription">El ESP32 informa su conexión mientras el detector está encendido.</p></section>
        <section class="object-panel"><div class="panel-heading compact"><div><span class="section-kicker">04 / CLASES</span><h2>Objetos configurados</h2></div></div><div class="object-list"><?php foreach ($dashboard['supportedObjects'] as $object): ?><span><i></i><?= htmlspecialchars($object, ENT_QUOTES, 'UTF-8') ?><b>YOLO</b></span><?php endforeach; ?></div><p class="object-note">La inspección ejecuta todos los modelos <code>.pt</code> de la carpeta, excepto <code>last.pt</code>.</p></section>
      </aside>
    </section>

    <section class="bottom-grid">
      <article class="history-panel"><div class="panel-heading compact"><div><span class="section-kicker">05 / REGISTRO</span><h2>Inspecciones realizadas</h2></div><button class="ghost-button" id="clearHistory" type="button">Actualizar</button></div><div id="historyList" class="history-list"><p class="empty-history">Cargando historial...</p></div></article>
      <article class="history-panel sensor-history-panel"><div class="panel-heading compact"><div><span class="section-kicker">06 / DETECTOR ESP32</span><h2>Registro del detector de metales</h2></div><span class="sensor-history-live"><i></i> EN VIVO</span></div><div id="sensorEventHistory" class="history-list"><p class="empty-history">Esperando señales del detector...</p></div></article>
    </section>
  </main>
  <footer><span>BIOSCAN HOSPITALARIO</span><span>YOLO VISION SYSTEM · <?= date('Y') ?></span></footer>
  <script>window.DETECTOR_ENDPOINT = <?= json_encode($dashboard['yoloEndpoint'], JSON_UNESCAPED_SLASHES) ?>;</script>
  <script src="assets/js/app.js"></script>
</body>
</html>
