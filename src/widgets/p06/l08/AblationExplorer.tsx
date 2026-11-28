import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Select, Slider, Readout, LineChart, num, fmtCount, useNarrow } from '@/widgets/kit';
import recorded from './ablaciones-corta.json';

type Checkpoint = { tokens: number; val_loss: number };
type Run = { variant: string; seed: number; checkpoints: Checkpoint[]; lr?: number; config?: Record<string, unknown> };
type Data = { runs: Run[]; protocol?: Record<string, unknown>; selection?: Record<string, unknown> };
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const record = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);

function parseData(value: unknown, english = false): Data {
  if (!record(value) || !Array.isArray(value.runs) || !value.runs.length || value.runs.length > 620) throw new Error(english ? 'runs must be an array of 1 to 620 runs.' : 'runs debe ser un array de 1 a 620 ejecuciones.');
  for (const key of ['protocol', 'selection'] as const) if (value[key] != null && !record(value[key])) throw new Error(english ? `${key} must be an object.` : `${key} debe ser un objeto.`);
  const keys = new Set<string>();
  const counts = new Map<string, number>();
  const runs = value.runs.map((item: unknown, i: number): Run => {
    if (!record(item) || typeof item.variant !== 'string' || !item.variant.trim() || item.variant.length > 120 || !Number.isSafeInteger(item.seed) || !Array.isArray(item.checkpoints) || !item.checkpoints.length || item.checkpoints.length > 10000) throw new Error(english ? `Run ${i + 1}: variant, integer seed, and nonempty checkpoints are required.` : `Ejecución ${i + 1}: se necesitan variant, seed entero y checkpoints no vacío.`);
    const variant = item.variant.trim();
    const seed = item.seed as number;
    const key = JSON.stringify([variant, seed]);
    if (keys.has(key)) throw new Error(english ? `Multiple runs of ${variant} use seed ${seed}; export only the selected rate.` : `Hay más de una ejecución de ${variant} con semilla ${seed}; exporta solo la tasa seleccionada.`);
    keys.add(key);
    counts.set(variant, (counts.get(variant) ?? 0) + 1);
    if (counts.get(variant)! > 31) throw new Error(english ? 'At most 31 seeds are allowed per variant.' : 'Se admiten hasta 31 semillas por variante.');
    if (item.lr != null && (!finite(item.lr) || item.lr <= 0)) throw new Error(english ? `Rate for ${variant} must be positive and finite.` : `La tasa de ${variant} debe ser positiva y finita.`);
    if (item.config != null && !record(item.config)) throw new Error(english ? `config for ${variant} must be an object.` : `config de ${variant} debe ser un objeto.`);
    const checkpoints = item.checkpoints.map((p: unknown): Checkpoint => {
      if (!record(p) || !Number.isSafeInteger(p.tokens) || (p.tokens as number) < 0 || !finite(p.val_loss) || p.val_loss < 0) throw new Error(english ? `Each ${variant} checkpoint needs a nonnegative integer tokens and finite nonnegative val_loss.` : `Cada checkpoint de ${variant} necesita tokens entero no negativo y val_loss finita no negativa.`);
      return { tokens: p.tokens as number, val_loss: p.val_loss };
    }).sort((a: Checkpoint, b: Checkpoint) => a.tokens - b.tokens);
    if (checkpoints.some((p: Checkpoint, j: number) => j > 0 && p.tokens === checkpoints[j - 1].tokens)) throw new Error(english ? `Duplicate tokens in ${variant}, seed ${seed}.` : `Tokens duplicados en ${variant}, semilla ${seed}.`);
    return { variant, seed, checkpoints, lr: item.lr as number | undefined, config: item.config as Record<string, unknown> | undefined };
  });
  return { runs, protocol: value.protocol as Record<string, unknown> | undefined, selection: value.selection as Record<string, unknown> | undefined };
}

// Cuantiles bilaterales 95 % de t para 1 a 30 grados de libertad.
const T95 = [12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.3060, 2.2622, 2.2281, 2.2010, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.0930, 2.0860, 2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452, 2.0423];

type Summary = { variant: string; n: number; mean: number | null; lo: number | null; hi: number | null; diffs: { seed: number; difference: number }[] };

/** Diferencias emparejadas por semilla de una variante frente a la referencia en un checkpoint exacto. */
function paired(runs: Run[], baseline: string, variant: string, tokens: number | undefined): Summary {
  const diffs = tokens === undefined ? [] : runs.filter(r => r.variant === variant).flatMap(run => {
    const other = runs.find(r => r.variant === baseline && r.seed === run.seed);
    const a = run.checkpoints.find(p => p.tokens === tokens);
    const b = other?.checkpoints.find(p => p.tokens === tokens);
    return a && b ? [{ seed: run.seed, difference: a.val_loss - b.val_loss }] : [];
  }).sort((a, b) => a.seed - b.seed);
  const n = diffs.length;
  const mean = n ? diffs.reduce((s, p) => s + p.difference, 0) / n : null;
  const sd = mean !== null && n >= 2 ? Math.sqrt(diffs.reduce((s, p) => s + (p.difference - mean) ** 2, 0) / (n - 1)) : null;
  const margin = sd !== null ? T95[Math.min(n - 2, T95.length - 1)] * sd / Math.sqrt(n) : null;
  return { variant, n, mean, lo: mean !== null && margin !== null ? mean - margin : null, hi: mean !== null && margin !== null ? mean + margin : null, diffs };
}

const BUNDLED = parseData(recorded);
const BUNDLED_SOURCE = 'ejecución corta de verificación incluida (150 pasos por ejecución)';
const pickDefaults = (d: Data) => {
  const names = [...new Set(d.runs.map(r => r.variant))];
  const base = names.includes('base') ? 'base' : names[0];
  const variant = names.includes('moderno') ? 'moderno' : names.find(n => n !== base) ?? base;
  const steps = [...new Set(d.runs.flatMap(r => r.checkpoints.map(p => p.tokens)))];
  return { base, variant, index: Math.max(0, steps.length - 1) };
};
const INITIAL = pickDefaults(BUNDLED);

/** Curvas por semilla y diferencias emparejadas frente a la referencia, con intervalos t. */
export default function AblationExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [data, setData] = useState<Data>(BUNDLED);
  const [source, setSource] = useState(BUNDLED_SOURCE);
  const [baseline, setBaseline] = useState(INITIAL.base);
  const [variant, setVariant] = useState(INITIAL.variant);
  const [seed, setSeed] = useState('all');
  const [index, setIndex] = useState(INITIAL.index);
  const [error, setError] = useState('');
  const narrow = useNarrow();
  const variants = useMemo(() => [...new Set(data.runs.map(r => r.variant))], [data]);
  const steps = useMemo(() => [...new Set(data.runs.flatMap(r => r.checkpoints.map(p => p.tokens)))].sort((a, b) => a - b), [data]);
  const selectedIndex = Math.min(index, Math.max(0, steps.length - 1));
  const tokens = steps[selectedIndex];
  const visible = useMemo(() => data.runs.filter(r => (r.variant === baseline || r.variant === variant) && (seed === 'all' || String(r.seed) === seed)), [data, baseline, variant, seed]);
  const seeds = useMemo(() => [...new Set(data.runs.filter(r => r.variant === baseline || r.variant === variant).map(r => r.seed))].sort((a, b) => a - b), [data, baseline, variant]);
  const current = useMemo(() => paired(data.runs, baseline, variant, tokens), [data, baseline, variant, tokens]);
  const forest = useMemo(() => variants.filter(v => v !== baseline).map(v => paired(data.runs, baseline, v, tokens)), [data, variants, baseline, tokens]);
  const extent = Math.max(1e-3, ...forest.flatMap(s => [s.lo, s.hi, s.mean].filter(finite).map(Math.abs))) * 1.08;
  const pos = (v: number) => `${(50 + 50 * v / extent).toFixed(2)}%`;

  function apply(parsed: Data, name: string) {
    const d = pickDefaults(parsed);
    setData(parsed); setBaseline(d.base); setVariant(d.variant); setSeed('all'); setIndex(d.index); setSource(name); setError('');
  }
  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try { apply(parseData(JSON.parse(await file.text()), english), file.name); }
    catch (e) { setError(e instanceof Error ? e.message : english ? 'Could not read JSON.' : 'No se pudo leer el JSON.'); }
    event.target.value = '';
  }

  const options = variants.map(v => ({ value: v, label: v }));
  const series = visible.map(run => ({
    name: `${run.variant}, ${english ? 'seed' : 'semilla'} ${run.seed}`,
    points: run.checkpoints.map(p => [p.tokens, p.val_loss] as [number, number]),
    color: run.variant === baseline ? 'var(--viz-1)' : 'var(--viz-2)', dashed: run.variant === baseline,
  }));
  const fmtDelta = (v: number | null) => v === null ? '' : `${v > 0 ? '+' : ''}${num(v, 4)}`;

  return <Widget layout="bottom"
    hint={english ? 'Choose a reference and variant, then move the checkpoint. Select a row in the lower panel to view its curves.' : 'Elige referencia y variante; mueve el punto de control. En el panel inferior, pulsa una fila para ver sus curvas.'}
    onReset={() => apply(BUNDLED, BUNDLED_SOURCE)}
    controls={<>
      <Select label={english ? 'Reference' : 'Referencia'} value={baseline} onChange={v => { setBaseline(v); setSeed('all'); }} options={options} />
      <Select label={english ? 'Variant' : 'Variante'} value={variant} onChange={v => { setVariant(v); setSeed('all'); }} options={options} />
      <Select label={english ? 'Visible seeds' : 'Semillas visibles'} value={seed} onChange={setSeed} options={[{ value: 'all', label: english ? 'All' : 'Todas' }, ...seeds.map(s => ({ value: String(s), label: `${english ? 'Seed' : 'Semilla'} ${s}` }))]} />
      {steps.length > 1 && <Slider label={english ? 'Checkpoint' : 'Punto de control'} value={selectedIndex} min={0} max={steps.length - 1} step={1} onChange={setIndex} format={v => `${fmtCount(steps[v])} tokens`} />}
      <label style={{ display: 'block', color: 'var(--ink-2)', fontSize: '0.85rem', minWidth: 0 }}>{english ? 'Load JSON from your sweep' : 'Cargar el JSON de tu barrido'}<input type="file" accept="application/json,.json" onChange={load} style={{ display: 'block', width: '100%', marginTop: '0.3rem', color: 'var(--ink)' }} /></label>
    </>}
    readouts={<>
      <Readout label="Tokens" value={tokens === undefined ? english ? 'no data' : 'sin datos' : fmtCount(tokens)} />
      <Readout label={english ? 'Pairs' : 'Pares'} value={String(current.n)} />
      <Readout label={english ? 'Mean Δ' : 'Δ media'} value={baseline === variant ? english ? 'same variant' : 'misma variante' : current.mean === null ? english ? 'no pair' : 'sin pareja' : fmtDelta(current.mean)} emphasis />
      <Readout label={english ? '95% t CI' : 'IC t del 95 %'} value={current.lo === null || current.hi === null ? english ? 'insufficient' : 'insuficiente' : `[${fmtDelta(current.lo)}, ${fmtDelta(current.hi)}]`} />
    </>}>
    <div style={{ minWidth: 0, color: 'var(--ink)', lineHeight: 1.5 }}>
      {error && <p role="alert">{english ? 'File not loaded:' : 'No se cargó el archivo:'} {error}</p>}
      <p style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', color: 'var(--ink-2)' }}>{english ? 'Source' : 'Origen'}: {english && source === BUNDLED_SOURCE ? 'included short verification run (150 steps per run)' : source}. {english ? 'Reference is dashed, variant solid; the vertical line marks the checkpoint.' : 'Referencia en trazo discontinuo, variante en continuo; la línea vertical marca el punto de control.'}</p>
      {series.length ? <LineChart series={series} x={{ label: english ? 'Training tokens' : 'Tokens de entrenamiento', format: fmtCount }} y={{ label: english ? 'Validation loss (nats)' : 'Pérdida de validación (nats)' }} marker={tokens} height={narrow ? 220 : 260} /> : <p>{english ? 'No curves for this selection.' : 'No hay curvas para esta selección.'}</p>}
      <p style={{ margin: '0.75rem 0 0.25rem' }}><strong>{english ? `All variants against “${baseline}”` : `Todas las variantes frente a «${baseline}»`}</strong> {english ? 'at' : 'en'} {tokens === undefined ? english ? 'no checkpoint' : 'ningún punto de control' : `${fmtCount(tokens)} tokens`}: {english ? 'point, mean Δ = variant − reference; bar, 95% t interval. Left of zero, the variant has lower loss.' : 'punto, media de Δ = variante − referencia; barra, intervalo t del 95 %. A la izquierda del cero, la variante tiene menos pérdida.'}</p>
      <div role="list" style={{ display: 'grid', gap: '0.2rem' }}>
        {forest.map(s => {
          const active = s.variant === variant;
          return <button key={s.variant} role="listitem" type="button" onClick={() => { setVariant(s.variant); setSeed('all'); }}
            style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 5.5rem) minmax(0, 1fr)' : 'minmax(0, 7rem) minmax(0, 1fr) minmax(0, 13rem)', alignItems: 'center', gap: '0.5rem', padding: '0.2rem 0.3rem', border: 0, borderRadius: 6, background: active ? 'var(--surface-2)' : 'transparent', color: 'var(--ink)', font: 'inherit', fontSize: '0.85rem', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: active ? 600 : 400 }}>{s.variant}</span>
            <span style={{ position: 'relative', height: 18, minWidth: 0 }} aria-hidden="true">
              <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--ink-3)' }} />
              {s.lo !== null && s.hi !== null && <span style={{ position: 'absolute', left: pos(s.lo), width: `calc(${pos(s.hi)} - ${pos(s.lo)})`, top: 8, height: 2, background: active ? 'var(--viz-2)' : 'var(--ink-2)' }} />}
              {s.mean !== null && <span style={{ position: 'absolute', left: `calc(${pos(s.mean)} - 5px)`, top: 4, width: 10, height: 10, borderRadius: '50%', background: active ? 'var(--viz-2)' : 'var(--ink-2)' }} />}
            </span>
            {!narrow && <span style={{ minWidth: 0, fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>{s.mean === null ? english ? 'no pairs' : 'sin pares' : `${fmtDelta(s.mean)} (n = ${s.n})`}</span>}
          </button>;
        })}
      </div>
      <div aria-hidden="true" style={{ marginTop: '0.2rem', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 5.5rem) minmax(0, 1fr)' : 'minmax(0, 7rem) minmax(0, 1fr) minmax(0, 13rem)', gap: '0.5rem', padding: '0 0.3rem', fontSize: '0.8rem', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
        <span />
        <span style={{ position: 'relative', height: '1.2em', minWidth: 0 }}>
          <span style={{ position: 'absolute', left: 0 }}>−{num(extent, 3)}</span>
          <span style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)' }}>0</span>
          <span style={{ position: 'absolute', right: 0 }}>+{num(extent, 3)}</span>
        </span>
        {!narrow && <span />}
      </div>
      {current.diffs.length > 0 && baseline !== variant && <p style={{ fontSize: '0.88rem' }}>{english ? `Δ per seed for “${variant}”` : `Δ por semilla de «${variant}»`}: {current.diffs.map(p => `${english ? 'seed' : 'semilla'} ${p.seed}: ${fmtDelta(p.difference)}`).join(' · ')}</p>}
      <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{english ? 'Runs are paired by seed and checkpoint without interpolation. The interval assumes independent, approximately normal differences; with three seeds it is very wide, and an interval containing zero does not prove a null effect. It does not correct for multiple comparisons.' : 'Se emparejan ejecuciones con la misma semilla y el mismo punto de control (checkpoint), sin interpolar. El intervalo presupone diferencias independientes y aproximadamente normales; con tres semillas es muy ancho, y un intervalo que contiene el cero no demuestra que el efecto sea nulo. No corrige por comparaciones múltiples.'}</p>
      <details><summary>{english ? 'Recorded protocol and configuration' : 'Protocolo y configuración registrados'}</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.75rem' }}>{JSON.stringify({ protocol: data.protocol, selection: data.selection, runs: visible.map(({ variant: name, seed: s, lr, config }) => ({ variant: name, seed: s, lr, config })) }, null, 1)}</pre></details>
    </div>
  </Widget>;
}
