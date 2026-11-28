import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Readout, Callout, RichText } from '@/widgets/kit';
import { soft } from './lib';

/* Disposición de cada capa según el ancho del propio interactivo (consulta de contenedor, válida ya en el HTML del
   servidor): tres columnas en escritorio; en estrecho, el ejemplo pasa debajo del nombre. */
const ROW_CSS = `
.rl-rows { container-type: inline-size; display: grid; gap: 3px; }
.rl-row { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) 7rem; }
.rl-ex-in { display: none; }
@container (max-width: 520px) {
  .rl-row { grid-template-columns: minmax(0, 1fr) 6.6rem; }
  .rl-ex-in { display: block; }
  .rl-ex-out { display: none; }
}`;

/*
  Interactivo 3 de m00-l01: capas de reproducibilidad del entorno.
  Pregunta: ¿qué fija exactamente cada herramienta y qué queda libre aunque tengas lockfile?
  Diez capas, del código al hardware. El lector activa herramientas (git, requirements.txt sin versiones,
  pip freeze, uv.lock, una imagen de contenedor, un informe de entorno) y cada capa muestra si queda fijada,
  fijada a medias, solo registrada o libre, y qué herramienta la cubre. Al pulsar una capa se explica por qué.
*/

type Tool = 'git' | 'req' | 'freeze' | 'lock' | 'image' | 'report';
type Cell = 'fix' | 'part' | 'rec' | 'free';

const TOOLS: { id: Tool; label: string; short: string }[] = [
  { id: 'git', label: 'commit de git', short: 'git' },
  { id: 'req', label: 'requirements.txt sin versiones', short: 'req' },
  { id: 'freeze', label: 'pip freeze', short: 'freeze' },
  { id: 'lock', label: 'uv.lock + .python-version', short: 'uv.lock' },
  { id: 'image', label: 'imagen de contenedor (por digest)', short: 'imagen' },
  { id: 'report', label: 'informe de entorno', short: 'informe' },
];

interface LayerDef {
  id: string;
  name: string;
  example: string;
  cells: Partial<Record<Tool, Cell>>;
  why: string;
}

const LAYERS: LayerDef[] = [
  {
    id: 'code',
    name: 'Código del proyecto',
    example: 'src/, scripts, configuración',
    cells: { git: 'fix', image: 'part' },
    why: 'Solo el control de versiones fija tu código: un commit identifica cada byte. Una imagen puede copiarlo dentro, pero entonces la imagen queda atada a ese commit concreto.',
  },
  {
    id: 'direct',
    name: 'Dependencias directas',
    example: 'numpy, torch, pandas',
    cells: { req: 'fix', freeze: 'part', lock: 'fix', image: 'fix' },
    why: 'Qué paquetes usa el proyecto. Un requirements.txt sin versiones lo dice y nada más. pip freeze los mezcla con las indirectas en una lista plana, sin decir cuáles pediste tú.',
  },
  {
    id: 'versions',
    name: 'Versiones de todo el grafo',
    example: 'numpy==2.5.4 y sus dependencias',
    cells: { freeze: 'fix', lock: 'fix', image: 'fix', report: 'rec' },
    why: 'Las versiones exactas de las dependencias directas e indirectas. pip freeze las fija para la plataforma donde lo ejecutas; uv.lock, para todas las plataformas a la vez (con marcadores como sys_platform).',
  },
  {
    id: 'hashes',
    name: 'Artefactos exactos',
    example: 'qué fichero .whl, con su sha256',
    cells: { lock: 'fix', image: 'fix' },
    why: 'La misma versión puede tener varias wheels (una por sistema y versión de Python) y un índice podría servir otra. uv.lock guarda la URL y el sha256 de cada artefacto y uv rechaza uno que no coincida. pip freeze no guarda hashes.',
  },
  {
    id: 'python',
    name: 'Intérprete de Python',
    example: 'CPython 3.12.13',
    cells: { lock: 'part', image: 'fix', report: 'rec' },
    why: 'uv.lock guarda el rango requires-python y .python-version fija la versión menor (3.12); el parche exacto depende del Python que uv tenga o descargue. Una imagen lo fija entero.',
  },
  {
    id: 'native',
    name: 'Librerías nativas en las wheels',
    example: 'OpenBLAS de numpy, cuBLAS y cuDNN de torch',
    cells: { freeze: 'part', lock: 'fix', image: 'fix', report: 'rec' },
    why: 'Viajan dentro de las wheels, así que fijar el artefacto exacto las fija también. Con pip freeze, la misma versión suele traer el mismo binario, pero nadie lo comprueba.',
  },
  {
    id: 'system',
    name: 'Librerías del sistema',
    example: 'glibc, libstdc++, runtime de MSVC',
    cells: { image: 'fix', report: 'rec' },
    why: 'Las que las wheels esperan encontrar en el sistema. Ningún lockfile de Python las describe. Una imagen las congela; un informe puede anotar las más relevantes.',
  },
  {
    id: 'driver',
    name: 'Driver NVIDIA',
    example: '596.49, CUDA 13.2',
    cells: { report: 'rec' },
    why: 'Pertenece al sistema anfitrión. Ni siquiera un contenedor lo fija: con GPU, el contenedor usa el driver del anfitrión. Solo cabe registrarlo.',
  },
  {
    id: 'os',
    name: 'Sistema operativo',
    example: 'Windows 11, núcleo de Linux',
    cells: { image: 'part', report: 'rec' },
    why: 'Una imagen fija el espacio de usuario de una distribución, pero el núcleo es el del anfitrión. En Windows no hay nada equivalente para un venv.',
  },
  {
    id: 'hw',
    name: 'Hardware',
    example: 'RTX 4060 (8.9), CPU con AVX2',
    cells: { report: 'rec' },
    why: 'GPU, CPU y sus juegos de instrucciones deciden qué kernels se ejecutan y en qué orden se suman los números. Nada lo fija; se registra para poder explicar diferencias.',
  },
];

const EN_LAYERS: Record<string, Pick<LayerDef, 'name' | 'example' | 'why'>> = {
  "code": {
    "name": "Project code",
    "example": "src/, scripts, configuration",
    "why": "A Git commit identifies every byte of your code. An image can bundle the code for a specific commit."
  },
  "direct": {
    "name": "Direct dependencies",
    "example": "numpy, torch, pandas",
    "why": "An unversioned requirements.txt lists the packages your project requests. pip freeze lists those packages alongside their transitive dependencies."
  },
  "versions": {
    "name": "Versions across the dependency graph",
    "example": "numpy==2.5.4 and its dependencies",
    "why": "Pin exact versions of direct and transitive dependencies. pip freeze does this for the current platform. uv.lock can do it across platforms with markers such as sys_platform."
  },
  "hashes": {
    "name": "Exact artifacts",
    "example": "which .whl file, with its SHA-256",
    "why": "A release can have several wheels for different platforms and Python versions. uv.lock stores artifact URLs and SHA-256 values and uv rejects a mismatch. pip freeze records package versions."
  },
  "python": {
    "name": "Python interpreter",
    "example": "CPython 3.12.13",
    "why": "uv.lock records requires-python and .python-version pins the minor version 3.12. The exact patch depends on what uv finds or downloads. A container image pins the complete version."
  },
  "native": {
    "name": "Native libraries inside wheels",
    "example": "NumPy OpenBLAS, PyTorch cuBLAS and cuDNN",
    "why": "Pinning the wheel also pins the native libraries it contains. With pip freeze, the same version often brings the same binary, with no artifact hash to check."
  },
  "system": {
    "name": "System libraries",
    "example": "glibc, libstdc++, MSVC runtime",
    "why": "Wheels can depend on libraries from the host environment. An image pins those libraries, and an environment report can record the relevant ones."
  },
  "driver": {
    "name": "NVIDIA driver",
    "example": "596.49, CUDA 13.2",
    "why": "The system supplies the NVIDIA driver, including for containers that use the GPU. An environment report can record which driver was used."
  },
  "os": {
    "name": "Operating system",
    "example": "Windows 11, Linux kernel",
    "why": "A container image pins user space. The kernel comes from the host. A Windows venv works within the original host system."
  },
  "hw": {
    "name": "Hardware",
    "example": "RTX 4060 (8.9), CPU with AVX2",
    "why": "The GPU, CPU, and instruction sets determine which kernels run and the order in which numbers are summed. Recording them helps explain differences."
  }
};
const EN_TOOLS: Record<Tool, { label: string; short: string }> = {
  "git": {
    "label": "Git commit",
    "short": "git"
  },
  "req": {
    "label": "unversioned requirements.txt",
    "short": "req"
  },
  "freeze": {
    "label": "pip freeze",
    "short": "freeze"
  },
  "lock": {
    "label": "uv.lock + .python-version",
    "short": "uv.lock"
  },
  "image": {
    "label": "container image by digest",
    "short": "image"
  },
  "report": {
    "label": "environment report",
    "short": "report"
  }
};
const EN_CELL_LABEL: Record<Cell, string> = {"fix":"pinned","part":"partly pinned","rec":"recorded only","free":"unpinned"};

const RANK: Record<Cell, number> = { fix: 3, part: 2, rec: 1, free: 0 };
const CELL_LABEL: Record<Cell, string> = { fix: 'fijada', part: 'fijada a medias', rec: 'solo registrada', free: 'libre' };
const CELL_COLOR: Record<Cell, string> = {
  fix: 'var(--status-good)',
  part: 'var(--status-warning)',
  rec: 'var(--viz-1)',
  free: 'var(--status-critical)',
};

function combine(layer: LayerDef, active: Set<Tool>): { cell: Cell; by: Tool[] } {
  let best: Cell = 'free';
  for (const t of active) {
    const c = layer.cells[t] ?? 'free';
    if (RANK[c] > RANK[best]) best = c;
  }
  const by = [...active].filter((t) => (layer.cells[t] ?? 'free') === best && best !== 'free');
  return { cell: best, by };
}

export default function ReproLayers({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [active, setActive] = useState<Set<Tool>>(new Set(['git', 'lock']));
  const [selected, setSelected] = useState('driver');

  const toggle = (t: Tool) =>
    setActive((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });

  const layers = en ? LAYERS.map(layer => ({ ...layer, ...EN_LAYERS[layer.id] })) : LAYERS;
  const availableTools = en ? TOOLS.map(tool => ({ ...tool, ...EN_TOOLS[tool.id] })) : TOOLS;
  const stateLabels = en ? EN_CELL_LABEL : CELL_LABEL;
  const states = layers.map((l) => combine(l, active));
  const count = (c: Cell) => states.filter((s) => s.cell === c).length;
  const free = layers.filter((_, i) => states[i].cell === 'free').map((l) => (l.id === 'driver' ? (en ? 'NVIDIA driver' : 'driver NVIDIA') : l.name.charAt(0).toLowerCase() + l.name.slice(1)));
  const sel = layers.find((l) => l.id === selected)!;
  const toolShort = (t: Tool) => availableTools.find((x) => x.id === t)!.short;

  return (
    <Widget
      onReset={() => {
        setActive(new Set(['git', 'lock']));
        setSelected('driver');
      }}
      hint={en ? "Toggle tools to see which layers they pin. Select a layer for details." : "Activa herramientas y mira qué capas quedan fijadas. Pulsa una capa para ver por qué."}
      readouts={
        <>
          <Readout label={en ? "Pinned layers" : "Capas fijadas"} value={(en ? `${count('fix')} of ${LAYERS.length}` : `${count('fix')} de ${LAYERS.length}`)} color={CELL_COLOR.fix} />
          <Readout label={en ? "Partly pinned" : "A medias"} value={String(count('part'))} color={CELL_COLOR.part} />
          <Readout label={en ? "Recorded only" : "Solo registradas"} value={String(count('rec'))} color={CELL_COLOR.rec} />
          <Readout label={en ? "Unpinned" : "Libres"} value={String(count('free'))} color={CELL_COLOR.free} emphasis={count('free') > 0} />
          <Callout tone={count('free') === 0 ? 'good' : 'warn'}>
            <RichText
              text={
                count('free') === 0
                  ? (en ? "Every layer is pinned or recorded. Driver and hardware changes, as well as nondeterministic GPU operations, can still affect bitwise reproducibility." : "Todo está fijado o, al menos, registrado. Ni así hay garantía de resultados bit a bit idénticos: driver y hardware siguen pudiendo cambiar, y la GPU tiene sus propias fuentes de no determinismo.")
                  : (en ? `Unpinned layers: ${free.join(', ')}. Changes to these layers can change the experiment without leaving a record.` : `Siguen libres: ${free.join(', ')}. Si cambian, el experimento puede cambiar sin que nada lo delate.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        {/* herramientas */}
        <div role="group" aria-label={en ? "Tools" : "Herramientas"} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {availableTools.map((t) => {
            const on = active.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t.id)}
                style={{
                  font: '600 0.74rem var(--font-sans)',
                  padding: '0.3rem 0.65rem',
                  borderRadius: 999,
                  border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line-strong)'}`,
                  background: on ? 'var(--accent-soft)' : 'var(--surface)',
                  color: on ? 'var(--ink)' : 'var(--ink-2)',
                  cursor: 'pointer',
                }}
              >
                {on ? '✓ ' : ''}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* capas */}
        <style>{ROW_CSS}</style>
        <div className="rl-rows">
          {layers.map((l, i) => {
            const s = states[i];
            const c = CELL_COLOR[s.cell];
            const isSel = selected === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelected(l.id)}
                aria-pressed={isSel}
                className="rl-row"
                style={{
                  display: 'grid',
                  alignItems: 'center',
                  gap: '0.5rem',
                  textAlign: 'left',
                  padding: '0.4rem 0.6rem',
                  borderRadius: 7,
                  border: `1.5px solid ${isSel ? 'var(--ink-2)' : 'transparent'}`,
                  background: soft(c, s.cell === 'free' ? 10 : 15),
                  borderLeft: `6px solid ${c}`,
                  cursor: 'pointer',
                  minWidth: 0,
                  color: 'var(--ink)',
                }}
              >
                <span style={{ display: 'grid', minWidth: 0 }}>
                  <span style={{ font: '650 0.8rem var(--font-sans)' }}>{l.name}</span>
                  <span className="rl-ex-in" style={{ font: '500 0.68rem var(--font-sans)', color: 'var(--ink-3)' }}>{l.example}</span>
                </span>
                <span className="rl-ex-out" style={{ font: '500 0.72rem var(--font-sans)', color: 'var(--ink-3)', minWidth: 0 }}>{l.example}</span>
                <span style={{ display: 'grid', justifyItems: 'end', gap: 1 }}>
                  <span style={{ font: '700 0.7rem var(--font-sans)', color: 'var(--ink)', whiteSpace: 'nowrap' }}>{stateLabels[s.cell]}</span>
                  {s.by.length > 0 && <span style={{ font: '500 0.66rem var(--font-mono)', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{s.by.map(toolShort).join(' + ')}</span>}
                </span>
              </button>
            );
          })}
        </div>

        {/* detalle */}
        <div style={{ borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-sunken)', padding: '0.55rem 0.7rem', minWidth: 0 }} aria-live="polite">
          <div style={{ font: '650 0.78rem var(--font-sans)', color: 'var(--ink)', marginBottom: '0.2rem' }}>{sel.name}</div>
          <div style={{ font: '450 0.76rem/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>{sel.why}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.5rem', marginTop: '0.4rem' }}>
            {availableTools.map((t) => {
              const cell = sel.cells[t.id] ?? 'free';
              return (
                <span key={t.id} style={{ font: '500 0.68rem var(--font-sans)', color: active.has(t.id) ? 'var(--ink)' : 'var(--ink-3)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 8, background: CELL_COLOR[cell], opacity: active.has(t.id) ? 1 : 0.45 }} />
                  {t.short}: {stateLabels[cell]}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </Widget>
  );
}
