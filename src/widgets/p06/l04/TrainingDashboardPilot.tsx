import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Select, Slider, Segmented, Readout, fmtCount, num, r2 } from '@/widgets/kit';
import recordedRuns from './pilot-runs.json';

export type PilotCheckpoint = {
  step: number;
  tokens?: number | null;
  seconds?: number | null;
  train_loss?: number | null;
  train_loss_mean?: number | null;
  val_loss?: number | null;
  lr?: number | null;
  grad_norm?: number | null;
  grad_norms?: Record<string, number> | null;
  update_ratios?: Record<string, number> | null;
  sample?: string | null;
};
export type PilotRun = {
  lr_max: number;
  seed: number;
  label?: string;
  config?: Record<string, unknown>;
  checkpoints: PilotCheckpoint[];
  final_samples?: { prompt: string; text: string }[];
};
type Series = { label: string; color: string; dashed?: boolean; points: [number, number][] };
type Axis = 'tokens' | 'pasos';

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const format = (x: number) => Math.abs(x) > 0 && Math.abs(x) < 0.001 ? x.toExponential(2) : num(x, 3);
const lrText = (x: number) => x.toExponential(0).replace('e-', '·10⁻').replace(/(\d)$/, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
const name = (run: PilotRun, index: number) => run.label ?? `Ejecución ${index + 1}: tasa máxima ${lrText(run.lr_max)}, semilla ${run.seed}`;
const tokensPerStep = (run?: PilotRun) => {
  const b = run?.config?.batch_size, t = run?.config?.context;
  return finite(b) && finite(t) ? b * t : null;
};
const tokensOf = (run: PilotRun | undefined, p: PilotCheckpoint) => {
  if (finite(p.tokens)) return p.tokens;
  const per = tokensPerStep(run);
  return per === null ? null : p.step * per;
};
const describe = (tag: string, run: PilotRun) => {
  const c = run.config ?? {}, last = run.checkpoints.at(-1)?.step;
  const plan = finite(c.steps) ? `${last} de ${c.steps} pasos` : `${last} pasos`;
  const per = tokensPerStep(run);
  return `${tag}: tasa máxima ${lrText(run.lr_max)}, ${plan}${per ? `, ${fmtCount(per)} tokens por paso` : ''}${finite(c.parameters) ? `, ${fmtCount(c.parameters)} parámetros` : ''}.`;
};
const trainLoss = (p: PilotCheckpoint) => finite(p.train_loss_mean) ? p.train_loss_mean : p.train_loss;

function asRuns(value: unknown): PilotRun[] {
  const container = value && typeof value === 'object' && 'runs' in value ? (value as { runs: unknown }).runs : value;
  const candidates: unknown[] = Array.isArray(container) ? container : [container];
  return candidates.map(candidate => {
    if (!candidate || typeof candidate !== 'object') throw new Error('Cada ejecución debe ser un objeto.');
    const run = candidate as Partial<PilotRun>;
    if (!finite(run.lr_max) || !finite(run.seed) || !Array.isArray(run.checkpoints) || !run.checkpoints.length) throw new Error('Faltan lr_max, seed o checkpoints.');
    const checkpoints = run.checkpoints.map(point => {
      if (!point || !finite(point.step) || point.step < 0) throw new Error('Cada checkpoint necesita un step numérico no negativo.');
      for (const key of ['tokens', 'train_loss', 'train_loss_mean', 'val_loss', 'lr', 'grad_norm'] as const) {
        if (point[key] != null && !finite(point[key])) throw new Error(`El campo ${key} debe ser numérico o nulo.`);
      }
      for (const key of ['update_ratios', 'grad_norms'] as const) {
        const v = point[key];
        if (v != null && (typeof v !== 'object' || Array.isArray(v) || Object.values(v).some(x => !finite(x)))) throw new Error(`${key} debe contener números por bloque.`);
      }
      if (point.sample != null && typeof point.sample !== 'string') throw new Error('La muestra debe ser texto o nula.');
      return point;
    }).sort((a, b) => a.step - b.step);
    if (checkpoints.some((point, index) => index > 0 && point.step === checkpoints[index - 1].step)) throw new Error('Hay checkpoints con el mismo paso en una ejecución.');
    return { ...run, lr_max: run.lr_max, seed: run.seed, checkpoints } as PilotRun;
  });
}

function Plot({ title, series, cursor, axis, log = false }: { title: string; series: Series[]; cursor: number | null; axis: Axis; log?: boolean }) {
  const available = series.filter(s => s.points.length);
  if (!available.length) return <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '0.6rem', color: 'var(--ink-2)' }}><strong>{title}</strong><p>Sin mediciones registradas.</p></div>;
  const f = (v: number) => log ? Math.log10(Math.max(v, 1e-12)) : v;
  const points = available.flatMap(s => s.points);
  const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
  const minY = Math.min(...points.map(p => f(p[1]))), maxY = Math.max(...points.map(p => f(p[1])));
  const spreadY = maxY - minY || Math.max(Math.abs(maxY) * 0.1, 1e-9);
  const low = !log && minY >= 0 ? Math.max(0, minY - 0.08 * spreadY) : minY - 0.08 * spreadY, high = maxY + 0.08 * spreadY;
  const x = (n: number) => 70 + (maxX === minX ? 0 : (n - minX) / (maxX - minX)) * 390;
  const y = (n: number) => 112 - (f(n) - low) / (high - low) * 92;
  const tick = (u: number) => log ? 10 ** u : u;
  return <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '0.5rem' }}>
    <strong style={{ color: 'var(--ink)' }}>{title}</strong>
    <svg viewBox="0 0 480 142" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${title} frente a ${axis}`}>
      {[0, 0.5, 1].map(frac => { const u = low + frac * (high - low); const yy = r2(112 - frac * 92); return <g key={frac}><line x1="70" y1={yy} x2="460" y2={yy} stroke="var(--viz-grid)" /><text x="64" y={r2(yy + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="13">{format(tick(u))}</text></g>; })}
      {available.map(s => <g key={s.label}><polyline fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 3' : undefined} points={s.points.map(([px, value]) => `${r2(x(px))},${r2(y(value))}`).join(' ')} />{s.points.map(([px, value], i) => <circle key={i} cx={r2(x(px))} cy={r2(y(value))} r="2.5" fill={s.color}><title>{`${s.label}, ${axis} ${px}: ${value}`}</title></circle>)}</g>)}
      {cursor !== null && cursor >= minX && cursor <= maxX && <line x1={r2(x(cursor))} y1="17" x2={r2(x(cursor))} y2="115" stroke="var(--ink)" strokeDasharray="3 3" />}
      <text x="70" y="134" fill="var(--ink-2)" fontSize="13">{fmtCount(minX)}</text><text x="460" y="134" textAnchor="end" fill="var(--ink-2)" fontSize="13">{fmtCount(maxX)} {axis}</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.7rem', fontSize: '0.8rem' }}>{available.map(s => <span key={s.label} style={{ color: s.color }}>{s.dashed ? '┄' : '━'} {s.label}</span>)}</div>
  </div>;
}

// Los valores del archivo son registros del laboratorio de esta lección (véase el texto).
export default function TrainingDashboardPilot({ runs: initialRuns = recordedRuns as PilotRun[] }: { runs?: PilotRun[] }) {
  const [runs, setRuns] = useState<PilotRun[]>(() => asRuns(initialRuns));
  const [source, setSource] = useState(initialRuns === recordedRuns ? 'registros de esta lección' : 'datos proporcionados al componente');
  const [first, setFirst] = useState('0');
  const [second, setSecond] = useState(initialRuns.length > 1 ? '1' : 'none');
  const [index, setIndex] = useState(Math.max(0, (initialRuns[0]?.checkpoints.length ?? 1) - 1));
  const [layer, setLayer] = useState('');
  const [axis, setAxis] = useState<Axis>('tokens');
  const [error, setError] = useState('');
  const firstRun = runs[Number(first)] ?? runs[0];
  const secondRun = second === 'none' ? undefined : runs[Number(second)];
  const checkpoints = firstRun?.checkpoints ?? [];
  const selectedIndex = Math.min(index, Math.max(0, checkpoints.length - 1));
  const selected = checkpoints[selectedIndex];
  const xOf = (run: PilotRun | undefined, p: PilotCheckpoint) => axis === 'pasos' ? p.step : tokensOf(run, p);
  const cursor = selected ? xOf(firstRun, selected) ?? null : null;
  const comparePoint = secondRun && cursor !== null ? secondRun.checkpoints.filter(p => { const v = xOf(secondRun, p); return v !== null && v <= cursor; }).at(-1) : undefined;
  const layers = useMemo(() => [...new Set(runs.flatMap(run => run.checkpoints.flatMap(point => [...Object.keys(point.update_ratios ?? {}), ...Object.keys(point.grad_norms ?? {})])))].sort(), [runs]);
  const currentLayer = layers.includes(layer) ? layer : layers[0] ?? '';
  const selectOptions = runs.map((run, i) => ({ value: String(i), label: name(run, i) }));
  const makeSeries = (metric: (p: PilotCheckpoint) => number | null | undefined, suffix = '', dashed = false): Series[] => {
    const selectedRuns = [{ run: firstRun, label: 'A', color: 'var(--viz-1)' }, { run: secondRun, label: 'B', color: 'var(--viz-2)' }];
    return selectedRuns.flatMap(({ run, label, color }) => {
      if (!run) return [];
      const points = run.checkpoints.flatMap(point => { const value = metric(point); const px = xOf(run, point); return finite(value) && finite(px) ? [[px, value] as [number, number]] : []; });
      return [{ label: `${label}${suffix ? ` ${suffix}` : ''}`, color, dashed, points }];
    });
  };
  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    try {
      const loaded = (await Promise.all(files.map(async file => asRuns(JSON.parse(await file.text()))))).flat();
      setRuns(loaded); setFirst('0'); setSecond(loaded.length > 1 ? '1' : 'none'); setIndex(loaded[0].checkpoints.length - 1); setLayer(''); setError(''); setSource(`archivo local: ${files.map(file => file.name).join(', ')}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se ha podido leer el archivo.'); }
    event.target.value = '';
  };
  const reset = () => { setRuns(asRuns(initialRuns)); setSource(initialRuns === recordedRuns ? 'registros de esta lección' : 'datos proporcionados al componente'); setFirst('0'); setSecond(initialRuns.length > 1 ? '1' : 'none'); setIndex(Math.max(0, (initialRuns[0]?.checkpoints.length ?? 1) - 1)); setLayer(''); setAxis('tokens'); setError(''); };
  const meanNote = checkpoints.some(p => finite(p.train_loss_mean));
  const tokensA = selected ? tokensOf(firstRun, selected) : null;
  return <Widget layout="bottom" hint="Compara las dos tasas del sondeo en tokens vistos; luego elige el piloto completo como A y mueve el checkpoint para leer sus muestras."
    onReset={reset}
    controls={<>
      {runs.length > 0 && <Select label="Ejecución A" value={first} onChange={v => { setFirst(v); setIndex(Math.max(0, (runs[Number(v)]?.checkpoints.length ?? 1) - 1)); }} options={selectOptions} />}
      {runs.length > 1 && <Select label="Comparación B" value={second} onChange={setSecond} options={[{ value: 'none', label: 'Sin comparación' }, ...selectOptions]} />}
      {checkpoints.length > 1 && <Slider label="Checkpoint de A" min={0} max={checkpoints.length - 1} step={1} value={selectedIndex} onChange={setIndex} format={v => `paso ${checkpoints[v]?.step ?? 0}`} />}
      <Segmented label="Eje horizontal" options={[{ value: 'tokens', label: 'tokens' }, { value: 'pasos', label: 'pasos' }]} value={axis} onChange={setAxis} />
      {layers.length > 0 && <Select label="Bloque para gradiente y actualización" value={currentLayer} onChange={setLayer} options={layers.map(v => ({ value: v, label: v.replace('block_', 'bloque ') }))} />}
      <label style={{ display: 'block', color: 'var(--ink-2)', fontSize: '0.85rem' }}>Cargar JSON de tu ejecución (pilot-*.json)<input type="file" accept="application/json,.json" multiple onChange={importFiles} style={{ display: 'block', width: '100%', marginTop: '0.3rem', color: 'var(--ink)' }} /></label>
    </>}
    readouts={selected ? <>
      <Readout label="Paso A" value={`${selected.step}`} />
      <Readout label="Tokens A" value={tokensA !== null ? fmtCount(tokensA) : 'sin dato'} />
      <Readout label="Validación A" value={finite(selected.val_loss) ? format(selected.val_loss) : 'sin dato'} emphasis />
      <Readout label={finite(selected.train_loss_mean) ? 'Entrenamiento A (media)' : 'Entrenamiento A (un lote)'} value={finite(trainLoss(selected)) ? format(trainLoss(selected)!) : 'sin dato'} />
      <Readout label="Cociente del bloque A" value={finite(selected.update_ratios?.[currentLayer]) ? selected.update_ratios![currentLayer].toExponential(2) : 'sin dato'} />
    </> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--danger-ink)' }}>No se cargó el archivo: {error}</p>}
    {!selected ? <p style={{ color: 'var(--ink)' }}>No hay registros cargados.</p> : <>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5, margin: '0 0 0.6rem' }}>Origen: {source}. {describe('A', firstRun)}{secondRun ? ` ${describe('B', secondRun)}` : ''} La línea vertical marca el checkpoint de A. Los puntos son mediciones; los segmentos solo las unen.{meanNote ? ' La curva de entrenamiento de A es la media de los lotes desde el registro anterior.' : ' La curva de entrenamiento de A es la pérdida de un solo lote: ruidosa.'}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))', gap: '0.7rem', minWidth: 0 }}>
        <Plot title="Pérdida (nats por token)" axis={axis} cursor={cursor} series={[...makeSeries(trainLoss, 'entrenamiento'), ...makeSeries(p => p.val_loss, 'validación', true)]} />
        <Plot title="Tasa de aprendizaje" axis={axis} cursor={cursor} series={makeSeries(p => p.lr)} />
        <Plot title="Norma global del gradiente antes del recorte" axis={axis} cursor={cursor} series={makeSeries(p => p.grad_norm)} />
        <Plot title={`Actualización / peso, ${currentLayer.replace('block_', 'bloque ')} (escala log)`} axis={axis} cursor={cursor} log series={makeSeries(p => p.update_ratios?.[currentLayer])} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '0.7rem', marginTop: '0.8rem', color: 'var(--ink)', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}><strong style={{ color: 'var(--viz-1)' }}>Muestra A, paso {selected.step}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{selected.sample || 'No se guardó una muestra en este checkpoint.'}</p></div>
        {secondRun && <div style={{ minWidth: 0 }}><strong style={{ color: 'var(--viz-2)' }}>Muestra B{comparePoint ? `, paso ${comparePoint.step}` : ''}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{comparePoint?.sample || 'B no tiene ningún checkpoint anterior a este punto.'}</p></div>}
      </div>
      {firstRun.final_samples?.length ? <details style={{ color: 'var(--ink)' }}><summary>Muestras finales de A ({firstRun.final_samples.length} prompts)</summary>{firstRun.final_samples.map(s => <p key={s.prompt} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{s.text}</p>)}</details> : null}
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5 }}>Gradiente y pérdida de entrenamiento se miden antes del paso; validación, cociente y muestra, después. B muestra su último checkpoint no posterior al de A en el eje elegido. Compara en tokens cuando los lotes tienen tamaños distintos.</p>
    </>}
  </Widget>;
}
