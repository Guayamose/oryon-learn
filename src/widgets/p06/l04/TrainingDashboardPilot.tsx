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
type Series = { label: string; color: string; shape: 'circle' | 'square'; dashed?: boolean; points: [number, number][] };
type Axis = 'tokens' | 'pasos';

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const format = (x: number) => Math.abs(x) > 0 && Math.abs(x) < 0.001 ? x.toExponential(2) : num(x, 3);
const lrText = (x: number) => x.toExponential(0).replace('e-', '·10⁻').replace(/(\d)$/, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
const name = (run: PilotRun, index: number, english: boolean) => run.label ? (english ? run.label.replace(/^Sondeo/, 'Probe').replace(/^Piloto/, 'Pilot') : run.label) : english ? `Run ${index + 1}: peak rate ${lrText(run.lr_max)}, seed ${run.seed}` : `Ejecución ${index + 1}: tasa máxima ${lrText(run.lr_max)}, semilla ${run.seed}`;
const tokensPerStep = (run?: PilotRun) => {
  const b = run?.config?.batch_size, t = run?.config?.context;
  return finite(b) && finite(t) ? b * t : null;
};
const tokensOf = (run: PilotRun | undefined, p: PilotCheckpoint) => {
  if (finite(p.tokens)) return p.tokens;
  const per = tokensPerStep(run);
  return per === null ? null : p.step * per;
};
const describe = (tag: string, run: PilotRun, english: boolean) => {
  const c = run.config ?? {}, last = run.checkpoints.at(-1)?.step;
  const plan = finite(c.steps) ? english ? `${last} of ${c.steps} steps` : `${last} de ${c.steps} pasos` : `${last} ${english ? 'steps' : 'pasos'}`;
  const per = tokensPerStep(run);
  return `${tag}: ${english ? 'peak rate' : 'tasa máxima'} ${lrText(run.lr_max)}, ${plan}${per ? `, ${fmtCount(per)} tokens ${english ? 'per step' : 'por paso'}` : ''}${finite(c.parameters) ? `, ${fmtCount(c.parameters)} ${english ? 'parameters' : 'parámetros'}` : ''}.`;
};
const trainLoss = (p: PilotCheckpoint) => finite(p.train_loss_mean) ? p.train_loss_mean : p.train_loss;

function asRuns(value: unknown, english = false): PilotRun[] {
  const container = value && typeof value === 'object' && 'runs' in value ? (value as { runs: unknown }).runs : value;
  const candidates: unknown[] = Array.isArray(container) ? container : [container];
  return candidates.map(candidate => {
    if (!candidate || typeof candidate !== 'object') throw new Error(english ? 'Each run must be an object.' : 'Cada ejecución debe ser un objeto.');
    const run = candidate as Partial<PilotRun>;
    if (!finite(run.lr_max) || !finite(run.seed) || !Array.isArray(run.checkpoints) || !run.checkpoints.length) throw new Error(english ? 'Missing lr_max, seed, or checkpoints.' : 'Faltan lr_max, seed o checkpoints.');
    const checkpoints = run.checkpoints.map(point => {
      if (!point || !finite(point.step) || point.step < 0) throw new Error(english ? 'Each checkpoint needs a nonnegative numeric step.' : 'Cada checkpoint necesita un step numérico no negativo.');
      for (const key of ['tokens', 'train_loss', 'train_loss_mean', 'val_loss', 'lr', 'grad_norm'] as const) {
        if (point[key] != null && !finite(point[key])) throw new Error(english ? `${key} must be numeric or null.` : `El campo ${key} debe ser numérico o nulo.`);
      }
      for (const key of ['update_ratios', 'grad_norms'] as const) {
        const v = point[key];
        if (v != null && (typeof v !== 'object' || Array.isArray(v) || Object.values(v).some(x => !finite(x)))) throw new Error(english ? `${key} must contain numbers by block.` : `${key} debe contener números por bloque.`);
      }
      if (point.sample != null && typeof point.sample !== 'string') throw new Error(english ? 'The sample must be text or null.' : 'La muestra debe ser texto o nula.');
      return point;
    }).sort((a, b) => a.step - b.step);
    if (checkpoints.some((point, index) => index > 0 && point.step === checkpoints[index - 1].step)) throw new Error(english ? 'A run contains checkpoints with the same step.' : 'Hay checkpoints con el mismo paso en una ejecución.');
    return { ...run, lr_max: run.lr_max, seed: run.seed, checkpoints } as PilotRun;
  });
}

function Plot({ title, series, cursor, axis, english, log = false }: { title: string; series: Series[]; cursor: number | null; axis: Axis; english: boolean; log?: boolean }) {
  const available = series.filter(s => s.points.length);
  if (!available.length) return <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '0.6rem', color: 'var(--ink-2)' }}><strong>{title}</strong><p>{english ? 'No recorded measurements.' : 'Sin mediciones registradas.'}</p></div>;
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
    <svg viewBox="0 0 480 142" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${title} ${english ? 'against' : 'frente a'} ${axis === 'pasos' && english ? 'steps' : axis}`}>
      {[0, 0.5, 1].map(frac => { const u = low + frac * (high - low); const yy = r2(112 - frac * 92); return <g key={frac}><line x1="70" y1={yy} x2="460" y2={yy} stroke="var(--viz-grid)" /><text x="64" y={r2(yy + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="13">{format(tick(u))}</text></g>; })}
      {available.map(s => <g key={s.label}><polyline fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 3' : undefined} points={s.points.map(([px, value]) => `${r2(x(px))},${r2(y(value))}`).join(' ')} />{s.points.map(([px, value], i) => <g key={i}><title>{`${s.label}, ${axis} ${px}: ${value}`}</title>{s.shape === 'circle' ? <circle cx={r2(x(px))} cy={r2(y(value))} r="3" fill={s.color}/> : <rect x={r2(x(px)-3)} y={r2(y(value)-3)} width="6" height="6" fill={s.color}/>}</g>)}</g>)}
      {cursor !== null && cursor >= minX && cursor <= maxX && <line x1={r2(x(cursor))} y1="17" x2={r2(x(cursor))} y2="115" stroke="var(--ink)" strokeDasharray="3 3" />}
      <text x="70" y="134" fill="var(--ink-2)" fontSize="13">{fmtCount(minX)}</text><text x="460" y="134" textAnchor="end" fill="var(--ink-2)" fontSize="13">{fmtCount(maxX)} {axis === 'pasos' && english ? 'steps' : axis}</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.7rem', fontSize: '0.8rem' }}>{available.map(s => <span key={s.label}><svg aria-hidden="true" width="28" height="12" viewBox="0 0 28 12" style={{verticalAlign:'middle',marginRight:'0.3rem'}}><line x1="1" y1="6" x2="27" y2="6" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 3' : undefined}/>{s.shape === 'circle' ? <circle cx="14" cy="6" r="3" fill={s.color}/> : <rect x="11" y="3" width="6" height="6" fill={s.color}/>}</svg>{s.label}</span>)}</div>
  </div>;
}

// Los valores del archivo son registros del laboratorio de esta lección (véase el texto).
export default function TrainingDashboardPilot({ runs: initialRuns = recordedRuns as PilotRun[], locale = 'es' }: { runs?: PilotRun[]; locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [runs, setRuns] = useState<PilotRun[]>(() => asRuns(initialRuns, english));
  const [source, setSource] = useState(initialRuns === recordedRuns ? english ? 'records from this lesson' : 'registros de esta lección' : english ? 'data supplied to the component' : 'datos proporcionados al componente');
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
  const selectOptions = runs.map((run, i) => ({ value: String(i), label: name(run, i, english) }));
  const makeSeries = (metric: (p: PilotCheckpoint) => number | null | undefined, suffix = '', dashed = false): Series[] => {
    const selectedRuns = [{ run: firstRun, label: 'A', color: 'var(--viz-1)' }, { run: secondRun, label: 'B', color: 'var(--viz-2)' }];
    return selectedRuns.flatMap(({ run, label, color }) => {
      if (!run) return [];
      const points = run.checkpoints.flatMap(point => { const value = metric(point); const px = xOf(run, point); return finite(value) && finite(px) ? [[px, value] as [number, number]] : []; });
      return [{ label: `${label}${suffix ? ` ${suffix}` : ''}`, color, shape: label === 'A' ? 'circle' as const : 'square' as const, dashed, points }];
    });
  };
  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    try {
      const loaded = (await Promise.all(files.map(async file => asRuns(JSON.parse(await file.text()), english)))).flat();
      setRuns(loaded); setFirst('0'); setSecond(loaded.length > 1 ? '1' : 'none'); setIndex(loaded[0].checkpoints.length - 1); setLayer(''); setError(''); setSource(`${english ? 'local file' : 'archivo local'}: ${files.map(file => file.name).join(', ')}`);
    } catch (e) { setError(e instanceof Error ? e.message : english ? 'The file could not be read.' : 'No se ha podido leer el archivo.'); }
    event.target.value = '';
  };
  const reset = () => { setRuns(asRuns(initialRuns, english)); setSource(initialRuns === recordedRuns ? english ? 'records from this lesson' : 'registros de esta lección' : english ? 'data supplied to the component' : 'datos proporcionados al componente'); setFirst('0'); setSecond(initialRuns.length > 1 ? '1' : 'none'); setIndex(Math.max(0, (initialRuns[0]?.checkpoints.length ?? 1) - 1)); setLayer(''); setAxis('tokens'); setError(''); };
  const meanNote = checkpoints.some(p => finite(p.train_loss_mean));
  const tokensA = selected ? tokensOf(firstRun, selected) : null;
  return <Widget layout="bottom" hint={english ? 'Compare the two probe rates by tokens seen; then choose the full pilot as A and move the checkpoint to read its samples.' : 'Compara las dos tasas del sondeo en tokens vistos; luego elige el piloto completo como A y mueve el checkpoint para leer sus muestras.'}
    onReset={reset}
    controls={<>
      {runs.length > 0 && <Select label={english ? 'Run A' : 'Ejecución A'} value={first} onChange={v => { setFirst(v); setIndex(Math.max(0, (runs[Number(v)]?.checkpoints.length ?? 1) - 1)); }} options={selectOptions} />}
      {runs.length > 1 && <Select label={english ? 'Comparison B' : 'Comparación B'} value={second} onChange={setSecond} options={[{ value: 'none', label: english ? 'No comparison' : 'Sin comparación' }, ...selectOptions]} />}
      {checkpoints.length > 1 && <Slider label={english ? 'Checkpoint of A' : 'Checkpoint de A'} min={0} max={checkpoints.length - 1} step={1} value={selectedIndex} onChange={setIndex} format={v => `${english ? 'step' : 'paso'} ${checkpoints[v]?.step ?? 0}`} />}
      <Segmented label={english ? 'Horizontal axis' : 'Eje horizontal'} options={[{ value: 'tokens', label: 'tokens' }, { value: 'pasos', label: english ? 'steps' : 'pasos' }]} value={axis} onChange={setAxis} />
      {layers.length > 0 && <Select label={english ? 'Block for gradient and update' : 'Bloque para gradiente y actualización'} value={currentLayer} onChange={setLayer} options={layers.map(v => ({ value: v, label: v.replace('block_', english ? 'block ' : 'bloque ') }))} />}
      <label style={{ display: 'block', color: 'var(--ink-2)', fontSize: '0.85rem' }}>{english ? 'Load JSON from your run (pilot-*.json)' : 'Cargar JSON de tu ejecución (pilot-*.json)'}<input type="file" accept="application/json,.json" multiple onChange={importFiles} style={{ display: 'block', width: '100%', marginTop: '0.3rem', color: 'var(--ink)' }} /></label>
    </>}
    readouts={selected ? <>
      <Readout label={english ? 'Step A' : 'Paso A'} value={`${selected.step}`} />
      <Readout label="Tokens A" value={tokensA !== null ? fmtCount(tokensA) : english ? 'no data' : 'sin dato'} />
      <Readout label={english ? 'Validation A' : 'Validación A'} value={finite(selected.val_loss) ? format(selected.val_loss) : english ? 'no data' : 'sin dato'} emphasis />
      <Readout label={finite(selected.train_loss_mean) ? english ? 'Training A (mean)' : 'Entrenamiento A (media)' : english ? 'Training A (one batch)' : 'Entrenamiento A (un lote)'} value={finite(trainLoss(selected)) ? format(trainLoss(selected)!) : english ? 'no data' : 'sin dato'} />
      <Readout label={english ? 'Block ratio A' : 'Cociente del bloque A'} value={finite(selected.update_ratios?.[currentLayer]) ? selected.update_ratios![currentLayer].toExponential(2) : english ? 'no data' : 'sin dato'} />
    </> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--danger-ink)' }}>{english ? 'The file was not loaded:' : 'No se cargó el archivo:'} {error}</p>}
    {!selected ? <p style={{ color: 'var(--ink)' }}>{english ? 'No records loaded.' : 'No hay registros cargados.'}</p> : <>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5, margin: '0 0 0.6rem' }}>{english ? 'Source' : 'Origen'}: {source}. {describe('A', firstRun, english)}{secondRun ? ` ${describe('B', secondRun, english)}` : ''} {english ? 'The vertical line marks the checkpoint of A. Circles mark A and squares B; points are measurements and segments only connect them.' : 'La línea vertical marca el checkpoint de A. Los círculos identifican A y los cuadrados B; los puntos son mediciones y los segmentos solo las unen.'}{meanNote ? english ? ' The training curve for A is the mean over batches since the previous record.' : ' La curva de entrenamiento de A es la media de los lotes desde el registro anterior.' : english ? ' The training curve for A is one noisy batch loss.' : ' La curva de entrenamiento de A es la pérdida de un solo lote: ruidosa.'}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))', gap: '0.7rem', minWidth: 0 }}>
        <Plot english={english} title={english ? 'Loss (nats per token)' : 'Pérdida (nats por token)'} axis={axis} cursor={cursor} series={[...makeSeries(trainLoss, english ? 'training' : 'entrenamiento'), ...makeSeries(p => p.val_loss, english ? 'validation' : 'validación', true)]} />
        <Plot english={english} title={english ? 'Learning rate' : 'Tasa de aprendizaje'} axis={axis} cursor={cursor} series={makeSeries(p => p.lr)} />
        <Plot english={english} title={english ? 'Global gradient norm before clipping' : 'Norma global del gradiente antes del recorte'} axis={axis} cursor={cursor} series={makeSeries(p => p.grad_norm)} />
        <Plot english={english} title={`${english ? 'Update / weight' : 'Actualización / peso'}, ${currentLayer.replace('block_', english ? 'block ' : 'bloque ')} (${english ? 'log scale' : 'escala log'})`} axis={axis} cursor={cursor} log series={makeSeries(p => p.update_ratios?.[currentLayer])} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '0.7rem', marginTop: '0.8rem', color: 'var(--ink)', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}><strong style={{ color: 'var(--viz-1)' }}>{english ? 'Sample A, step' : 'Muestra A, paso'} {selected.step}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{selected.sample || (english ? 'No sample was saved at this checkpoint.' : 'No se guardó una muestra en este checkpoint.')}</p></div>
        {secondRun && <div style={{ minWidth: 0 }}><strong style={{ color: 'var(--viz-2)' }}>{english ? 'Sample B' : 'Muestra B'}{comparePoint ? `, ${english ? 'step' : 'paso'} ${comparePoint.step}` : ''}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{comparePoint?.sample || (english ? 'B has no checkpoint before this point.' : 'B no tiene ningún checkpoint anterior a este punto.')}</p></div>}
      </div>
      {firstRun.final_samples?.length ? <details style={{ color: 'var(--ink)' }}><summary>{english ? 'Final samples from A' : 'Muestras finales de A'} ({firstRun.final_samples.length} prompts)</summary>{firstRun.final_samples.map(s => <p key={s.prompt} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{s.text}</p>)}</details> : null}
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5 }}>{english ? 'Gradient and training loss are measured before the step; validation, ratio, and sample afterwards. B shows its last checkpoint no later than A on the chosen axis. Compare by tokens when batch sizes differ.' : 'Gradiente y pérdida de entrenamiento se miden antes del paso; validación, cociente y muestra, después. B muestra su último checkpoint no posterior al de A en el eje elegido. Compara en tokens cuando los lotes tienen tamaños distintos.'}</p>
    </>}
  </Widget>;
}
