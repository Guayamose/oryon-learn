// Dependencias adicionales de los laboratorios, precargadas sin acceso a PyPI desde una celda.
import { readFile, writeFile, rename, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXTRAS = [{
  name: 'scikit-fem', version: '12.0.2', imports: ['skfem'], depends: ['numpy', 'scipy'],
  file_name: 'scikit_fem-12.0.2-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/5b/13/d46cf943bd1b04b1b010094eb08493d6660c99c49652fa46cf7c3bf36ab5/scikit_fem-12.0.2-py3-none-any.whl',
  sha256: '34cd891f80072c0c1eb759a2371e82f0eeec91ff7c08acab96d27b6edbbe1b05',
}, {
  name: 'pyamg', version: '5.4.1', imports: ['pyamg'], depends: ['numpy', 'scipy'],
  file_name: 'pyamg-5.4.1-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
  local_path: 'vendor/pyodide/pyamg-5.4.1-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
  local_license: 'vendor/pyodide/pyamg-LICENSE.txt',
  sha256: '879e4aac1d7e20810f149a37f425a4fb201a40a44607d3cf43e3fff73b02c5f1',
}, {
  name: 'numpoly', version: '1.3.9+oryon1', imports: ['numpoly'], depends: ['numpy', 'setuptools', 'importlib-metadata'],
  file_name: 'numpoly-1.3.9+oryon1-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
  local_path: 'vendor/pyodide/numpoly-1.3.9+oryon1-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
  local_license: 'vendor/pyodide/numpoly-LICENSE.txt',
  sha256: 'c04340619d1ebd8ed87828a49084c9f58d62bfbdedb9dccaca755d98b954bd44',
}, {
  name: 'chaospy', version: '4.3.21', imports: ['chaospy'], depends: ['numpy', 'scipy', 'numpoly', 'setuptools'],
  file_name: 'chaospy-4.3.21-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/b6/85/7c5aaf5b00e8240fda374828c74ea5eb9e7819edb0472838625b026bcc70/chaospy-4.3.21-py3-none-any.whl',
  sha256: 'd68b7c54d316df7d9b6354489741043e8085a651696c227e785119b0ebaaf8a1',
}, {
  name: 'salib', version: '1.6.0', imports: ['SALib'], depends: ['numpy', 'scipy', 'pandas', 'matplotlib', 'multiprocess'],
  file_name: 'salib-1.6.0-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/10/d9/1d2e123d88c388956c3ffd09de804043f3ec77a84e425e6b620d0c3f080b/salib-1.6.0-py3-none-any.whl',
  sha256: '4bb4f03651543fd883c849e73595bca1e8b5e5e0b6562f6902262ef9bde615df',
}, {
  name: 'multiprocess', version: '0.70.19', imports: ['multiprocess'], depends: ['dill'],
  file_name: 'multiprocess-0.70.19-py314-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/a0/61/af9115673a5870fd885247e2f1b68c4f1197737da315b520a91c757a861a/multiprocess-0.70.19-py314-none-any.whl',
  sha256: 'e8cc7fbdff15c0613f0a1f1f8744bef961b0a164c0ca29bdff53e9d2d93c5e5f',
}, {
  name: 'dill', version: '0.4.1', imports: ['dill'], depends: [],
  file_name: 'dill-0.4.1-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/1e/77/dc8c558f7593132cf8fefec57c4f60c83b16941c574ac5f619abb3ae7933/dill-0.4.1-py3-none-any.whl',
  sha256: '1e1ce33e978ae97fcfcff5638477032b801c46c7c65cf717f95fbc2248f79a9d',
}, {
  name: 'pysindy', version: '2.1.0', imports: ['pysindy'], depends: ['numpy', 'scipy', 'scikit-learn', 'typing-extensions', 'derivative'],
  file_name: 'pysindy-2.1.0-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/c7/8d/46455f0b58eba0044edb48c6bd495455c1d6f1872a701e5a4fb94f93618d/pysindy-2.1.0-py3-none-any.whl',
  sha256: 'b75c1bc760b728eac52a42ee3e3dd97454175e49df29124740ea7dee43a8be39',
}, {
  name: 'derivative', version: '0.6.3', imports: ['derivative'], depends: ['numpy', 'scipy', 'scikit-learn', 'importlib-metadata'],
  file_name: 'derivative-0.6.3-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/cd/3a/6a615fa5a1fb1e11f0ad41febedea907a2f20a310f7a9fc5b3a16639c2ad/derivative-0.6.3-py3-none-any.whl',
  sha256: 'e121926a21e13a5ab1db07e10e26a5e805494a1255eac032c2fba309547e64c9',
}, {
  name: 'importlib-metadata', version: '8.7.1', imports: ['importlib_metadata'], depends: ['zipp'],
  file_name: 'importlib_metadata-8.7.1-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/fa/5e/f8e9a1d23b9c20a551a8a02ea3637b4642e22c2626e3a13a9a29cdea99eb/importlib_metadata-8.7.1-py3-none-any.whl',
  sha256: '5a1f80bf1daa489495071efbb095d75a634cf28a8bc299581244063b53176151',
}, {
  name: 'zipp', version: '3.23.0', imports: ['zipp'], depends: [],
  file_name: 'zipp-3.23.0-py3-none-any.whl',
  url: 'https://files.pythonhosted.org/packages/2e/54/647ade08bf0db230bfea292f893923872fd20be6ac6f53b2b936ba839d75/zipp-3.23.0-py3-none-any.whl',
  sha256: '071652d6115ed432f5ce1d34c336c0adfd6a884660d1e9712a256d3d3bd4b14e',
}];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function replaceFile(target, bytes) {
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, bytes);
  for (let attempt = 0; ; attempt++) {
    try { await rename(temp, target); return; }
    catch (error) {
      if (!['EPERM', 'EBUSY'].includes(error.code)) throw error;
      if (attempt === 9) {
        if (process.platform !== 'win32') throw error;
        // ReplaceFile conserva el reemplazo atómico en Windows cuando MoveFileEx
        // no puede sustituir el destino. Las rutas se pasan como datos del entorno.
        execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '$ErrorActionPreference = "Stop"\n[System.IO.File]::Replace($env:ORYON_PYODIDE_TEMP, $env:ORYON_PYODIDE_TARGET, [NullString]::Value)'], {
          windowsHide: true,
          env: { ...process.env, ORYON_PYODIDE_TEMP: temp, ORYON_PYODIDE_TARGET: target },
          stdio: 'pipe',
        });
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
}

export async function ensurePyodideExtras(target = join(ROOT, 'public', 'pyodide')) {
  const lockPath = join(target, 'pyodide-lock.json');
  await access(lockPath);
  const original = await readFile(lockPath, 'utf8');
  const lock = JSON.parse(original);
  for (const extra of EXTRAS) {
    const wheel = join(target, extra.file_name);
    let valid = false;
    try { valid = hash(await readFile(wheel)) === extra.sha256; } catch {}
    if (!valid) {
      let bytes;
      if (extra.local_path) bytes = await readFile(join(ROOT, extra.local_path));
      else {
        const response = await fetch(extra.url);
        if (!response.ok) throw new Error(`${extra.name}: HTTP ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
      }
      if (hash(bytes) !== extra.sha256) throw new Error(`${extra.name}: SHA256 incorrecto`);
      await replaceFile(wheel, bytes);
    }
    if (extra.local_license) {
      const license = await readFile(join(ROOT, extra.local_license));
      const destination = join(target, basename(extra.local_license));
      let same = false;
      try { same = hash(await readFile(destination)) === hash(license); } catch {}
      if (!same) await replaceFile(destination, license);
    }
    const { url, local_path, local_license, ...entry } = extra;
    lock.packages[extra.name] = { ...entry, install_dir: 'site', package_type: 'package', tool: {}, unvendored_tests: false };
  }
  const updated = JSON.stringify(lock);
  if (JSON.stringify(JSON.parse(original)) !== updated) await replaceFile(lockPath, updated);
  console.log(`Pyodide: ${EXTRAS.map(x => `${x.name} ${x.version}`).join(', ')} disponibles localmente.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await ensurePyodideExtras();
