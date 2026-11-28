import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Select, Segmented, Toggle, ControlGroup, Callout, RichText } from '@/widgets/kit';
import { resolveTrace, boardAt, satisfies, soft, mono, StatusPill, type Index, type Requirement, type TraceEvent } from './lib';

/*
  Interactivo 1 de m00-l01: el resolvedor de dependencias paso a paso.
  Pregunta: ¿cómo elige un resolvedor las versiones y por qué dos instalaciones sin lockfile divergen?
  Índice de juguete con cuatro paquetes. El resolvedor decide los paquetes en el orden en que los descubre y prueba
  sus versiones de la más nueva a la más antigua; si una versión choca con lo ya decidido la descarta, y si ninguna
  versión de un paquete cabe, retrocede. El lector cambia la fecha del índice (enero o junio), las restricciones de
  la raíz y si instala desde el uv.lock de enero, y ve la búsqueda, el lockfile resultante o el conflicto.
*/

const INDEX: Index = {
  modelkit: [
    { version: '3.0', deps: { numpy: '>=2.0', tensorcore: '>=2.1' }, month: 6 },
    { version: '2.4', deps: { numpy: '>=1.24', tensorcore: '>=2.0' }, month: 1 },
    { version: '2.3', deps: { numpy: '>=1.24', tensorcore: '>=1.9' }, month: 1 },
  ],
  vizlib: [
    { version: '1.6', deps: { numpy: '>=1.24,<2.0' }, month: 1 },
    { version: '1.5', deps: { numpy: '>=1.24,<2.0' }, month: 1 },
    { version: '1.4', deps: { numpy: '>=1.20' }, month: 1 },
  ],
  numpy: [
    { version: '2.2', deps: {}, month: 6 },
    { version: '2.1', deps: {}, month: 1 },
    { version: '2.0', deps: {}, month: 1 },
    { version: '1.26', deps: {}, month: 1 },
    { version: '1.24', deps: {}, month: 1 },
  ],
  tensorcore: [
    { version: '2.1', deps: { numpy: '>=1.26' }, month: 1 },
    { version: '2.0', deps: { numpy: '>=1.24' }, month: 1 },
    { version: '1.9', deps: { numpy: '>=1.24' }, month: 1 },
  ],
};
const PKGS = ['modelkit', 'vizlib', 'numpy', 'tensorcore'] as const;
const ROOT_PKGS = ['modelkit', 'vizlib', 'numpy'] as const;
type RootPkg = (typeof ROOT_PKGS)[number];

const SPEC_OPTIONS: Record<RootPkg, { value: string; label: string }[]> = {
  modelkit: [
    { value: '', label: 'modelkit (cualquiera)' },
    { value: '>=3.0', label: 'modelkit>=3.0' },
    { value: '<3.0', label: 'modelkit<3.0' },
  ],
  vizlib: [
    { value: '', label: 'vizlib (cualquiera)' },
    { value: '>=1.5', label: 'vizlib>=1.5' },
  ],
  numpy: [
    { value: '', label: 'numpy (cualquiera)' },
    { value: '>=2.0', label: 'numpy>=2.0' },
    { value: '<2.0', label: 'numpy<2.0' },
  ],
};

type ScenarioKey = 'jan' | 'jun' | 'junLock' | 'deep' | 'conflict';
interface Scenario {
  label: string;
  month: 1 | 6;
  lock: boolean;
  specs: Record<RootPkg, string>;
}
const ANY = { modelkit: '', vizlib: '', numpy: '' };
const SCENARIOS: Record<ScenarioKey, Scenario> = {
  jan: { label: 'Instalar en enero', month: 1, lock: false, specs: ANY },
  jun: { label: 'Junio, sin lockfile', month: 6, lock: false, specs: ANY },
  junLock: { label: 'Junio, con el uv.lock', month: 6, lock: true, specs: ANY },
  deep: { label: 'Junio, vizlib>=1.5', month: 6, lock: false, specs: { ...ANY, vizlib: '>=1.5' } },
  conflict: { label: 'Conflicto: numpy>=2', month: 6, lock: false, specs: { ...ANY, vizlib: '>=1.5', numpy: '>=2.0' } },
};

const EN_SCENARIOS: Record<ScenarioKey, string> = {
  jan: 'Install in January', jun: 'June, without a lockfile', junLock: 'June, with uv.lock',
  deep: 'June, vizlib>=1.5', conflict: 'Conflict: numpy>=2',
};
const displayReason = (text: string, en: boolean) => en
  ? text.replace('la raíz', 'root').replace(' exige ', ' requires ').replace(', pero ya se eligió ', ', already chose ').replace(' (cualquiera)', ' (any version)')
  : text;

const rootReqs = (specs: Record<RootPkg, string>): Requirement[] => ROOT_PKGS.map((p) => ({ pkg: p, spec: specs[p], from: 'la raíz' }));

function runResolver(specs: Record<RootPkg, string>, month: number, lock: Record<string, string> | null) {
  return resolveTrace(rootReqs(specs), (pkg) =>
    INDEX[pkg].filter((r) => r.month <= month && (!lock || !(pkg in lock) || lock[pkg] === r.version)),
  );
}

function describe(e: TraceEvent | null, en: boolean): { icon: string; text: string; tone: 'idle' | 'ok' | 'bad' | 'warn' } {
  if (!e) return { icon: '·', text: (en ? "Play the trace to see the resolver start with the root dependencies." : "Pulsa reproducir: el resolvedor empieza por las dependencias de la raíz."), tone: 'idle' };
  switch (e.kind) {
    case 'try':
      return { icon: '?', text: (en ? `Try ${e.pkg} ${e.version}` : `Probar ${e.pkg} ${e.version}`), tone: 'idle' };
    case 'reject':
      return { icon: '✗', text: (en ? `Reject ${e.pkg} ${e.version}: ${displayReason(e.reason, en)}` : `Descartar ${e.pkg} ${e.version}: ${e.reason}`), tone: 'bad' };
    case 'choose':
      return {
        icon: '✓',
        text: (en ? `Choose ${e.pkg} ${e.version}${e.adds.length ? `, adding ${e.adds.map((a) => a.pkg + a.spec).join(', ')}` : ''}` : `Elegir ${e.pkg} ${e.version}${e.adds.length ? `, que añade ${e.adds.map((a) => a.pkg + a.spec).join(', ')}` : ''}`),
        tone: 'ok',
      };
    case 'exhausted':
      return { icon: '!', text: (en ? `No version of ${e.pkg} fits the current choices. Backtrack.` : `Ninguna versión de ${e.pkg} cabe con lo decidido: hay que retroceder`), tone: 'warn' };
    case 'undo':
      return { icon: '↩', text: (en ? `Backtrack, undo ${e.pkg} ${e.version}, and try the next version` : `Retroceder: deshacer ${e.pkg} ${e.version} y probar la siguiente`), tone: 'warn' };
    case 'done':
      return { icon: '✓', text: (en ? "Solution found. Write the lockfile." : "Solución completa: se escribe el lockfile"), tone: 'ok' };
    case 'fail':
      return { icon: '✗', text: (en ? "No valid version combination" : "No existe ninguna combinación válida"), tone: 'bad' };
  }
}

const TONE: Record<'idle' | 'ok' | 'bad' | 'warn', string> = {
  idle: 'var(--ink-3)',
  ok: 'var(--status-good)',
  bad: 'var(--status-critical)',
  warn: 'var(--status-warning)',
};

export default function DependencyResolver({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [scenario, setScenario] = useState<ScenarioKey>('jun');
  const [month, setMonth] = useState<1 | 6>(6);
  const [useLock, setUseLock] = useState(false);
  const [specs, setSpecs] = useState<Record<RootPkg, string>>(ANY);

  // el lockfile de enero: la resolución de enero con las mismas restricciones de la raíz
  const janLock = useMemo(() => runResolver(specs, 1, null).assignment, [specs]);
  const lockActive = useLock && month === 6 && !!janLock;
  const res = useMemo(() => runResolver(specs, month, lockActive ? janLock : null), [specs, month, lockActive, janLock]);
  const total = res.trace.length + 1; // paso 0 = antes de empezar
  const stepper = useStepper(total, { interval: 750, startAtEnd: true });
  const { step, setStep, setPlaying } = stepper;

  const restart = () => {
    setStep(0);
    setPlaying(true);
  };
  // al cambiar el problema, la animación vuelve a empezar
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (key > 0) restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const applyScenario = (k: ScenarioKey) => {
    const s = SCENARIOS[k];
    setScenario(k);
    setMonth(s.month);
    setUseLock(s.lock);
    setSpecs(s.specs);
    setKey((x) => x + 1);
  };

  const board = boardAt(rootReqs(specs), res.trace, step);
  const finished = step >= total - 1;
  const ev = board.last;
  const discovered = new Set<string>([...ROOT_PKGS, ...board.reqs.map((r) => r.pkg)]);

  const reset = () => {
    setScenario('jun');
    setMonth(6);
    setUseLock(false);
    setSpecs(ANY);
    setPlaying(false);
    setKey(0);
    setStep(Number.MAX_SAFE_INTEGER);
  };

  // últimos eventos para el registro
  const logFrom = Math.max(0, step - 5);
  const log = res.trace.slice(logFrom, step).map(event => describe(event, en));

  const changedVsLock =
    finished && res.assignment && janLock && month === 6 ? PKGS.filter((p) => res.assignment![p] && janLock[p] && res.assignment![p] !== janLock[p]) : [];

  const chipStyle = (pkg: string, version: string, published: boolean, inLock: boolean): CSSProperties => {
    const chosen = board.chosen[pkg] === version;
    const trying = board.trying?.pkg === pkg && board.trying.version === version;
    const rejected = board.rejected[pkg]?.[version];
    const base: CSSProperties = {
      ...mono,
      minWidth: '3.1rem',
      padding: '0.2rem 0.45rem',
      borderRadius: 6,
      border: '1.5px solid var(--line-strong)',
      background: 'var(--surface)',
      color: 'var(--ink)',
      textAlign: 'center',
      transition: 'background var(--dur-2), border-color var(--dur-2)',
      position: 'relative',
    };
    if (!published) return { ...base, borderStyle: 'dashed', color: 'var(--ink-3)', background: 'transparent', opacity: 0.6 };
    if (!inLock) return { ...base, color: 'var(--ink-3)', opacity: 0.45 };
    if (chosen) return { ...base, borderColor: 'var(--status-good)', background: soft('var(--status-good)', 22), fontWeight: 700 };
    if (trying) return { ...base, borderColor: 'var(--accent)', background: soft('var(--accent)', 18), boxShadow: '0 0 0 3px var(--accent-soft)' };
    if (rejected) return { ...base, borderColor: soft('var(--status-critical)', 70), color: 'var(--danger-ink)', textDecoration: 'line-through', background: soft('var(--status-critical)', 8) };
    return base;
  };

  const status: { tone: 'good' | 'warn' | 'info'; text: string } | null = !finished
    ? null
    : res.assignment
      ? changedVsLock.length
        ? {
            tone: 'warn',
            text: `${en ? 'Same pyproject.toml, different environment. Compared with the January lockfile, these packages change:' : 'Mismo pyproject.toml, otro entorno: respecto al lockfile de enero cambian'} ${changedVsLock.map((p) => `${p} (${janLock![p]} → ${res.assignment![p]})`).join(', ')}.${
              res.assignment.vizlib === '1.4' ? (en ? " The resolver fell back to vizlib 1.4. It has no upper bound for NumPy, so compatibility with NumPy 2 is uncertain." : " Y vizlib ha retrocedido a 1.4, una versión antigua sin cota superior para numpy: nada garantiza que funcione con numpy 2.") : ''
            }`,
          }
        : lockActive
          ? { tone: 'good', text: (en ? "With the lockfile, June reproduces the January environment even though the index has newer releases." : "Con el lockfile, junio reproduce exactamente el entorno de enero aunque el índice tenga versiones nuevas.") }
          : { tone: 'good', text: (en ? "Solution found. uv.lock records these exact versions." : "Solución encontrada. Este conjunto de versiones exactas es lo que se escribe en uv.lock.") }
      : { tone: 'warn', text: (en ? "No solution fits. The resolver prunes each branch at a conflict and reports the constraints that eliminated candidates." : "No hay solución. El resolvedor ha agotado el árbol de búsqueda (sin enumerar todas las combinaciones: poda en cuanto algo choca) y devuelve las restricciones implicadas.") };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Pick a scenario and play it step by step. Hover over a crossed-out version to see the reason it was rejected." : "Elige un escenario y reprodúcelo paso a paso. Pasa el cursor por una versión tachada para ver por qué se descartó."}
      controls={
        <>
          <Select label={en ? "Scenario" : "Escenario"} value={scenario} options={(Object.keys(SCENARIOS) as ScenarioKey[]).map((k) => ({ value: k, label: en ? EN_SCENARIOS[k] : SCENARIOS[k].label }))} onChange={applyScenario} />
          <Segmented
            label={en ? "Package index as of" : "Índice de paquetes en"}
            value={String(month) as '1' | '6'}
            options={[
              { value: '1', label: (en ? "January" : "enero") },
              { value: '6', label: (en ? "June" : "junio") },
            ]}
            onChange={(v) => {
              setMonth(Number(v) as 1 | 6);
              setKey((x) => x + 1);
            }}
          />
          <ControlGroup title={en ? "Root requirements (pyproject.toml)" : "Restricciones de la raíz (pyproject.toml)"}>
            {ROOT_PKGS.map((p) => (
              <Select
                key={p}
                label={p}
                value={specs[p]}
                options={en ? SPEC_OPTIONS[p].map(option => ({ ...option, label: option.value ? option.label : `${p} (any version)` })) : SPEC_OPTIONS[p]}
                onChange={(v) => {
                  setSpecs((s) => ({ ...s, [p]: v }));
                  setKey((x) => x + 1);
                }}
              />
            ))}
          </ControlGroup>
          <Toggle
            label={en ? "Install from the January uv.lock" : "Instalar desde el uv.lock de enero"}
            checked={useLock}
            onChange={(v) => {
              setUseLock(v);
              setKey((x) => x + 1);
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Candidates tried" : "Candidatos probados"} value={String(board.tried)} />
          <Readout label={en ? "Backtracks" : "Retrocesos"} value={String(board.backtracks)} emphasis={board.backtracks > 0} />
          <Readout label={en ? "Current decisions" : "Decisiones vigentes"} value={String(board.stack.length)} />
          {useLock && month === 1 && (
            <Callout tone="info">
              <RichText text={en ? "This January resolution creates the initial lockfile." : "En enero el lockfile aún no existe: es esta resolución la que lo crea."} />
            </Callout>
          )}
          {useLock && month === 6 && !janLock && (
            <Callout tone="warn">
              <RichText text={en ? "These constraints make the January resolution fail, so there is no January lockfile to use." : "Con estas restricciones la resolución de enero falla, así que no hay lockfile de enero que usar."} />
            </Callout>
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        {/* pila de decisiones */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem', minHeight: 28, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <span style={{ marginRight: '0.2rem' }}>{en ? "Decisions:" : "Decisiones:"}</span>
          {board.stack.length === 0 && <span style={{ color: 'var(--ink-3)', fontWeight: 500 }}>{en ? "none yet" : "ninguna todavía"}</span>}
          {board.stack.map((d, i) => (
            <span key={d.pkg} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              {i > 0 && <span style={{ color: 'var(--ink-3)' }}>›</span>}
              <span style={{ ...mono, padding: '0.1rem 0.4rem', borderRadius: 5, background: soft('var(--status-good)', 18), color: 'var(--ink)' }}>
                {d.pkg} {d.version}
              </span>
            </span>
          ))}
          {board.trying && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              {board.stack.length > 0 && <span style={{ color: 'var(--ink-3)' }}>›</span>}
              <span style={{ ...mono, padding: '0.1rem 0.4rem', borderRadius: 5, border: '1.5px solid var(--accent)', color: 'var(--ink)' }}>
                {board.trying.pkg} {board.trying.version}?
              </span>
            </span>
          )}
        </div>

        {/* una fila por paquete */}
        <div style={{ display: 'grid', gap: '0.45rem' }}>
          {PKGS.map((pkg) => {
            const known = discovered.has(pkg);
            const reqsOn = board.reqs.filter((r) => r.pkg === pkg && r.spec);
            const isRoot = (ROOT_PKGS as readonly string[]).includes(pkg);
            return (
              <div
                key={pkg}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr)',
                  gap: '0.3rem',
                  padding: '0.5rem 0.6rem',
                  borderRadius: 8,
                  border: '1px solid var(--line)',
                  background: board.chosen[pkg] ? soft('var(--status-good)', 6) : 'var(--surface-2)',
                  opacity: known ? 1 : 0.5,
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.35rem 0.6rem', minWidth: 0 }}>
                  <span style={{ font: '700 0.86rem var(--font-mono)', color: 'var(--ink)' }}>{pkg}</span>
                  <span style={{ font: '500 0.7rem var(--font-sans)', color: 'var(--ink-3)' }}>{isRoot ? (en ? "direct dependency" : "dependencia directa") : known ? (en ? "transitive dependency" : "dependencia indirecta") : (en ? "undiscovered" : "aún no descubierto")}</span>
                  {board.chosen[pkg] && <StatusPill status="ok">{`${pkg} == ${board.chosen[pkg]}`}</StatusPill>}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                  {INDEX[pkg].map((r) => {
                    const published = r.month <= month;
                    const inLock = !lockActive || !janLock || !(pkg in janLock) || janLock[pkg] === r.version;
                    const why = board.rejected[pkg]?.[r.version];
                    const title = !published ? (en ? "Unpublished in January" : "Aún no publicada en enero") : !inLock ? (en ? "Excluded: the lockfile pins another version" : "Excluida: el lockfile fija otra versión") : (why ? displayReason(why, en) : `${pkg} ${r.version}: ${Object.entries(r.deps).map(([d, s]) => d + s).join(', ') || (en ? "no dependencies" : "sin dependencias")}`);
                    return (
                      <span key={r.version} style={chipStyle(pkg, r.version, published, inLock)} title={title}>
                        {r.version}
                        {r.month === 6 && published && (
                          <span aria-label={en ? "published in June" : "publicada en junio"} style={{ position: 'absolute', top: -6, right: -5, width: 9, height: 9, borderRadius: 9, background: 'var(--viz-2)', border: '1.5px solid var(--surface)' }} />
                        )}
                      </span>
                    );
                  })}
                </div>
                {reqsOn.length > 0 && (
                  <div style={{ ...mono, fontSize: '0.7rem', color: 'var(--ink-2)', display: 'flex', flexWrap: 'wrap', gap: '0.15rem 0.7rem' }}>
                    {reqsOn.map((r, i) => {
                      const bad = board.chosen[pkg] ? !satisfies(board.chosen[pkg], r.spec) : false;
                      return (
                        <span key={i} style={{ color: bad ? 'var(--danger-ink)' : undefined }}>
                          {r.spec} <span style={{ color: 'var(--ink-3)' }}>({displayReason(r.from, en)})</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* registro */}
        <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.45rem 0.6rem', background: 'var(--surface-sunken)', minHeight: 132, minWidth: 0 }} aria-live="polite">
          {log.length === 0 && <div style={{ font: '500 0.76rem var(--font-sans)', color: 'var(--ink-3)' }}>{describe(null, en).text}</div>}
          {log.map((l, i) => {
            const current = i === log.length - 1;
            return (
              <div key={logFrom + i} style={{ display: 'grid', gridTemplateColumns: '1.1rem minmax(0, 1fr)', gap: '0.3rem', font: `${current ? 650 : 450} 0.76rem/1.45 var(--font-sans)`, color: current ? 'var(--ink)' : 'var(--ink-3)' }}>
                <span style={{ color: TONE[l.tone], fontWeight: 700, textAlign: 'center' }}>{l.icon}</span>
                <span>{l.text}</span>
              </div>
            );
          })}
        </div>

        {/* resultado */}
        {finished && res.assignment && (
          <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.5rem 0.7rem', background: 'var(--surface)', minWidth: 0 }}>
            <div style={{ font: '650 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{en ? "uv.lock (exact package versions)" : "uv.lock (resumen: versión exacta de cada paquete)"}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))', gap: '0.35rem 0.8rem' }}>
              {PKGS.filter((p) => res.assignment![p]).map((p) => {
                const changed = changedVsLock.includes(p as (typeof PKGS)[number]);
                return (
                  <span key={p} style={{ ...mono, display: 'grid', color: changed ? 'var(--danger-ink)' : 'var(--ink)' }}>
                    <span>
                      {p} == {res.assignment![p]}
                    </span>
                    {changed && <span style={{ color: 'var(--ink-3)', fontSize: '0.7rem' }}>{en ? 'in January:' : 'en enero:'} {janLock![p]}</span>}
                  </span>
                );
              })}
            </div>
          </div>
        )}
        {finished && !res.assignment && (
          <div style={{ border: `1px solid ${soft('var(--status-critical)', 50)}`, borderRadius: 8, padding: '0.5rem 0.7rem', background: soft('var(--status-critical)', 6), minWidth: 0 }}>
            <div style={{ font: '650 0.74rem var(--font-sans)', color: 'var(--danger-ink)', marginBottom: '0.25rem' }}>{en ? "Constraints that ruled out candidates" : "Restricciones que han descartado candidatos"}</div>
            {res.conflicts.map((c) => (
              <div key={c} style={{ ...mono, color: 'var(--ink)' }}>
                {displayReason(c, en)}
              </div>
            ))}
          </div>
        )}

        <Player stepper={stepper} label={(s) => (en ? `step ${s} / ${total - 1}` : `paso ${s} / ${total - 1}`)} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.9rem', font: '500 0.7rem var(--font-sans)', color: 'var(--ink-3)' }}>
          <span>
            <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: 'var(--viz-2)', marginRight: 4, verticalAlign: 'middle' }} />
            {en ? 'published in June' : 'publicada en junio'}
          </span>
          <span>{en ? 'versions from newest to oldest' : 'versiones de la más nueva a la más antigua'}</span>
        </div>
      </div>
    </Widget>
  );
}
