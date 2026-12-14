const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const readline = require('node:readline');

const projectRoot = path.resolve(__dirname, '..');
const phpScript = path.join(projectRoot, 'backend', 'scripts', 'create-admin.php');
const migrationScript = path.join(projectRoot, 'backend', 'scripts', 'migrate.php');

function findPhp() {
  if (process.env.BIOSCAN_PHP_BINARY && fs.existsSync(process.env.BIOSCAN_PHP_BINARY)) {
    return process.env.BIOSCAN_PHP_BINARY;
  }
  try {
    const fromPath = spawnSync('where.exe', ['php'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const php = fromPath.stdout?.split(/\r?\n/)[0]?.trim();
    if (php) return php;
  } catch {}

  const root = path.join(process.env.LARAGON_ROOT || 'C:\\laragon', 'bin', 'php');
  if (!fs.existsSync(root)) return null;
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name, 'php.exe'))
    .filter((candidate) => fs.existsSync(candidate))
    .sort()
    .at(-1) || null;
}

function ask(prompt) {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => terminal.question(prompt, (answer) => {
    terminal.close();
    resolve(answer.trim());
  }));
}

function askSecret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Ejecuta este comando desde una ventana interactiva de Command Prompt.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';
    process.stdout.write(prompt);
    process.stdin.setEncoding('utf8');
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Operación cancelada.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (character >= ' ' && character !== '\u007f') {
          value += character;
          process.stdout.write('*');
        }
      }
    };
    const cleanup = () => {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    process.stdin.on('data', onData);
  });
}

function runPhp(php, script, env) {
  const result = spawnSync(php, [script], { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status || 1;
}

async function main() {
  const php = findPhp();
  if (!php) throw new Error('No se encontró PHP. Configura BIOSCAN_PHP_BINARY o instala Laragon.');

  const nombre = await ask('Nombre del administrador: ');
  const correo = await ask('Correo del administrador: ');
  const password = await askSecret('Contraseña (mínimo 12 caracteres): ');
  const confirmation = await askSecret('Repite la contraseña: ');
  if (password !== confirmation) throw new Error('Las contraseñas no coinciden.');
  if (password.length < 12 || password.length > 200) {
    throw new Error('La contraseña debe tener entre 12 y 200 caracteres.');
  }

  runPhp(php, migrationScript, process.env);
  if (process.exitCode) return;
  runPhp(php, phpScript, {
    ...process.env,
    BIOSCAN_ADMIN_NAME: nombre,
    BIOSCAN_ADMIN_EMAIL: correo,
    BIOSCAN_ADMIN_PASSWORD: password,
  });
}

main().catch((error) => {
  console.error(`No se pudo crear el administrador: ${error.message}`);
  process.exitCode = 1;
});
