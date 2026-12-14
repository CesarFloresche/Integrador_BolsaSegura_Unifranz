document.addEventListener("DOMContentLoaded", () => {
  const video = document.getElementById('webcam');
  const canvas = document.getElementById('canvas');
  const textoResultado = document.getElementById('resultado');
  const context = canvas.getContext('2d');
  let deteccionActiva = true;
  let solicitudEnCurso = false;
  let temporizador;
  let ultimoFrame = 0;
  const intervaloDeteccion = 250;

  // 1. Inicializar cámara web
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'environment'
      }
    })
      .then(stream => {
        video.srcObject = stream;
        video.addEventListener('loadedmetadata', () => {
          canvas.width = video.videoWidth || 1280;
          canvas.height = video.videoHeight || 720;
          textoResultado.innerText = 'Analizando video automáticamente...';
          detectarFrame();
          temporizador = setInterval(detectarFrame, 100);
        }, { once: true });
      })
      .catch(err => {
        console.error("Error al acceder a la cámara: ", err);
        if (textoResultado) {
          textoResultado.innerText = "Error: No se pudo acceder a la cámara.";
        }
      });
  } else {
    if (textoResultado) {
      textoResultado.innerText = "Tu navegador no soporta el acceso a la cámara.";
    }
  }

  async function detectarFrame() {
    const ahora = performance.now();
    if (!deteccionActiva || solicitudEnCurso || video.readyState < 2 || ahora - ultimoFrame < intervaloDeteccion) return;
    ultimoFrame = ahora;
    solicitudEnCurso = true;
    const ancho = video.videoWidth || 1280;
    const alto = video.videoHeight || 720;
    if (canvas.width !== ancho || canvas.height !== alto) {
      canvas.width = ancho;
      canvas.height = alto;
    }

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = ancho;
    frameCanvas.height = alto;
    frameCanvas.getContext('2d').drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);

    frameCanvas.toBlob(async (blob) => {
      if (!blob) { solicitudEnCurso = false; return; }
      const formData = new FormData();
      formData.append('imagen', blob, 'captura.jpg');

      try {
        const response = await fetch('http://localhost:5000/clasificar', { method: 'POST', body: formData });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        dibujarDetecciones(data.detecciones || [], data.ancho, data.alto);
        textoResultado.innerText = data.detecciones?.length
          ? `${resumenDetecciones(data.detecciones)} | Mejor certeza: ${data.certeza}%`
          : 'No se detectaron objetos compatibles. Prueba con más luz y acércalos a la cámara.';
      } catch (error) {
        console.error('Error conectando con Flask:', error);
        textoResultado.innerText = `No se pudo consultar YOLO: ${error.message}. Inicia servidor_yolo/app.py.`;
      } finally {
        solicitudEnCurso = false;
      }
    }, 'image/jpeg', 0.9);
  }

  function resumenDetecciones(detecciones) {
    const cantidades = detecciones.reduce((resultado, deteccion) => {
      resultado[deteccion.categoria] = (resultado[deteccion.categoria] || 0) + 1;
      return resultado;
    }, {});
    return Object.entries(cantidades)
      .map(([categoria, cantidad]) => `${cantidad} ${categoria}${cantidad === 1 ? '' : 's'}`)
      .join(', ');
  }

  function dibujarDetecciones(detecciones, anchoImagen, altoImagen) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    const escalaX = canvas.width / (anchoImagen || canvas.width);
    const escalaY = canvas.height / (altoImagen || canvas.height);
    context.lineWidth = 2;
    context.font = 'bold 16px sans-serif';
    detecciones.forEach(({ categoria, certeza, caja }) => {
      const [x1Original, y1Original, x2Original, y2Original] = caja;
      const x1 = x1Original * escalaX;
      const y1 = y1Original * escalaY;
      const x2 = x2Original * escalaX;
      const y2 = y2Original * escalaY;
      context.strokeStyle = '#00ff66';
      context.strokeRect(x1, y1, x2 - x1, y2 - y1);
      const etiqueta = `${categoria} ${certeza}%`;
      const ancho = context.measureText(etiqueta).width + 12;
      context.fillStyle = '#00ff66';
      context.fillRect(x1, Math.max(0, y1 - 25), ancho, 25);
      context.fillStyle = '#06130b';
      context.fillText(etiqueta, x1 + 6, Math.max(17, y1 - 7));
    });
  }

});