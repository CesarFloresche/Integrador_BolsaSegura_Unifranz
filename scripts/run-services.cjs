const fs = require('node:fs');
const crypto = require('node:crypto');
const net = require('node:net');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const projectRoot = path.resolve(__dirname, '..');
const backendRoot = path.join(projectRoot, 'backend');
const yoloRoot = path.join(backendRoot, 'servidor_yolo');
const ollamaModels = path.join(projectRoot, 'models', 'ollama');
const children = new Set();
let stopping = false;
const contextToken = crypto.randomBytes(32).toString('hex');

function loadLocalEnvironment() {
  const envFile = path.join(projectRoot, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function ensureSensorToken() {
  if (process.env.BIOSCAN_SENSOR_TOKEN && process.env.BIOSCAN_SENSOR_TOKEN.length >= 32) return;

  const token = crypto.randomBytes(32).toString('hex');
  const envFile = path.join(projectRoot, '.env');
  const existing = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
  const withoutOldToken = existing
    .split(/\r?\n/)
    .filter((line) => !/^\s*BIOSCAN_SENSOR_TOKEN\s*=/.test(line))
    .join('\n')
    .trimEnd();
  const updated = `${withoutOldToken ? `${withoutOldToken}\n` : ''}BIOSCAN_SENSOR_TOKEN=${token}\n`;
  fs.writeFileSync(envFile, updated, { mode: 0o600 });
  process.env.BIOSCAN_SENSOR_TOKEN = token;
  console.log(`[Sensor] Token ESP32 generado. Cópialo al sketch: ${token}`);
}

function isListening(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
    socket.connect(port, host);
  });
}

async function getJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function locatePhp() {
  const configured = process.env.BIOSCAN_PHP_BINARY;
  if (configured && fs.existsSync(configured)) return configured;

  try {
    const fromPath = execFileSync('where.exe', ['php'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split(/\r?\n/)[0]
      .trim();
    if (fromPath) return fromPath;
  } catch {}

  const laragonPhp = path.join(process.env.LARAGON_ROOT || 'C:\\laragon', 'bin', 'php');
  if (fs.existsSync(laragonPhp)) {
    const candidates = fs
      .readdirSync(laragonPhp, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(laragonPhp, entry.name, 'php.exe'))
      .filter((candidate) => fs.existsSync(candidate));
    if (candidates.length) return candidates.sort().at(-1);
  }

  return null;
}

function locateOllama() {
  const configured = process.env.BIOSCAN_OLLAMA_BINARY;
  if (configured && fs.existsSync(configured)) return configured;

  try {
    const fromPath = execFileSync('where.exe', ['ollama'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split(/\r?\n/)[0]
      .trim();
    if (fromPath) return fromPath;
  } catch {}

  const localInstall = path.join(
    process.env.LOCALAPPDATA || '',
    'Programs',
    'Ollama',
    'ollama.exe',
  );
  return fs.existsSync(localInstall) ? localInstall : null;
}

function locateMySql() {
  const mysqlRoot = path.join(process.env.LARAGON_ROOT || 'C:\\laragon', 'bin', 'mysql');
  if (!fs.existsSync(mysqlRoot)) return null;

  const candidates = fs
    .readdirSync(mysqlRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(mysqlRoot, entry.name))
    .map((directory) => ({
      server: path.join(directory, 'bin', 'mysqld.exe'),
      client: path.join(directory, 'bin', 'mysql.exe'),
      config: path.join(directory, 'my.ini'),
    }))
    .filter(
      (candidate) =>
        fs.existsSync(candidate.server) &&
        fs.existsSync(candidate.client) &&
        fs.existsSync(candidate.config),
    );
  return candidates.sort((left, right) => left.server.localeCompare(right.server)).at(-1) || null;
}

async function waitForPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isListening(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function startMySql() {
  const mysql = locateMySql();
  if (!mysql) {
    console.warn('[MySQL] No se encontró MySQL de Laragon. Inícialo manualmente para usar el historial.');
    return;
  }

  if (await isListening(3306)) {
    console.log('[MySQL] Servicio disponible en el puerto 3306.');
  } else {
    const config = fs.readFileSync(mysql.config, 'utf8');
    const match = config.match(/^\s*datadir\s*=\s*(.+?)\s*$/im);
    const dataDir = match?.[1].trim().replace(/^["']|["']$/g, '').replace(/\//g, path.sep);
    if (!dataDir || !fs.existsSync(path.join(dataDir, 'mysql')) || !fs.existsSync(path.join(dataDir, 'ibdata1'))) {
      console.error(`[MySQL] El directorio de datos no está inicializado: ${dataDir || 'sin configurar'}.`);
      return;
    }

    startProcess('MySQL', mysql.server, [`--defaults-file=${mysql.config}`, '--console']);
    if (!(await waitForPort(3306, 20000))) {
      console.error('[MySQL] No respondió en el puerto 3306; revisa el mensaje del servidor.');
      return;
    }
    console.log('[MySQL] Servidor iniciado en el puerto 3306.');
  }

  const schema = path.join(backendRoot, 'database', 'bioscan_hospitalario.sql');
  try {
    execFileSync(
      mysql.client,
      ['--protocol=tcp', '-h', '127.0.0.1', '-P', '3306', '-u', process.env.BIOSCAN_DB_USER || 'root'],
      {
        input: fs.readFileSync(schema),
        timeout: 15000,
        env: {
          ...process.env,
          MYSQL_PWD: process.env.BIOSCAN_DB_PASSWORD || '',
        },
        stdio: ['pipe', 'pipe', 'inherit'],
      },
    );
    console.log('[MySQL] Esquema bioscan_hospitalario verificado.');
  } catch (error) {
    console.error(`[MySQL] No se pudo verificar el esquema: ${error.message}`);
  }
}

function startProcess(label, executable, args, options = {}) {
  const child = spawn(executable, args, {
    cwd: options.cwd || projectRoot,
    env: options.env || process.env,
    stdio: 'inherit',
    windowsHide: true,
  });
  children.add(child);
  child.once('error', (error) => {
    console.error(`[${label}] No se pudo iniciar: ${error.message}`);
    shutdown(1);
  });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`[${label}] El proceso terminó (código ${code ?? signal ?? 'desconocido'}).`);
      shutdown(code && code !== 0 ? code : 1);
    }
  });
  return child;
}

async function startOllama() {
  const current = await getJson('http://127.0.0.1:11434/api/tags');
  if (current) {
    const available = (current.models || []).map((model) => model.name || model.model);
    console.log(`[Ollama] Servicio disponible: ${available.join(', ') || 'sin modelos'}`);
    if (!available.some((name) => name && name.startsWith('gemma3'))) {
      console.warn('[Ollama] No aparece Gemma 3; revisa que el servidor use los modelos del proyecto.');
    }
    return;
  }

  const executable = locateOllama();
  if (!executable) {
    console.error('[Ollama] No se encontró ollama.exe. Instala Ollama para habilitar el chat local.');
    return;
  }
  if (!fs.existsSync(path.join(ollamaModels, 'manifests'))) {
    console.error(`[Ollama] No se encontró el modelo local en ${ollamaModels}.`);
    return;
  }

  const env = {
    ...process.env,
    OLLAMA_MODELS: ollamaModels,
    OLLAMA_HOST: '127.0.0.1:11434',
  };
  startProcess('Ollama', executable, ['serve'], { env });
  console.log('[Ollama] Iniciando el modelo local incluido (puede tardar unos segundos).');
}

async function startApi() {
  const pythonScript = path.join(yoloRoot, 'app.py');
  if (!fs.existsSync(pythonScript)) {
    console.error(`[YOLO] No se encontró ${pythonScript}.`);
  } else if (await isListening(5000)) {
    console.log('[YOLO] Ya hay un servicio escuchando en el puerto 5000.');
  } else {
    const localPython = path.join(projectRoot, '.venv', 'Scripts', 'python.exe');
    const python =
      process.env.BIOSCAN_PYTHON ||
      process.env.PYTHON ||
      (fs.existsSync(localPython) ? localPython : 'python');
    startProcess('YOLO / chatbot', python, [pythonScript], {
      cwd: yoloRoot,
      env: {
        ...process.env,
        BIOSCAN_CONTEXT_URL: 'http://127.0.0.1:8000/api/contexto-chat.php',
        BIOSCAN_CONTEXT_TOKEN: contextToken,
      },
    });
    console.log('[YOLO] Iniciando API, modelos y chatbot en http://localhost:5000.');
  }

  const php = locatePhp();
  if (!php) {
    console.error('[PHP] No se encontró PHP. Instálalo o configura BIOSCAN_PHP_BINARY.');
  } else if (await isListening(8000)) {
    console.log('[PHP] Ya hay un servicio escuchando en el puerto 8000.');
  } else {
    startProcess('PHP', php, [
      '-S',
      '0.0.0.0:8000',
      '-t',
      backendRoot,
      path.join(backendRoot, 'router.php'),
    ], {
      cwd: backendRoot,
      env: {
        ...process.env,
        BIOSCAN_CONTEXT_TOKEN: contextToken,
      },
    });
    console.log('[PHP] Iniciando API y panel para la red local en el puerto 8000.');
  }

  await startMySql();
  if (php) {
    const migration = path.join(backendRoot, 'scripts', 'migrate.php');
    try {
      execFileSync(php, [migration], {
        cwd: backendRoot,
        timeout: 15000,
        env: {
          ...process.env,
          BIOSCAN_CONTEXT_TOKEN: contextToken,
        },
        stdio: 'inherit',
      });
    } catch (error) {
      console.error(`[MySQL] No se pudieron aplicar las migraciones: ${error.message}`);
    }
  }
  await startOllama();
}

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
  const timer = setTimeout(() => process.exit(code), 1500);
  timer.unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  loadLocalEnvironment();
  ensureSensorToken();
  await startApi();
  if (process.argv.includes('--full')) {
    const angularCli = path.join(projectRoot, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
    if (!fs.existsSync(angularCli)) {
      console.error('[Angular] No se encontraron dependencias. Ejecuta npm install.');
      shutdown(1);
      return;
    }
    startProcess('Angular', process.execPath, [
      angularCli,
      'serve',
      '--host',
      '127.0.0.1',
    ]);
  }
}

main().catch((error) => {
  console.error(`[Inicio] ${error.message}`);
  shutdown(1);
});
