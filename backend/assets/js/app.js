document.addEventListener('DOMContentLoaded', () => {
  const video = document.getElementById('webcam');
  const canvas = document.getElementById('canvas');
  const context = canvas.getContext('2d');
  const cameraToggle = document.getElementById('cameraToggle');
  const captureButton = document.getElementById('captureButton');
  const cameraHint = document.getElementById('cameraHint');
  const scanLine = document.getElementById('scanLine');
  const resultText = document.getElementById('resultado');
  const frameCounter = document.getElementById('frameCounter');
  const objectsCount = document.getElementById('objectsCount');
  const confidenceText = document.getElementById('confidenceText');
  const sensorStatusDot = document.getElementById('sensorStatusDot');
  const sensorDeviceStatus = document.getElementById('sensorDeviceStatus');
  const sensorDeviceDescription = document.getElementById('sensorDeviceDescription');
  const historyList = document.getElementById('historyList');
  const clearHistory = document.getElementById('clearHistory');
  const systemStatus = document.getElementById('systemStatus');
  const reviewPanel = document.getElementById('reviewPanel');
  const reviewList = document.getElementById('reviewList');
  const saveReview = document.getElementById('saveReview');
  const reviewMessage = document.getElementById('reviewMessage');
  const sensorAlert = document.getElementById('sensorAlert');
  const sensorAlertTitle = document.getElementById('sensorAlertTitle');
  const sensorAlertDescription = document.getElementById('sensorAlertDescription');
  const sensorAlertCount = document.getElementById('sensorAlertCount');
  const sensorCaptureButton = document.getElementById('sensorCaptureButton');
  const sensorConnectionStatus = document.getElementById('sensorConnectionStatus');
  const sensorEventHistory = document.getElementById('sensorEventHistory');
  let cameraStream = null;
  let captureCount = 0;
  let detectionCount = 0;
  let captureInProgress = false;
  let pendingDetections = [];
  let reviewSaved = false;
  let sensorEvents = [];
  let sensorEventCursor = 0;
  let sensorPollInProgress = false;
  let sensorPollTimer = null;
  let sensorEventsForInspection = [];

  cameraToggle.addEventListener('click', () => {
    if (cameraStream) {
      apagarCamara();
    } else {
      encenderCamara();
    }
  });

  captureButton.addEventListener('click', capturarImagen);
  clearHistory.addEventListener('click', cargarHistorial);
  saveReview.addEventListener('click', guardarInspeccion);
  sensorCaptureButton.addEventListener('click', analizarEventoSensor);

  window.addEventListener('beforeunload', () => {
    apagarCamara();
    window.clearInterval(sensorPollTimer);
  });
  cargarHistorial();
  cargarEventosSensor();
  sensorPollTimer = window.setInterval(cargarEventosSensor, 1500);

  async function analizarEventoSensor() {
    if (!cameraStream) await encenderCamara();
    if (cameraStream) await capturarImagen();
  }

  async function encenderCamara() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mostrarError('Este navegador no permite acceder a la cámara.');
      return;
    }

    cameraToggle.disabled = true;
    cameraHint.textContent = 'Solicitando acceso a la cámara...';
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'environment'
        }
      });
      video.srcObject = cameraStream;
      await video.play();
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      cameraToggle.textContent = 'Apagar cámara';
      cameraToggle.classList.remove('camera-button-secondary');
      captureButton.disabled = false;
      cameraHint.textContent = 'Encuadra el objeto y toma una captura.';
      resultText.textContent = 'Cámara lista. Esperando captura...';
      systemStatus.textContent = 'CÁMARA ENCENDIDA';
      scanLine.hidden = true;
    } catch (error) {
      apagarCamara();
      mostrarError(`No se pudo acceder a la cámara: ${error.message}`);
    } finally {
      cameraToggle.disabled = false;
    }
  }

  function apagarCamara() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      cameraStream = null;
    }
    video.srcObject = null;
    context.clearRect(0, 0, canvas.width, canvas.height);
    cameraToggle.textContent = 'Encender cámara';
    cameraToggle.classList.add('camera-button-secondary');
    cameraToggle.disabled = false;
    captureButton.disabled = true;
    cameraHint.textContent = 'Enciende la cámara para comenzar.';
    scanLine.hidden = false;
    if (!captureInProgress) {
      systemStatus.textContent = 'SISTEMA LISTO';
    }
  }

  async function capturarImagen() {
    if (!cameraStream || captureInProgress || video.readyState < 2) return;

    sensorEventsForInspection = sensorEvents
      .filter(evento => !evento.inspeccion_id)
      .map(evento => evento.id);
    captureInProgress = true;
    captureButton.disabled = true;
    cameraToggle.disabled = true;
    cameraHint.textContent = 'Analizando captura con YOLO...';
    resultText.textContent = 'Procesando imagen...';
    systemStatus.textContent = 'ANALIZANDO CAPTURA';
    scanLine.hidden = false;

    try {
      if (video.paused) {
        await video.play();
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const ancho = video.videoWidth || 1280;
      const alto = video.videoHeight || 720;
      const captura = document.createElement('canvas');
      captura.width = ancho;
      captura.height = alto;
      captura.getContext('2d').drawImage(video, 0, 0, ancho, alto);
      video.pause();

      const blob = await new Promise(resolve => captura.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw new Error('No fue posible preparar la imagen capturada.');

      const formData = new FormData();
      formData.append('imagen', blob, 'captura.jpg');
      const endpoint = window.DETECTOR_ENDPOINT || 'http://localhost:5000/clasificar';
      const response = await fetch(endpoint, { method: 'POST', body: formData });
      if (!response.ok) {
        const detalle = await response.json().catch(() => ({}));
        throw new Error(detalle.error || `Error HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!Array.isArray(data.detecciones)) {
        throw new Error('La respuesta del detector no contiene detecciones válidas.');
      }

      captureCount++;
      frameCounter.textContent = `CAPTURA ${captureCount}`;
      dibujarDetecciones(data.detecciones, data.ancho || ancho, data.alto || alto);
      actualizarResultado(data.detecciones);
      prepararRevision(data.detecciones);
      systemStatus.textContent = 'CÁMARA ENCENDIDA';
      cameraHint.textContent = data.detecciones.length
        ? 'Valida las detecciones antes de guardar la inspección.'
        : 'No hubo detecciones. Guardando inspección sin hallazgos...';
    } catch (error) {
      console.error('Error al analizar la captura con YOLO:', error);
      resultText.textContent = `No se pudo analizar: ${error.message}`;
      cameraHint.textContent = 'Revisa que servidor_yolo/app.py esté iniciado y vuelve a intentar.';
      systemStatus.textContent = 'ERROR DE ANÁLISIS';
    } finally {
      captureInProgress = false;
      cameraToggle.disabled = false;
      captureButton.disabled = !cameraStream;
      scanLine.hidden = true;
    }
  }

  function actualizarResultado(detecciones) {
    const cantidad = detecciones.length;
    const certezaMaxima = cantidad
      ? Math.max(...detecciones.map(deteccion => Number(deteccion.certeza) || 0))
      : 0;

    detectionCount += cantidad;
    objectsCount.textContent = detectionCount;
    confidenceText.textContent = `Confianza máxima: ${cantidad ? `${certezaMaxima}%` : '--'}`;

    if (cantidad) {
      const clases = resumenDetecciones(detecciones);
      resultText.textContent = `${clases} · Confianza máxima: ${certezaMaxima}%`;
    } else {
      resultText.textContent = 'No se detectaron objetos compatibles.';
    }
  }

  function prepararRevision(detecciones) {
    pendingDetections = detecciones;
    reviewSaved = false;
    reviewList.replaceChildren();
    reviewMessage.textContent = '';
    reviewPanel.hidden = detecciones.length === 0;
    if (!detecciones.length) {
      guardarInspeccion();
      return;
    }

    detecciones.forEach((deteccion, indice) => {
      const fila = document.createElement('div');
      fila.className = 'review-item';
      const titulo = document.createElement('strong');
      titulo.textContent = `${deteccion.categoria || 'Objeto'} · ${deteccion.certeza}%`;
      const pregunta = document.createElement('label');
      pregunta.textContent = '¿Es correcto?';
      const respuesta = document.createElement('select');
      respuesta.className = 'review-answer';
      respuesta.dataset.index = String(indice);
      respuesta.innerHTML = '<option value="">Selecciona...</option><option value="yes">Sí, es correcto</option><option value="no">No, fue otro objeto</option>';
      const correccion = document.createElement('input');
      correccion.className = 'review-correction';
      correccion.type = 'text';
      correccion.maxLength = 80;
      correccion.placeholder = '¿Qué objeto era?';
      correccion.hidden = true;
      respuesta.addEventListener('change', () => {
        correccion.hidden = respuesta.value !== 'no';
      });
      fila.append(titulo, pregunta, respuesta, correccion);
      reviewList.append(fila);
    });
  }

  async function guardarInspeccion() {
    if (saveReview.disabled || reviewSaved) return;
    const respuestas = Array.from(reviewList.querySelectorAll('.review-answer'));
    const registro = pendingDetections.map((deteccion, indice) => {
      const respuesta = respuestas[indice];
      const correccion = respuesta ? respuesta.parentElement.querySelector('.review-correction').value.trim() : '';
      return {
        categoria: deteccion.categoria,
        certeza: deteccion.certeza,
        caja: deteccion.caja,
        coincide: respuesta ? respuesta.value === 'yes' : null,
        objeto_real: correccion
      };
    });
    if (registro.some((deteccion, indice) => !respuestas[indice] || !respuestas[indice].value ||
      (respuestas[indice].value === 'no' && !deteccion.objeto_real))) {
      reviewMessage.textContent = 'Responde cada pregunta y especifica el objeto real cuando la predicción no coincida.';
      return;
    }

    saveReview.disabled = true;
    reviewMessage.textContent = 'Guardando en la base de datos...';
    try {
      const response = await fetch('api/registrar-inspeccion.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          detecciones: registro,
          eventos_sensor: sensorEventsForInspection
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Error HTTP ${response.status}`);
      reviewSaved = true;
      reviewPanel.hidden = true;
      cameraHint.textContent = `Inspección #${data.inspeccion_id} guardada. Puedes tomar otra captura.`;
      pendingDetections = [];
      const savedEventIds = new Set(data.eventos_sensor || []);
      sensorEvents = sensorEvents.map(evento => savedEventIds.has(evento.id)
        ? { ...evento, inspeccion_id: data.inspeccion_id }
        : evento);
      sensorEventsForInspection = [];
      actualizarEventosSensor();
      await cargarHistorial();
    } catch (error) {
      console.error('Error al guardar la inspección:', error);
      reviewMessage.textContent = `No se pudo guardar: ${error.message}`;
    } finally {
      saveReview.disabled = false;
    }
  }

  async function cargarHistorial() {
    historyList.replaceChildren();
    const cargando = document.createElement('p');
    cargando.className = 'empty-history';
    cargando.textContent = 'Cargando historial...';
    historyList.append(cargando);
    try {
      const response = await fetch('api/historial.php');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Error HTTP ${response.status}`);
      historyList.replaceChildren();
      if (!data.inspecciones.length) {
        mostrarHistorialVacio('Aún no hay inspecciones registradas.');
        return;
      }
      detectionCount = data.inspecciones.reduce((total, inspeccion) => total + inspeccion.detecciones.length, 0);
      objectsCount.textContent = detectionCount;
      data.inspecciones.forEach(agregarRegistroGuardado);
    } catch (error) {
      console.error('Error al cargar historial:', error);
      historyList.replaceChildren();
      mostrarHistorialVacio(`No se pudo cargar el historial: ${error.message}`);
    }
  }

  async function cargarEventosSensor() {
    if (sensorPollInProgress) return;
    sensorPollInProgress = true;
    try {
      const response = await fetch(`api/eventos-sensor.php?after_id=${sensorEventCursor}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Error HTTP ${response.status}`);
      if (!Array.isArray(data.events)) throw new Error('La respuesta del detector no contiene eventos válidos.');

      sensorEvents = [...sensorEvents, ...data.events];
      sensorEventCursor = Number(data.next_after_id) || sensorEventCursor;
      actualizarEventosSensor();
      actualizarEstadoDetector(data.sensor_online === true);
      if (data.has_more) window.setTimeout(cargarEventosSensor, 0);
    } catch (error) {
      console.error('Error al consultar el historial del sensor:', error);
      actualizarEstadoDetector(false);
    } finally {
      sensorPollInProgress = false;
    }
  }

  function actualizarEstadoDetector(conectado) {
    sensorConnectionStatus.textContent = conectado
      ? 'Detector conectado · listo para uso'
      : 'Detector no conectado · verifique';
    sensorDeviceStatus.textContent = conectado
      ? 'Conectado y listo para usar'
      : 'No conectado, verifique';
    sensorDeviceDescription.textContent = conectado
      ? 'El ESP32 está comunicándose con BioScan.'
      : 'Verifique la alimentación, la conexión Wi-Fi y la dirección del servidor.';
    sensorStatusDot.classList.toggle('connected', conectado);
    sensorStatusDot.classList.toggle('disconnected', !conectado);
    sensorDeviceStatus.classList.toggle('connected', conectado);
    sensorDeviceStatus.classList.toggle('disconnected', !conectado);
  }

  function actualizarEventosSensor() {
    const pendientes = sensorEvents.filter(evento => !evento.inspeccion_id);
    const senales = [...new Set(pendientes.map(evento =>
      evento.senal === 'buzzer' ? 'buzzer' : 'vibración'
    ))];
    sensorAlert.hidden = pendientes.length === 0;
    sensorAlertTitle.textContent = pendientes.length === 1
      ? 'El detector identificó una señal de metal'
      : `El detector registró ${pendientes.length} señales pendientes`;
    sensorAlertDescription.textContent = senales.length
      ? `Señal recibida: ${senales.join(' y ')}. Puedes analizar ahora con la cámara YOLO.`
      : 'Se recibió una señal del detector.';
    sensorAlertCount.textContent = pendientes.length ? `${pendientes.length} pendiente${pendientes.length === 1 ? '' : 's'}` : '';

    sensorEventHistory.replaceChildren();
    const recientes = sensorEvents.slice(-12).reverse();
    if (!recientes.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-history';
      empty.textContent = 'Esperando señales del detector...';
      sensorEventHistory.append(empty);
      return;
    }

    recientes.forEach(evento => {
      const item = document.createElement('div');
      item.className = 'sensor-event-item';
      const detalle = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = evento.senal === 'buzzer' ? 'Señal del buzzer' : 'Señal de vibración';
      const time = document.createElement('small');
      const date = new Date(String(evento.recibido_en).replace(' ', 'T'));
      time.textContent = date.toLocaleString();
      detalle.append(title, document.createElement('br'), time);
      const status = document.createElement('span');
      status.className = evento.inspeccion_id ? 'sensor-event-status saved' : 'sensor-event-status pending';
      status.textContent = evento.inspeccion_id
        ? `INSPECCIÓN #${evento.inspeccion_id}`
        : 'PENDIENTE';
      item.append(detalle, status);
      sensorEventHistory.append(item);
    });
  }

  function agregarRegistroGuardado(inspeccion) {
    const item = document.createElement('div');
    item.className = 'history-item';
    const detalles = document.createElement('div');
    const titulo = document.createElement('strong');
    titulo.textContent = `Inspección #${inspeccion.id}`;
    const detalle = document.createElement('small');
    const fecha = new Date(String(inspeccion.creado_en).replace(' ', 'T'));
    const objetos = inspeccion.detecciones.length
      ? inspeccion.detecciones.map(deteccion => {
        const validacion = deteccion.coincide === null ? '' :
          deteccion.coincide ? ' ✓' : ` → ${deteccion.objeto_real}`;
        return `${deteccion.categoria}${validacion}`;
      }).join(', ')
      : inspeccion.estado === 'riesgo' ? 'Alerta del detector de metales' : 'Sin objetos detectados';
    detalle.textContent = `${fecha.toLocaleString()} · ${objetos}`;
    detalles.append(titulo, document.createElement('br'), detalle);
    const etiqueta = document.createElement('span');
    etiqueta.className = `tag ${inspeccion.estado === 'riesgo' ? 'tag-danger' : 'tag-success'}`;
    etiqueta.textContent = inspeccion.detecciones.length
      ? 'DETECTADO'
      : inspeccion.estado === 'riesgo' ? 'ALERTA SENSOR' : 'SIN HALLAZGOS';
    item.append(detalles, etiqueta);
    historyList.append(item);
  }

  function mostrarHistorialVacio(texto = 'Aún no hay inspecciones registradas.') {
    const mensaje = document.createElement('p');
    mensaje.className = 'empty-history';
    mensaje.textContent = texto;
    historyList.append(mensaje);
  }

  function mostrarError(mensaje) {
    console.error(mensaje);
    cameraHint.textContent = mensaje;
    resultText.textContent = mensaje;
    systemStatus.textContent = 'CÁMARA NO DISPONIBLE';
  }

  function resumenDetecciones(detecciones) {
    const cantidades = detecciones.reduce((resultado, deteccion) => {
      const categoria = deteccion.categoria || 'Clase no identificada';
      resultado[categoria] = (resultado[categoria] || 0) + 1;
      return resultado;
    }, {});
    return Object.entries(cantidades)
      .map(([categoria, cantidad]) => `${cantidad} ${categoria}${cantidad === 1 ? '' : 's'}`)
      .join(', ');
  }

  function dibujarDetecciones(detecciones, anchoImagen, altoImagen) {
    canvas.width = video.videoWidth || canvas.width;
    canvas.height = video.videoHeight || canvas.height;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const escalaX = canvas.width / anchoImagen;
    const escalaY = canvas.height / altoImagen;
    context.lineWidth = 2;
    context.font = 'bold 16px sans-serif';

    detecciones.forEach(({ categoria, certeza, caja }) => {
      if (!Array.isArray(caja) || caja.length !== 4) return;
      const [x1Original, y1Original, x2Original, y2Original] = caja;
      const x1 = x1Original * escalaX;
      const y1 = y1Original * escalaY;
      const x2 = x2Original * escalaX;
      const y2 = y2Original * escalaY;
      context.strokeStyle = '#00ff66';
      context.strokeRect(x1, y1, x2 - x1, y2 - y1);
      const etiqueta = `${categoria || 'Clase'} ${certeza}%`;
      const anchoEtiqueta = context.measureText(etiqueta).width + 12;
      context.fillStyle = '#00ff66';
      context.fillRect(x1, Math.max(0, y1 - 25), anchoEtiqueta, 25);
      context.fillStyle = '#06130b';
      context.fillText(etiqueta, x1 + 6, Math.max(17, y1 - 7));
    });
  }
});
