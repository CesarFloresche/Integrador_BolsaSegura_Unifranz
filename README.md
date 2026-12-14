# BioScan Hospitalario

Panel local de inspección en Angular con YOLO, historial MySQL, chat Ollama/Gemma, cuentas con contraseña, y entrada del detector de metales LWJ-158 mediante ESP32.

## Inicio

En Windows Command Prompt, desde esta carpeta:

```cmd
npm install
npm start
```

`npm install` solo hace falta la primera vez. `npm start` levanta Angular, PHP, MySQL, YOLO y Ollama; abre `http://127.0.0.1:4200`. Para iniciar solamente los servicios:

```cmd
npm run api
```

El servidor crea o actualiza el esquema `bioscan_hospitalario`. La primera vez, espera a que inicie y, en otra ventana de Command Prompt abierta en esta carpeta, crea la cuenta administradora:

```cmd
npm run create-admin
```

El comando solicita nombre, correo y contraseña de al menos 12 caracteres; la contraseña no se muestra mientras se escribe. Después inicia sesión desde la página. Los administradores pueden crear cuentas con los roles de operador, supervisor o administrador. No hay registro público.

Usa `Ctrl+C` en la ventana que inició los servicios para detenerlos.

## Requisitos

- Node.js y npm.
- Python 3.11 o compatible, con los paquetes de `backend/servidor_yolo/requirements.txt`.
- PHP con PDO MySQL habilitado. El iniciador lo detecta en `PATH` o Laragon; configura `BIOSCAN_PHP_BINARY` si está en otra ubicación.
- MySQL compatible. Si se encuentra MySQL de Laragon inicializado, el iniciador lo arranca; si no, arráncalo antes de `npm start`.

Si necesitas preparar Python:

```cmd
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\servidor_yolo\requirements.txt
```

El proyecto carga todos los archivos `*.pt` de `backend/servidor_yolo/`, excepto `last.pt`. Actualmente se cargan `best.pt`, `best-tijeras.pt` y `cuchillos.pt`, y los tres usan arquitectura YOLO11s. `cuchillos.pt` informa su clase como `0`; se conserva esa etiqueta hasta confirmar el nombre correcto en el dataset.

El almacén local de Gemma 3 para Ollama se encuentra en `models/ollama/`.

## Detector LWJ-158 y ESP32 de 30 pines

El firmware está en `backend/esp32/bioscan_detector.ino`. Está preparado para dos salidas aisladas separadamente por los PC817:

- Buzzer: GPIO25.
- Vibración: GPIO26.
- Ambas entradas se leen activas en `LOW`, usando `INPUT_PULLUP`. GPIO25 y GPIO26 están en el mismo lado de los ESP32 DevKit de 30 pines habituales.
- Al recibir la señal, la página muestra una alerta. El usuario pulsa **Analizar alerta con YOLO** y confirma/guarda los resultados; las señales quedan en el historial y se asocian a esa inspección.
- El ESP32 envía un latido cada 10 segundos; la página indica que está conectado mientras recibe uno dentro de los últimos 30 segundos. Si deja de comunicarse, muestra **No conectado, verifique**.

Antes de cargar el sketch, cambia el nombre y contraseña Wi-Fi, la URL del servidor y el token. Conecta el ESP32 a la misma red Wi-Fi que la computadora. La URL debe usar la IP local de la computadora, por ejemplo `http://192.168.1.50:8000/api/registrar-evento-sensor.php`; averíguala con `ipconfig`. En la primera ejecución de `npm start` se genera un token y se guarda en `.env`; copia el valor que muestra la consola al sketch. El puerto TCP 8000 debe permitirse en el firewall de Windows para la red privada.

El código presupone que los PC817 entregan una salida de colector abierto: colector al GPIO, emisor a GND del ESP32 y pull-up interno a 3.3 V. No conectes directamente las señales originales del detector a los GPIO. Confirma la polaridad y la etapa de resistencias/aislamiento en tu circuito antes de alimentar la placa.

La transmisión usa HTTP en la red local; usa una red privada de confianza y no publiques el puerto 8000 en Internet.

## Funciones

- Panel de inspección con cámara, captura YOLO, validación humana e historial.
- Opciones separadas en el menú lateral para **Detección y clasificación** y **Registro**.
- Alertas en tiempo real del detector de metales y seguimiento de las inspecciones vinculadas.
- Chatbot BioScan flotante en la esquina inferior derecha.
- Pantalla de entrenamiento YOLO accesible desde el menú lateral.
- Administración protegida de usuarios.
- Chat local con Ollama/Gemma.

Para validar cambios:

```cmd
npm run build
npm test
```
