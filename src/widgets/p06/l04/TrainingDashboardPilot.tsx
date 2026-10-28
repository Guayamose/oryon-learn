import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Select, Slider, Readout, fmtCount, num, r2 } from '@/widgets/kit';
import recordedRuns from './pilot-runs.json';

export type PilotCheckpoint = {
  step: number;
  train_loss?: number | null;
  val_loss?: number | null;
  lr?: number | null;
  grad_norm?: number | null;
  grad_norms?: Record<string, number> | null;
  update_ratios?: Record<string, number> | null;
  sample?: string | null;
};
export type PilotRun = { lr_max: number; seed: number; config?: Record<string, unknown>; checkpoints: PilotCheckpoint[] };
type Series = { label: string; color: string; dashed?: boolean; points: [number, number][] };

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const format = (x: number) => Math.abs(x) > 0 && Math.abs(x) < 0.001 ? x.toExponential(2) : num(x, 3);
const name = (run: PilotRun, index: number) => `Ejecución ${index + 1}: tasa máxima ${format(run.lr_max)}, semilla ${run.seed}`;

function asRuns(value: unknown): PilotRun[] {
  const container = value && typeof value === 'object' && 'runs' in value ? (value as { runs: unknown }).runs : value;
  const candidates: unknown[] = Array.isArray(container) ? container : [container];
  return candidates.map(candidate => {
    if (!candidate || typeof candidate !== 'object') throw new Error('Cada ejecución debe ser un objeto.');
    const run = candidate as Partial<PilotRun>;
    if (!finite(run.lr_max) || !finite(run.seed) || !Array.isArray(run.checkpoints) || !run.checkpoints.length) throw new Error('Faltan lr_max, seed o checkpoints.');
    const checkpoints = run.checkpoints.map(point => {
      if (!point || !finite(point.step) || point.step < 0) throw new Error('Cada checkpoint necesita un step numérico no negativo.');
      for (const key of ['train_loss', 'val_loss', 'lr', 'grad_norm'] as const) {
        if (point[key] != null && !finite(point[key])) throw new Error(`El campo ${key} debe ser numérico o nulo.`);
      }
      if (point.update_ratios != null && (typeof point.update_ratios !== 'object' || Array.isArray(point.update_ratios) || Object.values(point.update_ratios).some(v => !finite(v)))) throw new Error('update_ratios debe contener números por bloque.');
      if (point.grad_norms != null && (typeof point.grad_norms !== 'object' || Array.isArray(point.grad_norms) || Object.values(point.grad_norms).some(v => !finite(v)))) throw new Error('grad_norms debe contener números por bloque.');
      if (point.sample != null && typeof point.sample !== 'string') throw new Error('La muestra debe ser texto o nula.');
      return point;
    }).sort((a, b) => a.step - b.step);
    if (checkpoints.some((point, index) => index > 0 && point.step === checkpoints[index - 1].step)) throw new Error('Hay checkpoints con el mismo paso en una ejecución.');
    return { ...run, lr_max: run.lr_max, seed: run.seed, checkpoints } as PilotRun;
  });
}

function Plot({ title, series, cursor }: { title: string; series: Series[]; cursor: number }) {
  const available = series.filter(s => s.points.length);
  if (!available.length) return <div style={{ border: '1px solid var(--ink-3)', borderRadius: '0.35rem', padding: '0.6rem', color: 'var(--ink-2)' }}><strong>{title}</strong><p>Sin mediciones registradas.</p></div>;
  const points = available.flatMap(s => s.points);
  const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
  const minY = Math.min(...points.map(p => p[1])), maxY = Math.max(...points.map(p => p[1]));
  const spreadY = maxY - minY || Math.max(Math.abs(maxY) * 0.1, 1e-9);
  const low = minY - 0.08 * spreadY, high = maxY + 0.08 * spreadY;
  const x = (n: number) => 70 + (maxX === minX ? 0 : (n - minX) / (maxX - minX)) * 390;
  const y = (n: number) => 112 - (n - low) / (high - low) * 92;
  return <div style={{ minWidth: 0, border: '1px solid var(--ink-3)', borderRadius: '0.35rem', padding: '0.5rem' }}>
    <strong>{title}</strong>
    <svg viewBox="0 0 480 150" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${title} frente a paso de entrenamiento`}>
      {[0, 0.5, 1].map(frac => { const value = low + frac * (high - low); return <g key={frac}><line x1="70" y1={r2(y(value))} x2="460" y2={r2(y(value))} stroke="var(--line)" /><text x="64" y={r2(y(value) + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{format(value)}</text></g>; })}
      {available.map(s => <g key={s.label}><polyline fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 3' : undefined} points={s.points.map(([step, value]) => `${r2(x(step))},${r2(y(value))}`).join(' ')} />{s.points.map(([step, value], i) => <circle key={i} cx={r2(x(step))} cy={r2(y(value))} r="2.5" fill={s.color}><title>{`${s.label}, paso ${step}: ${value}`}</title></circle>)}</g>)}
      {cursor >= minX && cursor <= maxX && <line x1={r2(x(cursor))} y1="17" x2={r2(x(cursor))} y2="115" stroke="var(--ink)" strokeDasharray="3 3" />}
      <text x="70" y="134" fill="var(--ink-2)" fontSize="10">{fmtCount(minX)}</text><text x="460" y="134" textAnchor="end" fill="var(--ink-2)" fontSize="10">{fmtCount(maxX)} pasos</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', fontSize: '0.78rem' }}>{available.map(s => <span key={s.label} style={{ color: s.color }}>{s.dashed ? '┄' : '━'} {s.label}</span>)}</div>
  </div>;
}

// Los valores del archivo proceden de los checkpoints exportados por el laboratorio de esta lección.
export default function TrainingDashboardPilot({ runs: initialRuns = recordedRuns as PilotRun[] }: { runs?: PilotRun[] }) {
  const [runs, setRuns] = useState<PilotRun[]>(() => asRuns(initialRuns));
  const [source, setSource] = useState(initialRuns === recordedRuns ? 'piloto de esta lección' : 'datos proporcionados al componente');
  const [first, setFirst] = useState('0');
  const [second, setSecond] = useState(initialRuns.length > 1 ? '1' : 'none');
  const [index, setIndex] = useState(Math.max(0, (initialRuns[0]?.checkpoints.length ?? 1) - 1));
  const [layer, setLayer] = useState('');
  const [error, setError] = useState('');
  const firstRun = runs[Number(first)] ?? runs[0];
  const secondRun = second === 'none' ? undefined : runs[Number(second)];
  const checkpoints = firstRun?.checkpoints ?? [];
  const selectedIndex = Math.min(index, Math.max(0, checkpoints.length - 1));
  const selected = checkpoints[selectedIndex];
  const cursor = selected?.step ?? 0;
  const comparePoint = secondRun?.checkpoints.filter(p => p.step <= cursor).at(-1);
  const layers = useMemo(() => [...new Set(runs.flatMap(run => run.checkpoints.flatMap(point => [...Object.keys(point.update_ratios ?? {}), ...Object.keys(point.grad_norms ?? {})])))].sort(), [runs]);
  const currentLayer = layers.includes(layer) ? layer : layers[0] ?? '';
  const selectOptions = runs.map((run, i) => ({ value: String(i), label: name(run, i) }));
  const makeSeries = (metric: (p: PilotCheckpoint) => number | null | undefined, suffix = '', dashed = false): Series[] => {
    const selectedRuns = [{ run: firstRun, label: 'A', color: 'var(--viz-1)' }, { run: secondRun, label: 'B', color: 'var(--viz-8)' }];
    return selectedRuns.flatMap(({ run, label, color }) => {
      if (!run) return [];
      const points = run.checkpoints.flatMap(point => { const value = metric(point); return finite(value) ? [[point.step, value] as [number, number]] : []; });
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
  return <Widget layout="bottom" hint="Carga los registros exportados por el laboratorio y mueve el cursor entre checkpoints."
    onReset={() => { setFirst('0'); setSecond(runs.length > 1 ? '1' : 'none'); setIndex(Math.max(0, (runs[0]?.checkpoints.length ?? 1) - 1)); setLayer(''); setError(''); }}
    controls={<>
      <label style={{ display: 'block', color: 'var(--ink)' }}>Cargar uno o varios JSON del piloto<input type="file" accept="application/json,.json" multiple onChange={importFiles} style={{ display: 'block', width: '100%', marginTop: '0.4rem', color: 'var(--ink)' }} /></label>
      {runs.length > 0 && <Select label="Ejecución A" value={first} onChange={v => { setFirst(v); setIndex(0); }} options={selectOptions} />}
      {runs.length > 1 && <Select label="Comparación B" value={second} onChange={setSecond} options={[{ value: 'none', label: 'Sin comparación' }, ...selectOptions]} />}
      {checkpoints.length > 1 && <Slider label="Checkpoint de A" min={0} max={checkpoints.length - 1} step={1} value={selectedIndex} onChange={setIndex} format={v => `paso ${checkpoints[v]?.step ?? 0}`} />}
      {layers.length > 0 && <Select label="Bloque para gradiente y actualización" value={currentLayer} onChange={setLayer} options={layers.map(v => ({ value: v, label: v }))} />}
    </>}
    readouts={selected ? <>
      <Readout label="Paso A" value={`${selected.step}`} />
      <Readout label="Pérdida de entrenamiento A" value={finite(selected.train_loss) ? format(selected.train_loss) : 'sin dato'} />
      <Readout label="Pérdida de validación A" value={finite(selected.val_loss) ? format(selected.val_loss) : 'sin dato'} />
      <Readout label="Norma del gradiente del bloque A" value={finite(selected.grad_norms?.[currentLayer]) ? format(selected.grad_norms![currentLayer]) : 'sin dato'} />
      <Readout label="Cociente del bloque A" value={finite(selected.update_ratios?.[currentLayer]) ? format(selected.update_ratios![currentLayer]) : 'sin dato'} />
    </> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--viz-8)' }}>No se cargó el archivo: {error}</p>}
    {!selected ? <div style={{ color: 'var(--ink)', lineHeight: 1.5 }}><p><strong>Aún no hay registros del piloto cargados.</strong></p><p>Ejecuta el laboratorio y selecciona sus archivos JSON. El panel mostrará únicamente las mediciones y muestras guardadas; dos archivos permiten comparar dos tasas de aprendizaje.</p></div> : <>
      <p style={{ color: 'var(--ink)', lineHeight: 1.5 }}>Origen: {source}. A: {name(firstRun, Number(first))}{secondRun && <>. B: {name(secondRun, Number(second))}</>}. La línea vertical marca el paso seleccionado de A.</p>
      {source === 'piloto de esta lección' && <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem' }}>Se muestran solo los checkpoints 1, 500 y 1000 de cada ejecución del laboratorio. Los segmentos unen esa selección, no representan mediciones intermedias. Las muestras de esta selección aún son insuficientes para afirmar que el piloto genera historias coherentes.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: '0.7rem', minWidth: 0 }}>
        <Plot title="Pérdida" cursor={cursor} series={[...makeSeries(p => p.train_loss, 'entrenamiento antes del paso'), ...makeSeries(p => p.val_loss, 'validación después del paso', true)]} />
        <Plot title="Tasa de aprendizaje" cursor={cursor} series={makeSeries(p => p.lr)} />
        <Plot title="Norma del gradiente antes del recorte" cursor={cursor} series={makeSeries(p => p.grad_norm)} />
        <Plot title={`Gradiente antes del recorte${currentLayer ? `: ${currentLayer}` : ''}`} cursor={cursor} series={makeSeries(p => p.grad_norms?.[currentLayer])} />
        <Plot title={`Actualización / peso${currentLayer ? `: ${currentLayer}` : ''}`} cursor={cursor} series={makeSeries(p => p.update_ratios?.[currentLayer])} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '0.7rem', marginTop: '0.8rem', color: 'var(--ink)' }}>
        <div><strong>Muestra A, paso {selected.step}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.sample || 'No se guardó una muestra en este checkpoint.'}</p></div>
        {secondRun && <div><strong>Muestra B{comparePoint ? `, paso ${comparePoint.step}` : ''}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comparePoint?.sample || 'No hay muestra guardada en el último checkpoint de B hasta este paso.'}</p></div>}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5 }}>Los puntos son las mediciones cargadas; los segmentos solo los conectan. En el laboratorio, la pérdida de entrenamiento y el gradiente se miden antes de actualizar; la validación y la muestra se miden después. B muestra el último checkpoint disponible no posterior al paso de A. Una comparación exige revisar semilla, datos y configuración, no solo las tasas.</p>
    </>}
  </Widget>;
}
