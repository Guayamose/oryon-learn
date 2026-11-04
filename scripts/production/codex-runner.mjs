#!/usr/bin/env node
// Mantiene vivas varias sesiones de Codex en modo desatendido (codex exec), una por nombre de agente.
//
//   node scripts/production/codex-runner.mjs                     codex, codex2, codex3, codex4 y codex5
//   node scripts/production/codex-runner.mjs codex codex2        solo esas
//
// Cada sesión trabaja lecciones de sus módulos siguiendo docs/CODEX.md. Si Codex termina el turno (porque se cansa,
// por un error o por su límite de uso), el bucle la vuelve a lanzar: si duró poco, espera antes de reintentar (5, 10,
// 20... hasta 60 minutos). Cada relanzamiento vuelve a leer docs/CODEX.md, así que los cambios de reglas llegan solos.
// Una sesión para cuando next-batch ya no le da lecciones (todo el temario repartido y terminado).
// También arranca el servidor de desarrollo si no responde. Registro en .reports/codex/runner/.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, appendFileSync, readdirSync, openSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { get } from 'node:http';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['codex', 'codex2', 'codex3', 'codex4', 'codex5'];
const LOGDIR = join(ROOT, '.reports', 'codex', 'runner');
mkdirSync(LOGDIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (name, msg) => {
  const line = `[${new Date().toLocaleString('es-ES')}] ${name}: ${msg}`;
  appendFileSync(join(LOGDIR, 'runner.log'), `${line}\n`);
  console.log(line);
};

/** codex.exe de la extensión de VS Code más reciente (o CODEX_BIN). */
function findCodex() {
  if (process.env.CODEX_BIN && existsSync(process.env.CODEX_BIN)) return process.env.CODEX_BIN;
  const ext = join(homedir(), '.vscode', 'extensions');
  const dirs = existsSync(ext) ? readdirSync(ext).filter((d) => d.startsWith('openai.chatgpt-')).sort().reverse() : [];
  for (const d of dirs) {
    const p = join(ext, d, 'bin', 'windows-x86_64', 'codex.exe');
    if (existsSync(p)) return p;
  }
  throw new Error('No encuentro codex.exe: define CODEX_BIN con su ruta');
}
const CODEX = findCodex();

/** Siguiente lección de ese agente sin reservar nada (null: no le queda trabajo; undefined: no se pudo saber). */
function nextLesson(name) {
  const r = spawnSync(process.execPath, ['scripts/production/next-batch.mjs', '--agent', name, '--size', '1', '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
  try {
    return JSON.parse(r.stdout).lessons[0] ?? null;
  } catch {
    return undefined;
  }
}

const serverUp = () =>
  new Promise((resolve) => {
    const req = get('http://localhost:4321/', { agent: false, timeout: 20000 }, (r) => {
      r.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });

let starting = null;
async function ensureServer() {
  if (await serverUp()) return;
  starting ??= (async () => {
    log('servidor', 'no responde: arranco npx astro dev --port 4321');
    const out = openSync(join(ROOT, '.reports', 'dev-runner.log'), 'a');
    const p = spawn('npx', ['astro', 'dev', '--port', '4321'], { cwd: ROOT, stdio: ['ignore', out, out], shell: true, detached: true });
    p.unref();
    for (let i = 0; i < 60 && !(await serverUp()); i++) await sleep(5000);
    log('servidor', (await serverUp()) ? 'listo' : 'sigue sin responder tras 5 minutos');
  })();
  await starting;
  starting = null;
}

const prompt = (name) =>
  `Eres la sesión ${name}. Lee docs/CODEX.md entero y síguelo al pie de la letra, usando siempre --agent ${name} en lugar de --agent codex en todos los comandos. ` +
  'Tu fase de revisión es la única que tendrá cada lección: presta especial atención a la sección «Listón», a la regla de no inventar datos, a los pasos obligatorios del revisor y a las reglas para compartir la GPU. ' +
  'Si la lección que te devuelve next-batch ya tiene ficheros, continúa desde ellos. Trabaja lecciones una tras otra y no termines el turno mientras next-batch te devuelva lecciones: no te detengas a resumir ni a pedir confirmación entre lecciones.';

async function runAgent(name) {
  let quickFails = 0;
  for (;;) {
    const next = nextLesson(name);
    if (next === null) {
      log(name, 'no le quedan lecciones: termina');
      return;
    }
    await ensureServer();
    log(name, `lanzo codex exec (siguiente lección: ${next?.id ?? 'desconocida'})`);
    const out = openSync(join(LOGDIR, `${name}.out.log`), 'a');
    const t0 = Date.now();
    const code = await new Promise((resolve) => {
      const p = spawn(CODEX, ['exec', '-C', ROOT, prompt(name)], { cwd: ROOT, stdio: ['ignore', out, out] });
      p.on('exit', (c) => resolve(c));
      p.on('error', (e) => {
        log(name, `no se pudo lanzar: ${e.message}`);
        resolve(-1);
      });
    });
    const mins = (Date.now() - t0) / 60000;
    log(name, `codex exec terminó (código ${code}, ${mins.toFixed(1)} min)`);
    // si acaba enseguida, casi siempre es un límite de uso o un error: espera cada vez más antes de reintentar
    if (mins < 3) {
      quickFails++;
      const wait = Math.min(60, 5 * 2 ** (quickFails - 1));
      log(name, `terminó muy rápido: espero ${wait} min antes de reintentar`);
      await sleep(wait * 60000);
    } else quickFails = 0;
  }
}

log('runner', `arranco ${names.join(', ')} con ${CODEX}`);
// arranques escalonados: si dos sesiones reservan módulo a la vez, no eligen el mismo
await Promise.all(names.map((n, i) => sleep(i * 45000).then(() => runAgent(n))));
log('runner', 'todas las sesiones han terminado');
