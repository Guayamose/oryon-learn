import { useState, type ReactNode } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, ControlGroup } from '@/widgets/kit';
import { soft, mono, StatusPill } from './lib';

/*
  Interactivo 0 de m00-l01: qué hace Python cuando escribes `python -c "import numpy"`.
  Pregunta: ¿qué es exactamente un entorno virtual y de dónde sale el módulo que importas?
  Tres etapas: el shell busca python.exe en el PATH (o uv lo elige), el intérprete busca pyvenv.cfg y fija
  sys.prefix, y la importación recorre sys.path en orden hasta el primer acierto. El lector cambia cómo lanza
  Python, qué importa, si hay un numpy.py en la carpeta actual y si el proyecto está instalado en modo editable.
*/

type Launch = 'plain' | 'activated' | 'uvrun' | 'direct';
type Mod = 'numpy' | 'atlas_lab' | 'json';

const PROJ = 'C:\\Users\\tu\\atlas-lab';
const VENV = `${PROJ}\\.venv`;
const UVPY = 'C:\\Users\\tu\\AppData\\Roaming\\uv\\python\\cpython-3.12.13-windows-x86_64-none';
const SYS = 'C:\\Python313';
const USERSITE = 'C:\\Users\\tu\\AppData\\Roaming\\Python\\Python313\\site-packages';

interface Entry {
  path: string;
  note: string;
  has: Partial<Record<Mod, string>>;
}

const shorten = (p: string) =>
  p.replace(UVPY, '%APPDATA%\\uv\\python\\cpython-3.12.13').replace(USERSITE, '%APPDATA%\\Python\\Python313\\site-packages').replace(PROJ, '~\\atlas-lab');

export default function VenvAnatomy() {
  const [launch, setLaunch] = useState<Launch>('plain');
  const [mod, setMod] = useState<Mod>('numpy');
  const [shadow, setShadow] = useState(false);
  const [editable, setEditable] = useState(true);

  const inVenv = launch !== 'plain';
  const pathEntries =
    launch === 'plain'
      ? [`${SYS}\\Scripts`, SYS, 'C:\\WINDOWS\\system32']
      : launch === 'activated'
        ? [`${VENV}\\Scripts`, `${SYS}\\Scripts`, SYS, 'C:\\WINDOWS\\system32']
        : [];
  const exe = inVenv ? `${VENV}\\Scripts\\python.exe` : `${SYS}\\python.exe`;
  const prefix = inVenv ? VENV : SYS;
  const base = inVenv ? UVPY : SYS;

  const cwd: Entry = { path: `'' (carpeta actual: ${PROJ})`, note: 'el directorio actual va primero', has: { ...(shadow ? { numpy: 'numpy.py, un script tuyo' } : {}) } };
  const sysPath: Entry[] = inVenv
    ? [
        cwd,
        { path: `${UVPY}\\python312.zip`, note: 'biblioteca estándar comprimida (no existe)', has: {} },
        { path: `${UVPY}\\DLLs`, note: 'extensiones de la biblioteca estándar', has: {} },
        { path: `${UVPY}\\Lib`, note: 'biblioteca estándar del intérprete base', has: { json: 'json (biblioteca estándar 3.12)' } },
        { path: UVPY, note: 'raíz del intérprete base', has: {} },
        { path: VENV, note: 'sys.prefix del entorno', has: {} },
        { path: `${VENV}\\Lib\\site-packages`, note: 'paquetes del entorno', has: { numpy: 'numpy 2.5.4' } },
        ...(editable ? [{ path: `${PROJ}\\src`, note: 'añadida por atlas_lab.pth (instalación editable)', has: { atlas_lab: 'atlas_lab (tu código, en vivo)' } }] : []),
      ]
    : [
        cwd,
        { path: `${SYS}\\python313.zip`, note: 'biblioteca estándar comprimida (no existe)', has: {} },
        { path: `${SYS}\\DLLs`, note: 'extensiones de la biblioteca estándar', has: {} },
        { path: `${SYS}\\Lib`, note: 'biblioteca estándar', has: { json: 'json (biblioteca estándar 3.13)' } },
        { path: SYS, note: 'raíz del intérprete', has: {} },
        { path: USERSITE, note: 'site-packages del usuario (pip install --user)', has: { numpy: 'numpy 1.26.4' } },
        { path: `${SYS}\\Lib\\site-packages`, note: 'site-packages global', has: { numpy: 'numpy 2.1.3' } },
      ];

  const hitIdx = sysPath.findIndex((e) => e.has[mod]);
  const hit = hitIdx >= 0 ? sysPath[hitIdx] : null;
  // color del acierto, coherente con el veredicto: rojo si es tu numpy.py, ámbar si es el numpy viejo del usuario
  const hitStatus: 'ok' | 'warn' | 'bad' = hitIdx === 0 && mod === 'numpy' ? 'bad' : !inVenv && mod === 'numpy' ? 'warn' : 'ok';
  const hitColor = hitStatus === 'bad' ? 'var(--status-critical)' : hitStatus === 'warn' ? 'var(--status-warning)' : 'var(--status-good)';

  const result: { tone: 'good' | 'warn' | 'info'; text: string } = !hit
    ? {
        tone: 'warn',
        text: `ModuleNotFoundError: No module named '${mod}'. ${
          mod === 'atlas_lab' && inVenv ? 'Sin la instalación editable, src no está en sys.path: el import solo funcionaría desde dentro de src.' : 'Este intérprete no ve el paquete: es otro Python, con otros site-packages.'
        }`,
      }
    : hitIdx === 0 && mod === 'numpy'
      ? { tone: 'warn', text: "Se importa tu numpy.py, no la librería: la carpeta actual va primero en sys.path. Lo típico es un AttributeError: module 'numpy' has no attribute 'zeros'." }
      : !inVenv && mod === 'numpy'
        ? { tone: 'warn', text: 'Python del sistema: se carga numpy 1.26.4 del site-packages del usuario, que va antes que el global (2.1.3). Tu proyecto declara numpy>=2 y nada te avisa.' }
        : { tone: 'good', text: `Se carga ${hit.has[mod]} desde ${shorten(hit.path)}.` };

  return (
    <Widget
      onReset={() => {
        setLaunch('plain');
        setMod('numpy');
        setShadow(false);
        setEditable(true);
      }}
      hint="Cambia cómo lanzas Python y qué importas: la ruta resaltada es el primer acierto de sys.path, y gana."
      controls={
        <>
          <Segmented
            label="Cómo lanzas Python"
            value={launch}
            options={[
              { value: 'plain', label: 'python' },
              { value: 'activated', label: 'venv activado' },
              { value: 'uvrun', label: 'uv run' },
              { value: 'direct', label: '.venv\\…\\python' },
            ]}
            onChange={setLaunch}
          />
          <Segmented
            label="Qué importas"
            value={mod}
            options={[
              { value: 'numpy', label: 'numpy' },
              { value: 'atlas_lab', label: 'atlas_lab' },
              { value: 'json', label: 'json' },
            ]}
            onChange={setMod}
          />
          <ControlGroup title="Situación">
            <Toggle label="Hay un numpy.py en la carpeta" checked={shadow} onChange={setShadow} />
            <Toggle label="Proyecto instalado en modo editable" checked={editable} onChange={setEditable} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="¿Entorno virtual?" value={prefix !== base ? 'sí' : 'no'} emphasis={prefix !== base} />
          <Readout label="Python" value={inVenv ? '3.12.13 (uv)' : '3.13.1 (sistema)'} />
          <Readout label={`import ${mod}`} value={hit ? (hitIdx === 0 && mod === 'numpy' ? 'tu numpy.py' : hit.has[mod]!.split(' (')[0]) : 'ModuleNotFoundError'} emphasis />
          <Callout tone={result.tone}>
            <RichText text={result.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
        {/* etapa 1 */}
        <Stage n={1} title={launch === 'uvrun' ? 'uv elige el intérprete' : launch === 'direct' ? 'Ruta explícita: no se consulta el PATH' : 'El shell busca python.exe en el PATH'}>
          {launch === 'uvrun' && (
            <div style={{ font: '450 0.74rem/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>
              uv sube por los directorios hasta encontrar <code>pyproject.toml</code>, comprueba que <code>uv.lock</code> está al día, sincroniza <code>.venv</code> si hace falta y
              ejecuta su intérprete. No importa qué entorno esté activado.
            </div>
          )}
          {launch === 'direct' && <div style={{ ...mono, fontSize: '0.72rem', color: 'var(--ink)' }}>{shorten(exe)}</div>}
          {pathEntries.length > 0 && (
            <div style={{ display: 'grid', gap: 2 }}>
              {pathEntries.map((p, i) => {
                const found = i === 0;
                return (
                  <div key={p} style={{ display: 'grid', gridTemplateColumns: '1.3rem minmax(0, 1fr) auto', gap: '0.4rem', alignItems: 'center', minWidth: 0 }}>
                    <span style={{ ...mono, color: 'var(--ink-3)', fontSize: '0.68rem' }}>{i}</span>
                    <span style={{ ...mono, fontSize: '0.72rem', color: found ? 'var(--ink)' : 'var(--ink-3)', overflowWrap: 'anywhere', fontWeight: found ? 650 : 400 }}>{shorten(p)}</span>
                    {found ? <StatusPill status="ok">python.exe</StatusPill> : <span />}
                  </div>
                );
              })}
              {launch === 'activated' && (
                <div style={{ font: '450 0.7rem/1.4 var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>Activar el entorno solo antepone .venv\Scripts al PATH; no cambia nada más.</div>
              )}
            </div>
          )}
        </Stage>

        {/* etapa 2 */}
        <Stage n={2} title="El intérprete busca pyvenv.cfg junto a su ejecutable">
          {inVenv ? (
            <div style={{ ...mono, fontSize: '0.72rem', lineHeight: 1.5, color: 'var(--ink)', overflowWrap: 'anywhere' }}>
              <div style={{ color: 'var(--ink-3)' }}># ~\atlas-lab\.venv\pyvenv.cfg</div>
              <div>home = {shorten(UVPY)}</div>
              <div>include-system-site-packages = false</div>
              <div>version_info = 3.12.13</div>
            </div>
          ) : (
            <div style={{ font: '450 0.74rem/1.5 var(--font-sans)', color: 'var(--ink-2)' }}>No hay pyvenv.cfg: es una instalación normal y sys.prefix es su propio directorio. Además, el site-packages del usuario está activo.</div>
          )}
        </Stage>

        <div style={{ ...mono, fontSize: '0.72rem', lineHeight: 1.55, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0 0.6rem', padding: '0.1rem 0.65rem', minWidth: 0 }}>
          {[
            ['sys.executable', exe],
            ['sys.prefix', prefix],
            ['sys.base_prefix', base],
          ].map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <span style={{ color: 'var(--ink-3)' }}>{k}</span>
              <span style={{ color: k === 'sys.prefix' && prefix !== base ? 'var(--success-ink)' : 'var(--ink)', overflowWrap: 'anywhere' }}>{shorten(v)}</span>
            </div>
          ))}
        </div>

        {/* etapa 3 */}
        <Stage n={3} title={`import ${mod} recorre sys.path en orden`}>
          <div style={{ display: 'grid', gap: 2 }}>
            {sysPath.map((e, i) => {
              const isHit = i === hitIdx;
              const after = hitIdx >= 0 && i > hitIdx;
              const shadowed = after && !!e.has[mod];
              return (
                <div
                  key={e.path}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.3rem minmax(0, 1fr) auto',
                    gap: '0.4rem',
                    alignItems: 'center',
                    padding: '0.2rem 0.35rem',
                    borderRadius: 6,
                    background: isHit ? soft(hitColor, 18) : 'transparent',
                    opacity: after && !shadowed ? 0.45 : 1,
                    minWidth: 0,
                  }}
                >
                  <span style={{ ...mono, color: 'var(--ink-3)', fontSize: '0.68rem' }}>{i}</span>
                  <span style={{ display: 'grid', minWidth: 0 }}>
                    <span style={{ ...mono, fontSize: '0.72rem', color: 'var(--ink)', overflowWrap: 'anywhere' }}>{shorten(e.path)}</span>
                    <span style={{ font: '450 0.66rem var(--font-sans)', color: 'var(--ink-3)' }}>{e.note}</span>
                  </span>
                  {isHit ? (
                    <StatusPill status={hitStatus}>{e.has[mod]!}</StatusPill>
                  ) : shadowed ? (
                    <StatusPill status="idle">{`${e.has[mod]} (tapado)`}</StatusPill>
                  ) : hitIdx < 0 || i < hitIdx ? (
                    <span style={{ font: '600 0.66rem var(--font-sans)', color: 'var(--ink-3)' }}>no está</span>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
        </Stage>
      </div>
    </Widget>
  );
}

function Stage({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.5rem 0.65rem', background: 'var(--surface-2)', display: 'grid', gap: '0.35rem', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        <span
          aria-hidden="true"
          style={{ width: 20, height: 20, borderRadius: 20, display: 'grid', placeItems: 'center', background: 'var(--accent)', color: 'var(--on-accent)', font: '750 0.7rem var(--font-sans)', flex: 'none' }}
        >
          {n}
        </span>
        <span style={{ font: '650 0.8rem var(--font-sans)', color: 'var(--ink)' }}>{title}</span>
      </div>
      {children}
    </section>
  );
}
