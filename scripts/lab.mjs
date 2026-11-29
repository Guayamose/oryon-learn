#!/usr/bin/env node
// Arranca el laboratorio local: un servidor Jupyter en 127.0.0.1 con el entorno .venv (PyTorch + CUDA)
// al que se conectan las celdas runtime=local de las lecciones.
//
// Seguridad: escucha solo en 127.0.0.1, exige token (generado una vez y guardado en .lab/token, fuera de git)
// y solo acepta peticiones del origen de la app (localhost:4321).
//
// Uso: npm run lab        (después abre el enlace de conexión que se imprime, una sola vez por navegador)

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LAB_DIR = join(ROOT, '.lab');
const TOKEN_FILE = join(LAB_DIR, 'token');
const PORT = Number(process.env.ATLAS_LAB_PORT ?? 8888);
const APP_ORIGINS = (process.env.ATLAS_APP_ORIGINS ?? 'http://localhost:4321,http://127.0.0.1:4321').split(',');

const python = process.platform === 'win32' ? join(ROOT, '.venv', 'Scripts', 'python.exe') : join(ROOT, '.venv', 'bin', 'python');
if (!existsSync(python)) {
  console.error('No existe el entorno .venv. Créalo con: uv venv .venv && uv pip install -r labs/requirements.txt');
  process.exit(1);
}

mkdirSync(LAB_DIR, { recursive: true });
let token = existsSync(TOKEN_FILE) ? readFileSync(TOKEN_FILE, 'utf8').trim() : '';
if (!token) {
  token = randomBytes(24).toString('hex');
  writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
}

const workdir = join(ROOT, 'labs');
mkdirSync(workdir, { recursive: true });

const originPattern = APP_ORIGINS.map((o) => o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const args = [
  '-m',
  'jupyter_server',
  '--ServerApp.ip=127.0.0.1',
  `--ServerApp.port=${PORT}`,
  '--ServerApp.port_retries=0',
  '--ServerApp.open_browser=False',
  `--IdentityProvider.token=${token}`,
  `--ServerApp.allow_origin_pat=^(${originPattern})$`,
  '--ServerApp.allow_credentials=False',
  `--ServerApp.root_dir=${workdir}`,
  '--ServerApp.disable_check_xsrf=True',
  '--MappingKernelManager.cull_idle_timeout=3600',
  '--MappingKernelManager.cull_interval=300',
];

const connectUrl = `${APP_ORIGINS[0]}/laboratorio/#lab=${encodeURIComponent(`http://127.0.0.1:${PORT}`)}&token=${token}`;

console.log('\n  Oryon Learn · laboratorio local');
console.log(`  Python: ${python}`);
console.log(`  Servidor Jupyter en http://127.0.0.1:${PORT} (solo local, con token)`);
console.log('\n  Para conectar este navegador (solo hace falta una vez), abre:');
console.log(`\n    ${connectUrl}\n`);

const child = spawn(python, args, { stdio: ['ignore', 'inherit', 'inherit'], cwd: workdir });
child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
