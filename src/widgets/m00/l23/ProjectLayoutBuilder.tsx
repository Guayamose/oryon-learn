import { useMemo, useState, type DragEvent } from 'react';
import { Widget, Toggle, Button, Readout, Callout, RichText } from '@/widgets/kit';
import { num, px, useNarrow } from './lib';

/*
  Interactivo 2 de m00-l23: ordenar un proyecto desordenado.
  Pregunta: ¿dónde va cada fichero de un proyecto de investigación y qué no debe entrar nunca en git?
  El lector coloca los 21 ficheros de una carpeta caótica (notebooks con funciones copiadas, datos, checkpoints, scripts
  sueltos, figuras, un .env con una clave) en una estructura con src layout. Se puede arrastrar (escritorio) o pulsar
  el fichero y después la carpeta (móvil). La herramienta comprueba en vivo: cuántos megas acabarían en el repositorio,
  las salidas de notebook versionadas, la función duplicada y divergente entre dos notebooks, la importación circular
  dentro del paquete y la ruta absoluta del script de entrenamiento, con una acción de arreglo para cada problema.
  Debajo genera el árbol resultante y el .gitignore que lo hace cumplir.
*/

type DestId = 'root' | 'src' | 'scripts' | 'configs' | 'notebooks' | 'tests' | 'docs' | 'figures' | 'raw' | 'processed' | 'runs' | 'trash';

interface Dest {
  id: DestId;
  path: string;
  tracked: boolean;
  note: string;
}

const DESTS: Dest[] = [
  { id: 'root', path: './', tracked: true, note: 'descripción del proyecto y del entorno' },
  { id: 'src', path: 'src/atlas_lab/', tracked: true, note: 'el paquete: código con tests' },
  { id: 'scripts', path: 'scripts/', tracked: true, note: 'puntos de entrada finos' },
  { id: 'configs', path: 'configs/', tracked: true, note: 'configuraciones de experimentos' },
  { id: 'notebooks', path: 'notebooks/', tracked: true, note: 'exploración, sin salidas' },
  { id: 'tests', path: 'tests/', tracked: true, note: 'pytest' },
  { id: 'docs', path: 'docs/', tracked: true, note: 'cuaderno y decisiones' },
  { id: 'figures', path: 'reports/figures/', tracked: true, note: 'figuras del informe' },
  { id: 'raw', path: 'data/raw/', tracked: false, note: 'inmutable, con manifiesto' },
  { id: 'processed', path: 'data/processed/', tracked: false, note: 'regenerable' },
  { id: 'runs', path: 'runs/', tracked: false, note: 'una carpeta por ejecución' },
  { id: 'trash', path: 'Eliminar', tracked: false, note: 'git ya guarda lo antiguo' },
];
const DEST = Object.fromEntries(DESTS.map((d) => [d.id, d])) as Record<DestId, Dest>;

interface FileSpec {
  id: string;
  name: string;
  bytes: number;
  what: string;
  ok: DestId[];
  why: string;
  /** ignorado por nombre, esté donde esté (.env, __pycache__) */
  alwaysIgnored?: boolean;
  notebook?: boolean;
}

const MB = 1e6;
const KB = 1e3;

const FILES: FileSpec[] = [
  { id: 'nb1', name: 'exploracion.ipynb', bytes: 2.4 * MB, notebook: true, what: 'Notebook de exploración: 41 celdas, figuras incrustadas y una copia de cargar_datos().', ok: ['notebooks'], why: 'Exploración: va a notebooks/ y se versiona sin salidas. Su lógica reutilizable debe vivir en el paquete.' },
  { id: 'nb2', name: 'ablacion_lr.ipynb', bytes: 3.1 * MB, notebook: true, what: 'Barrido de la tasa de aprendizaje, con otra copia de cargar_datos() que ya no coincide con la primera.', ok: ['notebooks'], why: 'También es exploración. Cuando el barrido sea un resultado, se convierte en script más configuración.' },
  { id: 'utils', name: 'utils.py', bytes: 6 * KB, what: 'normalizar(), contar_parametros(modelo) y otras utilidades.', ok: ['src'], why: 'Código importado por scripts y notebooks: módulo del paquete, con tests.' },
  { id: 'modelo', name: 'modelo.py', bytes: 9 * KB, what: 'La clase Modelo. Importa normalizar() de utils.', ok: ['src'], why: 'Es el núcleo del proyecto: va al paquete.' },
  { id: 'train', name: 'entrenar.py', bytes: 4 * KB, what: 'Script de entrenamiento. Lee C:/Users/rafa/Desktop/datos/precios.parquet.', ok: ['scripts'], why: 'Punto de entrada: lee la configuración, llama al paquete y escribe en runs/. Debe ser fino.' },
  { id: 'trainold', name: 'entrenar_viejo.py', bytes: 4 * KB, what: 'La versión de entrenar.py de hace dos meses, «por si acaso».', ok: ['trash'], why: 'git ya guarda esa versión: git log -- scripts/entrenar.py. Las copias con sufijo se pudren.' },
  { id: 'eval', name: 'evaluar.py', bytes: 3 * KB, what: 'Carga un checkpoint y calcula las métricas de validación.', ok: ['scripts'], why: 'Otro punto de entrada. Es el que llamará el script de git bisect run.' },
  { id: 'test', name: 'test_modelo.py', bytes: 2 * KB, what: 'Tests de formas y de un paso de entrenamiento.', ok: ['tests'], why: 'tests/ fuera del paquete, para que prueben el paquete instalado.' },
  { id: 'cfgbase', name: 'base.yaml', bytes: 1 * KB, what: 'Hiperparámetros por defecto.', ok: ['configs'], why: 'Configuración declarativa: pequeña, legible y versionada.' },
  { id: 'cfglr', name: 'lr3e-4.yaml', bytes: 0.4 * KB, what: 'Sobrescribe la tasa de aprendizaje de base.yaml.', ok: ['configs'], why: 'Las variantes de un experimento son configuraciones, no copias del script.' },
  { id: 'raw', name: 'precios_2019_2024.parquet', bytes: 340 * MB, what: 'Los datos originales, descargados una vez.', ok: ['raw'], why: 'Datos crudos: inmutables, fuera de git, con su suma SHA-256 en un manifiesto versionado.' },
  { id: 'feat', name: 'features.parquet', bytes: 95 * MB, what: 'Características calculadas a partir de los precios.', ok: ['processed'], why: 'Derivado: se regenera con un script. Fuera de git.' },
  { id: 'ckpt', name: 'ckpt_epoca50.pt', bytes: 180 * MB, what: 'Checkpoint de la mejor ejecución.', ok: ['runs'], why: 'Artefacto de una ejecución: en su carpeta de runs/, junto a su configuración y su commit.' },
  { id: 'wandb', name: 'wandb/', bytes: 1200 * MB, what: 'Registros locales del seguimiento de experimentos.', ok: ['runs'], why: 'Salida de ejecuciones: nunca al repositorio.' },
  { id: 'fig', name: 'fig3_final_DEFINITIVA.png', bytes: 0.3 * MB, what: 'La figura 3 del borrador. Nadie recuerda qué la generó.', ok: ['figures'], why: 'Figura del informe, generada por un script versionado a partir de una ejecución identificada.' },
  { id: 'notes', name: 'notas.txt', bytes: 12 * KB, what: 'Notas sueltas: «lr 3e-4 parece mejor??».', ok: ['docs'], why: 'El germen del cuaderno de laboratorio: docs/cuaderno.md, fechado y enlazado a commits.' },
  { id: 'env', name: '.env', bytes: 0.1 * KB, alwaysIgnored: true, what: 'WANDB_API_KEY=... y la ruta de los datos en esta máquina.', ok: ['root'], why: 'Se queda en la raíz, pero ignorado: contiene una clave. Se versiona un .env.example sin secretos.' },
  { id: 'pyproject', name: 'pyproject.toml', bytes: 2 * KB, what: 'Declaración del paquete, dependencias y configuración de herramientas.', ok: ['root'], why: 'En la raíz: define el paquete instalable.' },
  { id: 'lock', name: 'uv.lock', bytes: 310 * KB, what: 'Resolución exacta de dependencias con hashes.', ok: ['root'], why: 'Se versiona: es lo que hace reproducible el entorno.' },
  { id: 'readme', name: 'README.md', bytes: 3 * KB, what: 'Cómo instalar y reproducir los resultados.', ok: ['root'], why: 'En la raíz: lo primero que lee quien clona.' },
  { id: 'pyc', name: '__pycache__/', bytes: 0.4 * MB, alwaysIgnored: true, what: 'Bytecode compilado por el intérprete.', ok: ['trash'], why: 'Se regenera solo: se borra y se ignora.' },
];
const FILE = Object.fromEntries(FILES.map((f) => [f.id, f])) as Record<string, FileSpec>;
const DEST_EN: Record<DestId, string> = { root: 'project and environment description', src: 'the package: tested code', scripts: 'thin entry points', configs: 'experiment configurations', notebooks: 'exploration, without outputs', tests: 'pytest', docs: 'notebook and decisions', figures: 'report figures', raw: 'immutable, with manifest', processed: 'regenerable', runs: 'one folder per run', trash: 'git already stores old versions' };
const FILE_EN: Record<string, [string, string]> = {
  nb1: ['Exploration notebook: 41 cells, embedded figures and a copy of cargar_datos().', 'Exploration belongs in notebooks/, versioned without outputs. Reusable logic belongs in the package.'],
  nb2: ['Learning-rate sweep, with a second copy of cargar_datos() that already differs from the first.', 'Also exploration. Once the sweep is a result, turn it into a script plus configuration.'],
  utils: ['normalizar(), contar_parametros(modelo) and other utilities.', 'Code imported by scripts and notebooks: a tested package module.'],
  modelo: ['The Modelo class. Imports normalizar() from utils.', 'The project core belongs in the package.'],
  train: ['Training script. Reads C:/Users/rafa/Desktop/datos/precios.parquet.', 'Entry point: read configuration, call the package and write to runs/. Keep it thin.'],
  trainold: ['The version of entrenar.py from two months ago, kept just in case.', 'git already stores that version: git log -- scripts/entrenar.py. Suffixed copies decay.'],
  eval: ['Loads a checkpoint and computes validation metrics.', 'Another entry point, called by git bisect run.'],
  test: ['Shape tests and one training-step test.', 'tests/ sits outside the package so it tests the installed package.'],
  cfgbase: ['Default hyperparameters.', 'Declarative configuration: small, readable and versioned.'],
  cfglr: ['Overrides the learning rate in base.yaml.', 'Experiment variants are configurations, not copies of the script.'],
  raw: ['Original data, downloaded once.', 'Raw data: immutable, outside git, with SHA-256 in a versioned manifest.'],
  feat: ['Features computed from prices.', 'A derived artifact regenerated by script. Keep it out of git.'],
  ckpt: ['Best run’s checkpoint.', 'Run artifact: in its runs/ folder alongside configuration and commit.'],
  wandb: ['Local experiment-tracking logs.', 'Run output: never in the repository.'],
  fig: ['Figure 3 from the draft. Nobody remembers what generated it.', 'Report figure generated by a versioned script from an identified run.'],
  notes: ['Loose notes: “lr 3e-4 seems better??”.', 'The start of a lab notebook: docs/cuaderno.md, dated and linked to commits.'],
  env: ['WANDB_API_KEY=... and this machine’s data path.', 'Keep at root but ignored: it contains a key. Version an .env.example without secrets.'],
  pyproject: ['Package declaration, dependencies and tool configuration.', 'At the root: defines the installable package.'],
  lock: ['Exact dependency resolution with hashes.', 'Version it: this makes the environment reproducible.'],
  readme: ['How to install and reproduce results.', 'At the root: the first thing someone cloning reads.'],
  pyc: ['Bytecode compiled by the interpreter.', 'Regenerated automatically: delete and ignore it.'],
};

const INITIAL: Record<string, DestId> = { pyproject: 'root', lock: 'root', readme: 'root', test: 'tests' };
const SOLUTION: Record<string, DestId> = Object.fromEntries(FILES.map((f) => [f.id, f.ok[0]]));
const STRIPPED_BYTES = 38 * KB;

const fmtBytes = (b: number) => (b === 0 ? '0 kB' : b >= 1e9 ? `${num(b / 1e9, 2)} GB` : b >= MB ? `${num(b / MB, b >= 10 * MB ? 0 : 1)} MB` : `${num(b / KB, b >= 10 * KB ? 0 : 1)} kB`);

interface Fixes {
  extracted: boolean;
  cycle: boolean;
  paths: boolean;
}

export default function ProjectLayoutBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [place, setPlace] = useState<Record<string, DestId>>(INITIAL);
  const [sel, setSel] = useState<string | null>('raw');
  const [strip, setStrip] = useState(false);
  const [fixes, setFixes] = useState<Fixes>({ extracted: false, cycle: false, paths: false });
  const [over, setOver] = useState<DestId | null>(null);
  const narrow = useNarrow();

  const put = (fid: string, d: DestId) => {
    setPlace((p) => ({ ...p, [fid]: d }));
    // tras colocar, selecciona el siguiente sin colocar para agilizar
    const nextFree = FILES.find((f) => f.id !== fid && !(f.id in place));
    setSel(nextFree ? nextFree.id : null);
  };

  const tracked = (f: FileSpec) => {
    const d = place[f.id];
    return !!d && DEST[d].tracked && !f.alwaysIgnored;
  };
  const sizeInGit = (f: FileSpec) => (f.notebook && strip ? STRIPPED_BYTES : f.bytes);

  const a = useMemo(() => {
    const placed = FILES.filter((f) => f.id in place);
    const correct = placed.filter((f) => f.ok.includes(place[f.id]));
    const inGit = placed.filter(tracked);
    const gitBytes = inGit.reduce((s, f) => s + sizeInGit(f), 0);
    const ignoredBytes = placed.filter((f) => !tracked(f) && place[f.id] !== 'trash').reduce((s, f) => s + f.bytes, 0);
    const problems: { key: string; tone: 'warn' | 'info'; text: string; fix?: { label: string; run: () => void } }[] = [];
    const heavy = inGit.filter((f) => !f.notebook && f.bytes > 1 * MB);
    if (heavy.length)
      problems.push({
        key: 'heavy',
        tone: 'warn',
        text: english ? `${heavy.map((f) => `\`${f.name}\``).join(', ')}: ${fmtBytes(heavy.reduce((s, f) => s + f.bytes, 0))} would enter the repository and remain in history even if later deleted.` : `${heavy.map((f) => `\`${f.name}\``).join(', ')}: ${fmtBytes(heavy.reduce((s, f) => s + f.bytes, 0))} irían al repositorio y se quedarían en la historia para siempre, aunque después los borres.`,
      });
    const nbs = inGit.filter((f) => f.notebook);
    if (nbs.length && !strip)
      problems.push({
        key: 'nb',
        tone: 'warn',
        text: english ? `Versioned notebook outputs (${fmtBytes(nbs.reduce((s, f) => s + f.bytes, 0))}): base64 images, execution counts and unreadable diffs.` : `Salidas de notebook versionadas (${fmtBytes(nbs.reduce((s, f) => s + f.bytes, 0))}): imágenes en base64, contadores de ejecución y diffs ilegibles.`,
        fix: { label: english ? 'Enable nbstripout' : 'Activar nbstripout', run: () => setStrip(true) },
      });
    const nbAlive = ['nb1', 'nb2'].filter((id) => place[id] && place[id] !== 'trash');
    if (nbAlive.length === 2 && !fixes.extracted)
      problems.push({
        key: 'dup',
        tone: 'warn',
        text: english ? '`cargar_datos()` is defined in both notebooks and already diverges: one fills NaNs with 0, the other drops rows. The results are not comparable.' : '`cargar_datos()` está definida en los dos notebooks y ya diverge: una rellena los NaN con 0 y la otra elimina las filas. Los dos resultados no son comparables.',
        fix: { label: english ? 'Extract to src/atlas_lab/datos.py' : 'Extraer a src/atlas_lab/datos.py', run: () => setFixes((x) => ({ ...x, extracted: true })) },
      });
    if (place.utils === 'src' && place.modelo === 'src' && !fixes.cycle)
      problems.push({
        key: 'cycle',
        tone: 'warn',
        text: english ? 'Circular package import: `utils` imports `Modelo` from `modelo`, and `modelo` imports `normalizar` from `utils`. Depending on import order, this fails with ImportError.' : 'Importación circular en el paquete: `utils` importa `Modelo` de `modelo` y `modelo` importa `normalizar` de `utils`. Según qué se importe primero, falla con ImportError.',
        fix: { label: english ? 'Move normalizar() to datos.py' : 'Mover normalizar() a datos.py', run: () => setFixes((x) => ({ ...x, cycle: true, extracted: true })) },
      });
    if (place.train && place.train !== 'trash' && !fixes.paths)
      problems.push({
        key: 'path',
        tone: 'warn',
        text: english ? '`entrenar.py` reads `C:/Users/rafa/Desktop/datos/precios.parquet`: it only works on one machine in one folder.' : '`entrenar.py` lee `C:/Users/rafa/Desktop/datos/precios.parquet`: solo funciona en una máquina y en una carpeta.',
        fix: { label: english ? 'Read path from configuration' : 'Leer la ruta de la configuración', run: () => setFixes((x) => ({ ...x, paths: true })) },
      });
    const misplaced = placed.filter((f) => !f.ok.includes(place[f.id]));
    return { placed, correct, gitBytes, ignoredBytes, problems, misplaced };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, strip, fixes, english]);

  const srcModules = [
    ...(place.utils === 'src' ? ['utils'] : []),
    ...(place.modelo === 'src' ? ['modelo'] : []),
    ...(fixes.extracted ? ['datos'] : []),
  ];

  const selFile = sel ? FILE[sel] : null;
  const onDrop = (e: DragEvent, d: DestId) => {
    e.preventDefault();
    const fid = e.dataTransfer.getData('text/plain');
    if (fid && FILE[fid]) put(fid, d);
    setOver(null);
  };

  const chip = (f: FileSpec, inZone: boolean) => {
    const d = place[f.id];
    const good = d ? f.ok.includes(d) : null;
    const isSel = sel === f.id;
    return (
      <button
        key={f.id}
        type="button"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', f.id);
          setSel(f.id);
        }}
        onClick={(e) => {
          e.stopPropagation();
          // con otro fichero seleccionado, pulsar un fichero de una carpeta coloca el seleccionado en esa carpeta
          if (inZone && sel && sel !== f.id && place[f.id]) put(sel, place[f.id]);
          else setSel(f.id);
        }}
        title={english ? FILE_EN[f.id][0] : f.what}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          maxWidth: '100%',
          padding: '0.18rem 0.5rem',
          borderRadius: 'var(--r-sm)',
          borderStyle: 'solid',
          borderWidth: '1.5px 1.5px 1.5px 4px',
          borderColor: `${isSel ? 'var(--viz-1)' : 'var(--line)'} ${isSel ? 'var(--viz-1)' : 'var(--line)'} ${isSel ? 'var(--viz-1)' : 'var(--line)'} ${good === null ? 'var(--line-strong)' : good ? 'var(--viz-3)' : 'var(--viz-2)'}`,
          background: isSel ? 'var(--accent-softer)' : 'var(--surface)',
          color: 'var(--ink)',
          font: '500 0.76rem/1.35 var(--font-mono)',
          cursor: 'grab',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</span>
        {!inZone && <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: '0.7rem' }}>{fmtBytes(f.bytes)}</span>}
      </button>
    );
  };

  const zone = (d: Dest) => {
    const files = FILES.filter((f) => place[f.id] === d.id);
    const hot = over === d.id || (!!sel && place[sel] !== d.id);
    return (
      <div
        key={d.id}
        role="button"
        tabIndex={0}
        aria-label={`${english ? 'Folder' : 'Carpeta'} ${english && d.id === 'trash' ? 'Delete' : d.path}`}
        onClick={() => sel && put(sel, d.id)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && sel) {
            e.preventDefault();
            put(sel, d.id);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(d.id);
        }}
        onDragLeave={() => setOver((o) => (o === d.id ? null : o))}
        onDrop={(e) => onDrop(e, d.id)}
        style={{
          minWidth: 0,
          padding: '0.35rem 0.45rem 0.45rem',
          borderRadius: 'var(--r-md)',
          border: `1.5px ${d.tracked ? 'solid' : 'dashed'} ${over === d.id ? 'var(--viz-1)' : hot ? 'var(--line-strong)' : 'var(--line)'}`,
          background: over === d.id ? 'var(--accent-softer)' : d.tracked ? 'var(--surface)' : 'var(--surface-sunken)',
          cursor: sel ? 'pointer' : 'default',
          minHeight: 54,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap', marginBottom: files.length ? '0.3rem' : 0 }}>
          <span style={{ font: '600 0.78rem var(--font-mono)', color: d.id === 'trash' ? 'var(--viz-8)' : 'var(--ink)' }}>{english && d.id === 'trash' ? 'Delete' : d.path}</span>
          <span style={{ font: '400 0.7rem var(--font-sans)', color: 'var(--ink-2)' }}>{english ? DEST_EN[d.id] : d.note}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', minWidth: 0 }}>
          {files.map((f) => chip(f, true))}
          {d.id === 'src' && fixes.extracted && <GeneratedChip name="datos.py" english={english} />}
          {d.id === 'root' && <GeneratedChip name=".gitignore" english={english} />}
        </div>
      </div>
    );
  };

  const pool = FILES.filter((f) => !(f.id in place));
  const trackedDests = DESTS.filter((d) => d.tracked);
  const otherDests = DESTS.filter((d) => !d.tracked);

  /* árbol y .gitignore generados */
  const treeLines = useMemo(() => {
    const lines: string[] = ['atlas-lab/'];
    const groups = DESTS.filter((d) => d.id !== 'trash')
      .map((d) => ({ d, names: [...FILES.filter((f) => place[f.id] === d.id).map((f) => ({ n: f.name, ign: f.alwaysIgnored || !d.tracked })), ...(d.id === 'src' && fixes.extracted ? [{ n: 'datos.py', ign: false }] : []), ...(d.id === 'root' ? [{ n: '.gitignore', ign: false }] : [])] }))
      .filter((g) => g.names.length);
    const root = groups.find((g) => g.d.id === 'root');
    const dirs = groups.filter((g) => g.d.id !== 'root');
    const rootNames = root ? root.names : [];
    const total = rootNames.length + dirs.length;
    let k = 0;
    for (const r of rootNames) {
      k++;
      lines.push(`${k === total ? '└──' : '├──'} ${r.n}${r.ign ? '   (ignorado)' : ''}`);
    }
    for (const g of dirs) {
      k++;
      const last = k === total;
      lines.push(`${last ? '└──' : '├──'} ${g.d.path}${!g.d.tracked ? '   (ignorado)' : ''}`);
      g.names.forEach((nm, j) => {
        lines.push(`${last ? '    ' : '│   '}${j === g.names.length - 1 ? '└──' : '├──'} ${nm.n}`);
      });
    }
    return lines;
  }, [place, fixes.extracted]);

  const gitignore = useMemo(() => {
    const used = new Set(Object.values(place));
    const L = ['# entorno y cachés', '.venv/', '__pycache__/', '.ipynb_checkpoints/', '', '# secretos: se versiona .env.example', '.env'];
    const data: string[] = [];
    if (used.has('raw')) data.push('/data/raw/');
    if (used.has('processed')) data.push('/data/processed/');
    if (data.length) L.push('', '# datos (data/README.md y el manifiesto sí van)', ...data);
    const out: string[] = [];
    if (used.has('runs')) out.push('/runs/', 'wandb/');
    if (place.ckpt) out.push('*.pt');
    if (out.length) L.push('', '# salidas de ejecuciones', ...out);
    return L;
  }, [place]);

  const status =
    a.placed.length === FILES.length && a.correct.length === FILES.length && a.problems.length === 0
      ? { tone: 'good' as const, text: english ? `Project organized: ${fmtBytes(a.gitBytes)} in git and ${fmtBytes(a.ignoredBytes)} outside. What is not in git is reconstructed with the README, data manifest and scripts.` : `Proyecto ordenado: ${fmtBytes(a.gitBytes)} en git y ${fmtBytes(a.ignoredBytes)} fuera. Lo que no está en git se reconstruye con el README, el manifiesto de datos y los scripts.` }
      : null;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPlace(INITIAL);
        setSel('raw');
        setStrip(false);
        setFixes({ extracted: false, cycle: false, paths: false });
      }}
      hint={english ? 'Drag each file to a folder, or select the file and then the folder. A green border indicates a good location; orange indicates room for improvement.' : 'Arrastra cada fichero a su carpeta, o púlsalo y pulsa después la carpeta. El borde verde indica un buen sitio; el naranja, uno mejorable.'}
      controls={
        <>
          <Toggle label={english ? 'nbstripout in pre-commit (notebooks without outputs)' : 'nbstripout en pre-commit (notebooks sin salidas)'} checked={strip} onChange={setStrip} color="var(--viz-3)" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', gridColumn: '1 / -1' }}>
            <Button
              onClick={() => {
                setPlace(SOLUTION);
                setSel(null);
              }}
            >
              {english ? 'Place everything as suggested' : 'Colocar todo como se propone'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Placed' : 'Colocados'} value={`${a.placed.length} ${english ? 'of' : 'de'} ${FILES.length}`} />
          <Readout label={english ? 'In a good location' : 'En un buen sitio'} value={`${a.correct.length} ${english ? 'of' : 'de'} ${FILES.length}`} emphasis />
          <Readout label={english ? 'Size entering git' : 'Tamaño que entraría en git'} value={fmtBytes(a.gitBytes)} emphasis />
          <Readout label={english ? 'Outside git (ignored)' : 'Fuera de git (ignorado)'} value={fmtBytes(a.ignoredBytes)} />
          <Readout label={english ? 'Problems detected' : 'Problemas detectados'} value={String(a.problems.length)} />
          {a.problems.map((p) => (
            <Callout key={p.key} tone={p.tone}>
              <RichText text={p.text} />
              {p.fix && (
                <div style={{ marginTop: '0.35rem' }}>
                  <Button onClick={p.fix.run}>{p.fix.label}</Button>
                </div>
              )}
            </Callout>
          ))}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.6rem' }}>
        {/* ficheros sin colocar y ficha del seleccionado */}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.6rem' }}>
          <div style={{ minWidth: 0, padding: '0.45rem', borderRadius: 'var(--r-md)', background: 'var(--surface-sunken)', border: '1px solid var(--line)' }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{pool.length ? (english ? `Unsorted project folder (${pool.length})` : `Carpeta del proyecto, sin ordenar (${pool.length})`) : (english ? 'Nothing remains unsorted' : 'No queda nada sin ordenar')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', minWidth: 0 }}>{pool.map((f) => chip(f, false))}</div>
          </div>
          <div style={{ minWidth: 0, padding: '0.45rem 0.6rem', borderRadius: 'var(--r-md)', border: '1px solid var(--line)', background: 'var(--surface)' }}>
            {selFile ? (
              <>
                <div style={{ font: '600 0.82rem var(--font-mono)', overflowWrap: 'anywhere' }}>
                  {selFile.name} <span style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-2)' }}>{fmtBytes(selFile.bytes)}</span>
                </div>
                <div style={{ font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.2rem' }}>{english ? FILE_EN[selFile.id][0] : selFile.what}</div>
                {place[selFile.id] && (
                  <div style={{ font: '400 0.78rem/1.4 var(--font-sans)', marginTop: '0.3rem', color: 'var(--ink)' }}>
                    <strong style={{ color: selFile.ok.includes(place[selFile.id]) ? 'var(--viz-3)' : 'var(--viz-2)' }}>
                      {selFile.ok.includes(place[selFile.id]) ? (english ? 'Well placed. ' : 'Bien colocado. ') : `${english ? 'Better in' : 'Mejor en'} ${DEST[selFile.ok[0]].path}. `}
                    </strong>
                    {english ? FILE_EN[selFile.id][1] : selFile.why}
                  </div>
                )}
                {!place[selFile.id] && <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.3rem' }}>{english ? 'Select a folder to place it.' : 'Pulsa una carpeta para colocarlo.'}</div>}
              </>
            ) : (
              <div style={{ font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>{english ? 'Select a file to see what it is and where it belongs.' : 'Pulsa un fichero para ver qué es y dónde debería ir.'}</div>
            )}
          </div>
        </div>
        {/* estructura propuesta */}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem' }}>
          <div style={{ minWidth: 0, display: 'grid', gap: '0.35rem', alignContent: 'start' }}>
            <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{english ? 'Versioned in git' : 'Versionado en git'}</div>
            {trackedDests.map(zone)}
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: '0.35rem', alignContent: 'start' }}>
            <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{english ? 'Outside git' : 'Fuera de git'}</div>
            {otherDests.map(zone)}
            {srcModules.length >= 2 && <ImportGraph modules={srcModules} cycle={!fixes.cycle && srcModules.includes('utils') && srcModules.includes('modelo')} english={english} />}
          </div>
        </div>
        {/* árbol y .gitignore */}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.6rem' }}>
          <CodeBox title={english ? 'Resulting tree' : 'Árbol resultante'} lines={english ? treeLines.map((l) => l.replace('(ignorado)', '(ignored)')) : treeLines} />
          <CodeBox title={english ? 'Generated .gitignore' : '.gitignore generado'} lines={english ? gitignore.map((l) => l.replace('# entorno y cachés', '# environment and caches').replace('# secretos: se versiona .env.example', '# secrets: version .env.example').replace('# datos (data/README.md y el manifiesto sí van)', '# data (version data/README.md and the manifest)').replace('# salidas de ejecuciones', '# run outputs')) : gitignore} />
        </div>
      </div>
    </Widget>
  );
}

function GeneratedChip({ name, english }: { name: string; english: boolean }) {
  return (
    <span
      title={english ? 'generated by the tool' : 'generado por la herramienta'}
      style={{
        display: 'inline-flex',
        padding: '0.18rem 0.5rem',
        borderRadius: 'var(--r-sm)',
        border: '1.5px dashed var(--viz-3)',
        color: 'var(--ink)',
        font: '500 0.76rem/1.35 var(--font-mono)',
      }}
    >
      {name}
    </span>
  );
}

function CodeBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{title}</div>
      <pre
        style={{
          margin: 0,
          padding: '0.5rem 0.65rem',
          borderRadius: 'var(--r-md)',
          background: 'var(--surface-sunken)',
          border: '1px solid var(--line)',
          font: '400 0.74rem/1.45 var(--font-mono)',
          color: 'var(--ink)',
          overflowX: 'auto',
          whiteSpace: 'pre',
        }}
      >
        {lines.map((l, i) => (
          <div key={i} style={{ color: l.startsWith('#') ? 'var(--ink-2)' : l.includes('(ignorado)') || l.includes('(ignored)') ? 'var(--ink-2)' : 'var(--ink)' }}>
            {l || ' '}
          </div>
        ))}
      </pre>
    </div>
  );
}

/** Grafo de importaciones entre los módulos del paquete; el ciclo, en rojo. */
function ImportGraph({ modules, cycle, english }: { modules: string[]; cycle: boolean; english: boolean }) {
  const W = 300;
  const H = 92;
  const pos: Record<string, [number, number]> = { utils: [52, 30], modelo: [150, 70], datos: [248, 30] };
  const edges: [string, string][] = [];
  if (modules.includes('utils') && modules.includes('modelo')) edges.push(['utils', 'modelo']);
  if (modules.includes('modelo')) {
    if (cycle) edges.push(['modelo', 'utils']);
    else if (modules.includes('datos')) edges.push(['modelo', 'datos']);
  }
  return (
    <div style={{ minWidth: 0, padding: '0.35rem 0.45rem', borderRadius: 'var(--r-md)', border: '1px solid var(--line)', background: 'var(--surface)' }}>
      <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)' }}>
        {english ? 'Imports within src/atlas_lab/' : 'Importaciones dentro de src/atlas_lab/'} <span style={{ fontWeight: 400 }}>{english ? '(A → B: A imports from B)' : '(A → B: A importa de B)'}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', maxWidth: 360 }} role="img" aria-label={english ? 'Package import graph' : 'Grafo de importaciones del paquete'}>
        <defs>
          <marker id="l23-imp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-2)" />
          </marker>
          <marker id="l23-imp-arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--viz-8)" />
          </marker>
        </defs>
        {edges.map(([f, t], i) => {
          const [x0, y0] = pos[f];
          const [x1, y1] = pos[t];
          const dx = x1 - x0;
          const dy = y1 - y0;
          const L = Math.hypot(dx, dy);
          const ux = dx / L;
          const uy = dy / L;
          // la perpendicular cambia de signo con el sentido de la arista: la misma curvatura separa ida y vuelta
          const bend = cycle ? 11 : 0;
          const sx0 = px(x0 + ux * 30);
          const sy0 = px(y0 + uy * 13);
          const sx1 = px(x1 - ux * 30);
          const sy1 = px(y1 - uy * 13);
          const mx = px((sx0 + sx1) / 2 - uy * bend);
          const my = px((sy0 + sy1) / 2 + ux * bend);
          const bad = cycle;
          return <path key={i} d={`M${sx0} ${sy0} Q${mx} ${my} ${sx1} ${sy1}`} fill="none" stroke={bad ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.6} markerEnd={`url(#${bad ? 'l23-imp-arrow-bad' : 'l23-imp-arrow'})`} />;
        })}
        {modules.map((m) => (
          <g key={m}>
            <rect x={pos[m][0] - 30} y={pos[m][1] - 12} width={60} height={24} rx={5} fill="var(--surface-2)" stroke="var(--line-strong)" />
            <text x={pos[m][0]} y={pos[m][1]} textAnchor="middle" dominantBaseline="middle" fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink)">
              {m}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
