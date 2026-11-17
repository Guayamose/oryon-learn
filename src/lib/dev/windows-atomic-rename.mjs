// Recuperación acotada del EPERM de MoveFileEx al guardar el almacén de desarrollo de Astro.
import { promises as fs, rename as callbackRename } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const execute = promisify(execFile);
const installed = Symbol.for('oryon.dev.windows-atomic-rename-v4');

export function installWindowsAtomicRename(root = process.cwd(), nativeRename = promisify(callbackRename)) {
  if (process.platform !== 'win32' || fs[installed]) return;
  const destination = resolve(root, '.astro/data-store.json').toLowerCase();
  const original = nativeRename;
  fs.rename = async function (from, to) {
    try { return await original.call(this, from, to); }
    catch (error) {
      // No cambia renombres ajenos ni oculta archivos ausentes o permisos distintos.
      const asPath = value => value instanceof URL ? fileURLToPath(value) : typeof value === 'string' ? value : null;
      const targetPath = asPath(to), sourcePath = asPath(from);
      const target = targetPath ? resolve(targetPath).toLowerCase() : '';
      const source = sourcePath ? resolve(sourcePath).toLowerCase() : '';
      if (error.code !== 'EPERM' || target !== destination || source !== destination + '.tmp') throw error;
      await execute('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
        '$ErrorActionPreference = "Stop"\n[System.IO.File]::Replace($env:ORYON_ATOMIC_FROM, $env:ORYON_ATOMIC_TO, [NullString]::Value)'], {
        windowsHide: true,
        env: { ...process.env, ORYON_ATOMIC_FROM: sourcePath, ORYON_ATOMIC_TO: targetPath },
      });
      // Registro de recuperación real; nunca se copia el contenido ni se trunca el destino.
      await fs.appendFile(join(root, '.reports/dev-atomic-rename.log'), JSON.stringify({ at: new Date().toISOString(), recovered: 'EPERM', target: targetPath }) + '\n', 'utf8').catch(() => {});
    }
  };
  Object.defineProperty(fs, installed, { value: true });
}
