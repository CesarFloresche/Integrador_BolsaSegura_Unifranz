// Variables de estado
let isPoweredOn = false;
let isScanning = false;
let totalEscaneos = 0;
let metalesDetectados = 0;
let simulacionActual = 'aleatorio'; // Puede ser 'aleatorio', 'limpio', o 'metal'

// Referencias al DOM
const btnPower = document.getElementById('btnPower');
const btnScan = document.getElementById('btnScan');
const btnSimularLimpio = document.getElementById('btnSimularLimpio');
const btnSimularMetal = document.getElementById('btnSimularMetal');
const scannerBox = document.getElementById('scannerBox');
const bagIcon = document.getElementById('bagIcon');
const scannerText = document.getElementById('scannerText');
const systemStatus = document.getElementById('systemStatus');
const alertBanner = document.getElementById('alertBanner');
const alertTitle = document.getElementById('alertTitle');
const alertBody = document.getElementById('alertBody');
const simStatusText = document.getElementById('simStatus');
const emptyHistoryMsg = document.getElementById('emptyHistoryMsg');

// --- FUNCIONES DE CONTROL ---

// 1. Encender/Apagar el Sistema
function togglePower() {
  if (isScanning) return; // No permitir apagar si está escaneando

  isPoweredOn = !isPoweredOn;

  if (isPoweredOn) {
    // Encender
    btnPower.innerHTML = '<i class="fa-solid fa-power-off"></i> <span>Apagar Sistema</span>';
    btnPower.className = 'btn btn-secondary';
    btnScan.disabled = false;
    btnSimularLimpio.disabled = false;
    btnSimularMetal.disabled = false;
    
    prepararEscanner();
  } else {
    // Apagar
    btnPower.innerHTML = '<i class="fa-solid fa-power-off"></i> <span>Encender Sistema</span>';
    btnPower.className = 'btn btn-primary';
    btnScan.disabled = true;
    btnSimularLimpio.disabled = true;
    btnSimularMetal.disabled = true;
    
    scannerBox.className = 'scanner-box state-offline';
    bagIcon.className = 'fa-solid fa-dumpster bag-icon';
    scannerText.textContent = 'Sistema Apagado';
    ocultarAlerta();
    actualizarStatusHeader('status-offline', 'fa-power-off', 'SISTEMA APAGADO');
  }
}

// 2. Preparar escáner para nueva lectura
function prepararEscanner() {
  scannerBox.className = 'scanner-box state-ready';
  bagIcon.className = 'fa-solid fa-bag-shopping bag-icon';
  bagIcon.style.color = '#334155';
  scannerText.textContent = 'Sistema Listo. Esperando iniciar escaneo...';
  ocultarAlerta();
  actualizarStatusHeader('status-online', 'fa-wifi', 'SISTEMA LISTO');
}

// 3. Configurar qué resultado dará la simulación
function configurarSimulacion(tipo) {
  simulacionActual = tipo;
  if (tipo === 'limpio') {
    simStatusText.innerHTML = 'Simulación configurada: <strong style="color:var(--success-green)">Bolsa Limpia</strong>';
  } else {
    simStatusText.innerHTML = 'Simulación configurada: <strong style="color:var(--danger-red)">Bolsa con Metal</strong>';
  }
}

// 4. Iniciar el proceso de escaneo (con retraso simulado)
function iniciarEscaneo() {
  if (!isPoweredOn || isScanning) return;

  isScanning = true;
  btnScan.disabled = true;
  btnPower.disabled = true;
  ocultarAlerta();

  // Cambiar UI a "Escaneando"
  scannerBox.className = 'scanner-box state-scanning';
  bagIcon.className = 'fa-solid fa-arrows-spin bag-icon fa-spin';
  scannerText.textContent = 'Procesando sensores...';
  actualizarStatusHeader('status-scanning', 'fa-rotate', 'ESCANEANDO...');

  // Simular tiempo de espera (3 segundos) para dar el resultado
  setTimeout(() => {
    procesarResultado();
    isScanning = false;
    btnScan.disabled = false;
    btnPower.disabled = false;
    
    // Resetear simulación a aleatorio para el próximo escaneo
    simulacionActual = 'aleatorio';
    simStatusText.innerHTML = 'Simulación configurada: <strong>Aleatorio</strong>';
    
  }, 3000); // 3000 milisegundos = 3 segundos
}

// 5. Determinar y mostrar el resultado
function procesarResultado() {
  let detectaMetal = false;

  // Determinar si hay metal según lo que el usuario eligió en los botones de simulación
  if (simulacionActual === 'metal') {
    detectaMetal = true;
  } else if (simulacionActual === 'limpio') {
    detectaMetal = false;
  } else {
    // Si es aleatorio (50/50 probabilidad)
    detectaMetal = Math.random() < 0.5;
  }

  totalEscaneos++;

  if (detectaMetal) {
    mostrarAlertaMetal();
  } else {
    mostrarAlertaSegura();
  }

  actualizarEstadisticas();
}

// --- FUNCIONES VISUALES DE RESULTADO ---

function mostrarAlertaMetal() {
  scannerBox.className = 'scanner-box state-danger';
  bagIcon.className = 'fa-solid fa-triangle-exclamation bag-icon';
  scannerText.textContent = '¡ALERTA! OBJETO CORTOPUNZANTE';

  alertBanner.className = 'alert-banner active-danger';
  alertTitle.innerHTML = '<i class="fa-solid fa-skull-crossbones"></i> METALES DETECTADOS';
  alertBody.innerHTML = 'Se detectó presencia de metales (agujas/bisturís). <strong>Proceda con el protocolo de bioseguridad.</strong>';

  actualizarStatusHeader('status-danger', 'fa-circle-exclamation', '¡PELIGRO DETECTADO!');
  
  metalesDetectados++;
  agregarHistorial('Objeto Metálico Detectado', false);
  reproducirSonidoAlerta();
}

function mostrarAlertaSegura() {
  scannerBox.className = 'scanner-box state-safe';
  bagIcon.className = 'fa-solid fa-circle-check bag-icon';
  scannerText.textContent = 'Bolsa Segura';

  alertBanner.className = 'alert-banner active-success';
  alertTitle.innerHTML = '<i class="fa-solid fa-shield-halved"></i> RESIDUO CONFORME';
  alertBody.innerHTML = 'No se detectaron metales. Bolsa segura para el manejo normal.';

  actualizarStatusHeader('status-online', 'fa-check', 'ESCANEO SEGURO');
  agregarHistorial('Escaneo Limpio', true);
}

// --- FUNCIONES AUXILIARES ---

function ocultarAlerta() {
  alertBanner.className = 'alert-banner';
}

function actualizarStatusHeader(clase, icono, texto) {
  systemStatus.className = 'badge-status ' + clase;
  systemStatus.innerHTML = `<i class="fa-solid ${icono}"></i> ${texto}`;
}

function actualizarEstadisticas() {
  document.getElementById('countTotal').textContent = totalEscaneos;
  document.getElementById('countMetals').textContent = metalesDetectados;
}

function agregarHistorial(mensaje, esSeguro) {
  const historyList = document.getElementById('historyList');
  
  if (emptyHistoryMsg) {
    emptyHistoryMsg.style.display = 'none';
  }

  const ahora = new Date();
  const horaStr = ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const item = document.createElement('div');
  item.className = 'history-item';
  item.innerHTML = `
    <div>
      <strong>Escaneo #${totalEscaneos}</strong><br>
      <small style="color: #64748b;">${horaStr} - ${mensaje}</small>
    </div>
    <span class="tag ${esSeguro ? 'tag-success' : 'tag-danger'}">${esSeguro ? 'SEGURO' : 'PELIGRO'}</span>
  `;

  historyList.insertBefore(item, historyList.firstChild);
}

function reproducirSonidoAlerta() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(600, audioCtx.currentTime);
    osc.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.4);
  } catch(e) {
    // Ignorar si el navegador bloquea el audio
  }
}