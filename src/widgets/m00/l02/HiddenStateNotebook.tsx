import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Play, Pencil, Trash2 } from 'lucide-react';
import { Widget, Button, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { PyCode, freshness, pyFloat, pyRepr, type CleanProvenance, type HistoryItem, type PyVal } from './lib';

/* ------------------------------------------------------------------ */
/* Las seis celdas: cada versión es un trozo de Python y su semántica   */
/* ------------------------------------------------------------------ */

interface Binding {
  v: PyVal;
  repr: string;
}
type Env = Record<string, Binding>;
interface Output {
  kind: 'result' | 'stream' | 'error';
  text: string;
}
interface Outcome {
  reads: string[];
  writes: Record<string, Binding>;
  out?: Output;
}
type Getter = (name: string) => PyVal;
interface Version {
  src: string;
  body: (get: Getter) => { writes?: Record<string, Binding>; out?: Output };
}
interface CellDef {
  id: string;
  label: string;
  versions: Version[];
}

const list = (xs: number[]): Binding => ({ v: xs, repr: pyRepr(xs) });
const int = (n: number): Binding => ({ v: n, repr: String(n) });
const float = (x: number): Binding => ({ v: x, repr: pyFloat(x) });

const CELLS: CellDef[] = [
  { id: 'c1', label: '1', versions: [{ src: 'x = [2.0, 4.0, 6.0, 8.0]', body: () => ({ writes: { x: list([2, 4, 6, 8]) } }) }] },
  {
    id: 'c2',
    label: '2',
    versions: [
      { src: 'escala = 2', body: () => ({ writes: { escala: int(2) } }) },
      { src: 'escala = 4', body: () => ({ writes: { escala: int(4) } }) },
    ],
  },
  {
    id: 'c3',
    label: '3',
    versions: [
      {
        src: 'x = [v / escala for v in x]',
        body: (get) => {
          // Python evalúa primero el iterable (x) y después escala, dentro de la comprensión
          const x = get('x') as number[];
          const e = get('escala') as number;
          return { writes: { x: list(x.map((v) => v / e)) } };
        },
      },
    ],
  },
  {
    id: 'c4',
    label: '4',
    versions: [
      {
        src: 'media = sum(x) / len(x)\nmedia',
        body: (get) => {
          const x = get('x') as number[];
          const m = x.reduce((s, v) => s + v, 0) / x.length;
          return { writes: { media: float(m) }, out: { kind: 'result', text: pyFloat(m) } };
        },
      },
    ],
  },
  { id: 'c5', label: '5', versions: [{ src: 'escala = 10  # prueba rápida', body: () => ({ writes: { escala: int(10) } }) }] },
  {
    id: 'c6',
    label: '6',
    versions: [
      {
        src: 'print("media =", media)',
        body: (get) => ({ out: { kind: 'stream', text: `media = ${pyFloat(get('media') as number)}` } }),
      },
    ],
  },
];
const CELL = Object.fromEntries(CELLS.map((c) => [c.id, c])) as Record<string, CellDef>;

class NameErr extends Error {
  constructor(public missing: string) {
    super(missing);
  }
}

/** Ejecuta una versión de celda sobre un entorno: registra lo que lee, lo que escribe y su salida. */
function execute(v: Version, env: Env): Outcome {
  const reads: string[] = [];
  const get: Getter = (n) => {
    reads.push(n);
    if (!(n in env)) throw new NameErr(n);
    return env[n].v;
  };
  try {
    const r = v.body(get);
    return { reads, writes: r.writes ?? {}, out: r.out };
  } catch (e) {
    if (e instanceof NameErr) return { reads, writes: {}, out: { kind: 'error', text: `NameError: name '${e.missing}' is not defined` } };
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* Estado completo: documento, kernel e historial                       */
/* ------------------------------------------------------------------ */

interface ExecItem {
  restart?: false;
  cellId: string;
  version: number;
  reads: string[];
  writes: string[];
  count: number;
}
type Hist = ExecItem | { restart: true };

interface CellView {
  lastExec?: number; // índice en el historial
  out?: Output;
  count?: number;
}

interface NbState {
  version: Record<string, number>; // versión actual del texto de cada celda
  deleted: string[];
  env: Env;
  envBy: Record<string, number>; // índice de la ejecución que escribió cada nombre
  history: Hist[];
  counter: number; // próximo número de ejecución
  views: Record<string, CellView>;
  before: Record<string, string>; // salidas anteriores que cambiaron al reiniciar y ejecutar todo
}

function runCell(s: NbState, id: string): NbState {
  const ver = s.version[id];
  const res = execute(CELL[id].versions[ver], s.env);
  const t = s.history.length;
  const env = { ...s.env, ...res.writes };
  const envBy = { ...s.envBy };
  for (const k of Object.keys(res.writes)) envBy[k] = t;
  const item: ExecItem = { cellId: id, version: ver, reads: res.reads, writes: Object.keys(res.writes), count: s.counter };
  return {
    ...s,
    env,
    envBy,
    history: [...s.history, item],
    counter: s.counter + 1,
    views: { ...s.views, [id]: { lastExec: t, out: res.out, count: s.counter } },
    before: {},
  };
}

function restart(s: NbState): NbState {
  return { ...s, env: {}, envBy: {}, history: [...s.history, { restart: true }], counter: 1, before: {} };
}

const docOrder = (s: NbState) => CELLS.filter((c) => !s.deleted.includes(c.id)).map((c) => c.id);

/** Reiniciar y ejecutar todo: se detiene en el primer error, como un kernel con stop_on_error. */
function restartRunAll(s: NbState): NbState {
  const prevOut: Record<string, string> = {};
  for (const id of docOrder(s)) prevOut[id] = s.views[id]?.out?.text ?? '';
  let n = restart(s);
  n = { ...n, views: {} };
  let failed = false;
  for (const id of docOrder(s)) {
    if (failed) continue;
    n = runCell(n, id);
    if (n.views[id].out?.kind === 'error') failed = true;
  }
  const before: Record<string, string> = {};
  for (const id of docOrder(s)) {
    const now = n.views[id]?.out?.text ?? '';
    if (prevOut[id] && now !== prevOut[id]) before[id] = prevOut[id];
  }
  return { ...n, before };
}

/** Ejecución limpia del documento actual: estado final y procedencia de cada lectura. */
function cleanRun(s: NbState): { env: Env; prov: CleanProvenance; out: Record<string, Output | undefined> } {
  let env: Env = {};
  const writer: Record<string, string> = {};
  const prov: CleanProvenance = {};
  const out: Record<string, Output | undefined> = {};
  for (const id of docOrder(s)) {
    const res = execute(CELL[id].versions[s.version[id]], env);
    prov[id] = Object.fromEntries(res.reads.map((x) => [x, writer[x] ?? null]));
    out[id] = res.out;
    env = { ...env, ...res.writes };
    for (const k of Object.keys(res.writes)) writer[k] = id;
    if (res.out?.kind === 'error') break;
  }
  return { env, prov, out };
}

function initial(): NbState {
  let s: NbState = { version: { c1: 0, c2: 0, c3: 0, c4: 0, c5: 0, c6: 0 }, deleted: [], env: {}, envBy: {}, history: [], counter: 1, views: {}, before: {} };
  // la historia de partida: todo en orden... salvo la celda 3, que se ejecutó dos veces
  for (const id of ['c1', 'c2', 'c3', 'c3', 'c4', 'c6']) s = runCell(s, id);
  return s;
}

/* ------------------------------------------------------------------ */
/* Presentación                                                         */
/* ------------------------------------------------------------------ */

const C_FRESH = 'var(--viz-3)';
const C_STALE = 'var(--viz-4)';
const C_ERR = 'var(--danger-ink)';

const iconBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 26,
  height: 26,
  borderRadius: 6,
  border: '1px solid var(--line)',
  background: 'var(--surface)',
  color: 'var(--ink-2)',
  cursor: 'pointer',
  padding: 0,
};

function Badge({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-block',
        fontSize: 'var(--text-xs)',
        lineHeight: 1.3,
        padding: '0.05rem 0.4rem',
        borderRadius: 999,
        border: `1px solid color-mix(in srgb, ${color} 55%, transparent)`,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        color: 'var(--ink)',
        marginRight: '0.3rem',
        marginTop: '0.25rem',
      }}
    >
      {children}
    </span>
  );
}

/**
 * Interactivo 1 de m00-l02: el notebook con trampa.
 * Seis celdas y el estado del kernel al lado. El lector ejecuta en cualquier orden, edita la celda 2 y borra celdas;
 * cada salida se marca como reproducible o no según la procedencia de lo que leyó (la definición de la lección).
 * «Reiniciar y ejecutar todo» enseña qué resultados no sobreviven a una ejecución limpia.
 */
export default function HiddenStateNotebook({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [s, setS] = useState<NbState>(initial);

  const clean = useMemo(() => cleanRun(s), [s]);
  const fresh = useMemo(() => {
    const cur: Record<string, number | undefined> = {};
    for (const id of docOrder(s)) cur[id] = s.version[id];
    return freshness(s.history as HistoryItem[], cur, clean.prov);
  }, [s, clean]);

  const order = docOrder(s);
  const statusOf = (id: string): 'none' | 'fresh' | 'stale' | 'error' => {
    const v = s.views[id];
    if (v?.lastExec === undefined) return 'none';
    if (!fresh[v.lastExec]) return 'stale';
    return v.out?.kind === 'error' ? 'error' : 'fresh';
  };
  const staleCells = order.filter((id) => statusOf(id) === 'stale');

  // estado del kernel frente al de la ejecución limpia
  const names = Array.from(new Set([...Object.keys(s.env), ...Object.keys(clean.env)])).sort();
  const sameState = names.every((k) => s.env[k]?.repr === clean.env[k]?.repr);
  // ¿falla la ejecución limpia? (por ejemplo, tras borrar la celda que definía un nombre)
  const cleanFail = order.find((id) => clean.out[id]?.kind === 'error');

  // contadores leídos de arriba abajo
  const counts = order.map((id) => s.views[id]?.count);
  const shown = counts.filter((c): c is number => c !== undefined);
  const increasing = shown.every((c, i) => i === 0 || c > shown[i - 1]);
  const maxCount = s.counter - 1;
  const gaps = maxCount - shown.length;
  const countsText = counts.map((c) => (c === undefined ? '·' : String(c))).join(', ');
  const lastRestart = s.history.map((h) => !!h.restart).lastIndexOf(true);
  // contadores que proceden de un kernel anterior al último reinicio: no dicen nada del kernel actual
  const fromOldKernel = order.some((id) => s.views[id]?.lastExec !== undefined && s.views[id].lastExec! < lastRestart);
  // celdas cuyo texto cambió después de su última ejecución: el certificado de los contadores no se aplica
  const anyEdited = order.some((id) => {
    const t = s.views[id]?.lastExec;
    return t !== undefined && (s.history[t] as ExecItem).version !== s.version[id];
  });
  const countsReading =
    shown.length === 0
      ? 'sin ejecutar'
      : fromOldKernel
        ? 'de un kernel anterior'
        : !increasing
          ? 'fuera de orden'
          : gaps > 0
            ? `${gaps} ejecución${gaps > 1 ? 'es' : ''} oculta${gaps > 1 ? 's' : ''}`
            : shown.length < order.length
              ? 'incompleta'
              : anyEdited
                ? 'sin huecos, pero con ediciones'
                : 'limpia';

  const englishCounts: Record<string, string> = {
    'sin ejecutar': 'unrun',
    'de un kernel anterior': 'from a previous kernel',
    'fuera de orden': 'out of order',
    incompleta: 'incomplete',
    'sin huecos, pero con ediciones': 'no gaps, with edits',
    limpia: 'clean',
  };
  const hiddenExecutions = `${gaps} hidden ${gaps === 1 ? 'execution' : 'executions'}`;

  const execLabel = (t: number) => {
    const h = s.history[t] as ExecItem;
    return `[${h.count}] ${en ? 'cell' : 'celda'} ${CELL[h.cellId].label}${s.deleted.includes(h.cellId) ? (en ? " (deleted)" : " (borrada)") : ''}`;
  };

  const visibleHistory = s.history.map((h, t) => ({ h, t })).filter(({ t }) => t > lastRestart);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Run cells in any order (▶), edit cell 2 (✎), or delete a cell. Then select Restart and run all." : "Ejecuta celdas en cualquier orden (▶), cambia el texto de la celda 2 (✎) o borra alguna. Después pulsa «Reiniciar y ejecutar todo»."}
      onReset={() => setS(initial())}
      controls={
        <>
          <ControlGroup title="Kernel">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button onClick={() => setS((p) => restart(p))} title={en ? "Clear kernel memory while keeping the displayed outputs" : "Vacía la memoria del kernel; las salidas siguen en pantalla"}>
                {en ? 'Restart kernel' : 'Reiniciar kernel'}
              </Button>
              <Button variant="primary" onClick={() => setS((p) => restartRunAll(p))}>
                {en ? 'Restart and run all' : 'Reiniciar y ejecutar todo'}
              </Button>
              {s.deleted.length > 0 && (
                <Button onClick={() => setS((p) => ({ ...p, deleted: [] }))}>{en ? 'Restore deleted cells' : 'Restaurar celdas borradas'} ({s.deleted.length})</Button>
              )}
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Counters from top to bottom" : "Contadores de arriba abajo"} value={countsText} />
          <Readout
            label={en ? "What the counters show" : "Lectura de los contadores"}
            value={en ? englishCounts[countsReading] ?? hiddenExecutions : countsReading}
            emphasis={shown.length > 0 && countsReading !== 'limpia' && countsReading !== 'incompleta'}
          />
          <Readout label={en ? "Unreproducible outputs" : "Salidas no reproducibles"} value={String(staleCells.length)} color={staleCells.length ? C_STALE : undefined} emphasis={staleCells.length > 0} />
          {cleanFail ? (
            <Callout tone="warn">
              <RichText text={(en ? `A clean run fails in cell ${CELL[cleanFail].label} (\`${clean.out[cleanFail]!.text}\`). Reproducing the notebook as written is impossible.` : `Una ejecución limpia falla en la celda ${CELL[cleanFail].label} (\`${clean.out[cleanFail]!.text}\`): tal como está escrito, el notebook no se puede reproducir.`)} />
            </Callout>
          ) : sameState && staleCells.length === 0 ? (
            <Callout tone="good">
              <RichText text={en ? "Kernel state matches what a clean run of the notebook from top to bottom would produce." : "El kernel contiene exactamente lo que daría ejecutar el notebook de arriba abajo en un kernel limpio."} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText
                text={
                  sameState
                    ? (en ? "The variables match a clean run, while some displayed outputs cannot be reproduced." : "Las variables coinciden con una ejecución limpia, pero hay salidas en pantalla que no se reproducirían.")
                    : Object.keys(s.env).length === 0
                      ? (en ? "Kernel memory is empty. The screen still shows the outputs from a previous kernel with no visible marker." : "La memoria del kernel está vacía, pero las salidas siguen en pantalla: las produjo un kernel anterior y nada lo indica.")
                      : (en ? "The kernel contains hidden state that the notebook source does not reproduce." : "El kernel guarda un estado que el texto del notebook no produce: estado oculto.")
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))', gap: '0.9rem 1.1rem', alignItems: 'start' }}>
        {/* ---------------- el notebook ---------------- */}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', margin: '0 0 0.4rem' }}>
            {en ? "Notebook (what you read)" : "Notebook (lo que lees)"}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {order.map((id) => {
              const cell = CELL[id];
              const ver = s.version[id];
              const view = s.views[id];
              const st = statusOf(id);
              const ranVersion = view?.lastExec !== undefined ? (s.history[view.lastExec] as ExecItem).version : undefined;
              const edited = ranVersion !== undefined && ranVersion !== ver;
              const bar = st === 'fresh' ? C_FRESH : st === 'stale' ? C_STALE : st === 'error' ? C_ERR : 'var(--line)';
              return (
                <div
                  key={id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2.6rem minmax(0, 1fr) auto',
                    gap: '0.15rem 0.4rem',
                    alignItems: 'start',
                    borderLeft: `4px solid ${bar}`,
                    borderRadius: 6,
                    background: 'var(--surface-2)',
                    padding: '0.35rem 0.4rem 0.35rem 0.3rem',
                    minWidth: 0,
                  }}
                >
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', paddingTop: '0.2rem', textAlign: 'right' }}>
                    [{view?.count ?? ' '}]:
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'baseline', minWidth: 0 }}>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', flex: 'none' }}>{cell.label}</span>
                      <div style={{ overflowX: 'auto', minWidth: 0, fontSize: '0.8rem', lineHeight: 1.45, padding: '0.1rem 0' }}>
                        <PyCode src={cell.versions[ver].src} style={{ whiteSpace: 'pre-wrap' }} />
                      </div>
                    </div>
                    {view?.out && (
                      <div
                        style={{
                          marginTop: '0.2rem',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.76rem',
                          color: view.out.kind === 'error' ? C_ERR : 'var(--ink-2)',
                          background: view.out.kind === 'error' ? 'color-mix(in srgb, var(--danger-ink) 8%, transparent)' : 'transparent',
                          borderRadius: 4,
                          padding: view.out.kind === 'error' ? '0.1rem 0.3rem' : 0,
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {view.out.kind === 'result' && <span style={{ color: 'var(--ink-3)' }}>Out[{view.count}]: </span>}
                        {view.out.text}
                      </div>
                    )}
                    <div>
                      {st === 'stale' && <Badge color={C_STALE}>{edited ? (en ? "output from earlier text" : "salida de un texto anterior") : (en ? "unreproducible" : "no reproducible")}</Badge>}
                      {edited && st !== 'stale' && <Badge color={C_STALE}>{en ? "edited and unrun" : "editada sin ejecutar"}</Badge>}
                      {s.before[id] !== undefined && (
                        <Badge color="var(--viz-7)">
                          {en ? 'before' : 'antes'}: <span style={{ fontFamily: 'var(--font-mono)' }}>{s.before[id]}</span>
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button type="button" style={iconBtn} aria-label={(en ? `Run cell ${cell.label}` : `Ejecutar la celda ${cell.label}`)} title={en ? "Run" : "Ejecutar"} onClick={() => setS((p) => runCell(p, id))}>
                      <Play size={13} aria-hidden="true" />
                    </button>
                    {cell.versions.length > 1 && (
                      <button
                        type="button"
                        style={iconBtn}
                        aria-label={(en ? `Edit the source of cell ${cell.label}` : `Cambiar el texto de la celda ${cell.label}`)}
                        title={en ? "Edit" : "Editar"}
                        onClick={() => setS((p) => ({ ...p, version: { ...p.version, [id]: (p.version[id] + 1) % cell.versions.length }, before: {} }))}
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      style={iconBtn}
                      aria-label={(en ? `Delete cell ${cell.label}` : `Borrar la celda ${cell.label}`)}
                      title={en ? "Delete" : "Borrar"}
                      onClick={() => setS((p) => ({ ...p, deleted: [...p.deleted, id], before: {} }))}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ---------------- el kernel ---------------- */}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', margin: '0 0 0.4rem' }}>
            {en ? "Kernel (what is in memory)" : "Kernel (lo que hay en memoria)"}
          </div>
          <div style={{ border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', background: 'var(--surface)' }}>
            <table style={{ display: 'table', width: '100%', margin: 0, borderCollapse: 'collapse', fontSize: '0.78rem', tableLayout: 'fixed' }}>
              <thead>
                <tr style={{ background: 'var(--surface-2)', color: 'var(--ink-3)', textAlign: 'left' }}>
                  <th style={{ padding: '0.3rem 0.45rem', fontWeight: 600, width: '24%' }}>{en ? "name" : "nombre"}</th>
                  <th style={{ padding: '0.3rem 0.45rem', fontWeight: 600 }}>{en ? "value" : "valor"}</th>
                  <th style={{ padding: '0.3rem 0.3rem', fontWeight: 600, width: '23%', textAlign: 'center', whiteSpace: 'nowrap' }}>{en ? "clean?" : "¿limpio?"}</th>
                </tr>
              </thead>
              <tbody>
                {names.map((k) => {
                  const b = s.env[k];
                  const c = clean.env[k];
                  const same = b?.repr === c?.repr;
                  return (
                    <tr key={k} style={{ borderTop: '1px solid var(--line)' }}>
                      <td style={{ padding: '0.3rem 0.45rem', fontFamily: 'var(--font-mono)', verticalAlign: 'top' }}>{k}</td>
                      <td style={{ padding: '0.3rem 0.45rem', verticalAlign: 'top', minWidth: 0 }}>
                        {b ? (
                          <>
                            <div style={{ fontFamily: 'var(--font-mono)', overflowWrap: 'anywhere' }}>{b.repr}</div>
                            <div style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>{en ? 'from' : 'de'} {execLabel(s.envBy[k])}</div>
                          </>
                        ) : (
                          <span style={{ color: 'var(--ink-3)', fontStyle: 'italic' }}>{en ? "missing" : "no existe"}</span>
                        )}
                        {!same && (
                          <div style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>
                            {en ? 'clean' : 'limpio'}: <span style={{ fontFamily: 'var(--font-mono)' }}>{c ? c.repr : en ? 'missing' : 'no existe'}</span>
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '0.3rem 0.45rem', textAlign: 'center', verticalAlign: 'top', color: same ? C_FRESH : C_STALE, fontWeight: 700 }}>
                        {same ? '=' : '≠'}
                      </td>
                    </tr>
                  );
                })}
                {names.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ padding: '0.5rem', color: 'var(--ink-3)', fontStyle: 'italic' }}>
                      {en ? 'empty memory' : 'memoria vacía'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', margin: '0.8rem 0 0.35rem' }}>
            {en ? "History since the last restart" : "Historial desde el último arranque"}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
            {visibleHistory.length === 0 && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{en ? "no executions" : "ninguna ejecución"}</span>}
            {visibleHistory.map(({ h, t }) => {
              const e = h as ExecItem;
              const col = fresh[t] ? C_FRESH : C_STALE;
              return (
                <span
                  key={t}
                  title={fresh[t] ? (en ? "reproducible execution" : "ejecución fresca") : (en ? "execution that differs from a clean run" : "ejecución que no reproduce la ejecución limpia")}
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    padding: '0.1rem 0.35rem',
                    borderRadius: 5,
                    border: `1px solid ${col}`,
                    background: `color-mix(in srgb, ${col} 14%, transparent)`,
                    color: 'var(--ink)',
                    textDecoration: s.deleted.includes(e.cellId) ? 'line-through' : 'none',
                  }}
                >
                  {e.count}→c{CELL[e.cellId].label}
                </span>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem', marginTop: '0.6rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            <span>
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_FRESH, marginRight: 4, verticalAlign: '-1px' }} />
              reproducible
            </span>
            <span>
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_STALE, marginRight: 4, verticalAlign: '-1px' }} />
              {en ? 'unreproducible' : 'no reproducible'}
            </span>
            <span>
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: C_ERR, marginRight: 4, verticalAlign: '-1px' }} />
              error
            </span>
          </div>
        </div>
      </div>
    </Widget>
  );
}
