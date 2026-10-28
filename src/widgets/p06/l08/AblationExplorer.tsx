import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Select, Slider, Readout, LineChart, num, fmtCount } from '@/widgets/kit';

type Checkpoint = { tokens: number; val_loss: number };
type Run = { variant: string; seed: number; checkpoints: Checkpoint[]; lr?: number; config?: Record<string, unknown>; selection?: Record<string, unknown> };
type Data = { runs: Run[]; config?: Record<string, unknown>; selection?: Record<string, unknown>; protocol?: Record<string, unknown> };
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const record = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);

function parseData(value: unknown): Data {
  if (!record(value) || !Array.isArray(value.runs) || !value.runs.length || value.runs.length > 620) throw new Error('runs debe ser un array de 1 a 620 ejecuciones.');
  for (const key of ['config', 'selection', 'protocol'] as const) if (value[key] != null && !record(value[key])) throw new Error(`${key} debe ser un objeto.`);
  const keys = new Set<string>();
  const counts = new Map<string, number>();
  const runs = value.runs.map((item: unknown, i: number): Run => {
    if (!record(item) || typeof item.variant !== 'string' || !item.variant.trim() || item.variant.length > 120 || !Number.isSafeInteger(item.seed) || !Array.isArray(item.checkpoints) || !item.checkpoints.length || item.checkpoints.length > 10000) throw new Error(`Ejecución ${i + 1}: se necesitan variant, seed entero y checkpoints no vacío.`);
    const variant = item.variant.trim();
    const seed = item.seed as number;
    const key = JSON.stringify([variant, seed]);
    if (keys.has(key)) throw new Error(`Hay más de una ejecución de ${variant} con semilla ${seed}; exporta solo la tasa seleccionada.`);
    keys.add(key);
    counts.set(variant, (counts.get(variant) ?? 0) + 1);
    if (counts.get(variant)! > 31) throw new Error(`Se admiten hasta 31 semillas por variante.`);
    if (item.lr != null && (!finite(item.lr) || item.lr <= 0)) throw new Error(`La tasa de ${variant} debe ser positiva y finita.`);
    for (const field of ['config', 'selection'] as const) if (item[field] != null && !record(item[field])) throw new Error(`${field} de ${variant} debe ser un objeto.`);
    const checkpoints = item.checkpoints.map((p: unknown): Checkpoint => {
      if (!record(p) || !Number.isSafeInteger(p.tokens) || (p.tokens as number) < 0 || !finite(p.val_loss) || p.val_loss < 0) throw new Error(`Cada checkpoint de ${variant} necesita tokens entero no negativo y val_loss finita no negativa.`);
      return { tokens: p.tokens as number, val_loss: p.val_loss };
    }).sort((a: Checkpoint, b: Checkpoint) => a.tokens - b.tokens);
    if (checkpoints.some((p: Checkpoint, j: number) => j > 0 && p.tokens === checkpoints[j - 1].tokens)) throw new Error(`Tokens duplicados en ${variant}, semilla ${seed}.`);
    return { variant, seed, checkpoints, lr: item.lr as number | undefined, config: item.config as Record<string, unknown> | undefined, selection: item.selection as Record<string, unknown> | undefined };
  });
  return { runs, config: value.config as Record<string, unknown> | undefined, selection: value.selection as Record<string, unknown> | undefined, protocol: value.protocol as Record<string, unknown> | undefined };
}

// Cuantiles bilaterales 95 % de t para 1 a 30 grados de libertad.
const T95 = [12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.3060, 2.2622, 2.2281, 2.2010, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.0930, 2.0860, 2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452, 2.0423];

/** Explora curvas y diferencias entre semillas emparejadas a partir de mediciones importadas. */
export default function AblationExplorer() {
  const [data, setData] = useState<Data | null>(null);
  const [source, setSource] = useState('');
  const [baseline, setBaseline] = useState('');
  const [variant, setVariant] = useState('');
  const [seed, setSeed] = useState('all');
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const variants = useMemo(() => [...new Set(data?.runs.map(r => r.variant) ?? [])], [data]);
  const selected = useMemo(() => data?.runs.filter(r => (r.variant === baseline || r.variant === variant) && (seed === 'all' || String(r.seed) === seed)) ?? [], [data, baseline, variant, seed]);
  const seeds = useMemo(() => [...new Set(data?.runs.filter(r => r.variant === baseline || r.variant === variant).map(r => r.seed) ?? [])].sort((a, b) => a - b), [data, baseline, variant]);
  const steps = useMemo(() => [...new Set(selected.flatMap(r => r.checkpoints.map(p => p.tokens)))].sort((a, b) => a - b), [selected]);
  const selectedIndex = Math.min(index, Math.max(0, steps.length - 1));
  const tokens = steps[selectedIndex];
  const comparisons = useMemo(() => {
    if (baseline === variant || tokens === undefined) return [];
    return selected.filter(r => r.variant === variant).flatMap(run => {
      const other = selected.find(r => r.variant === baseline && r.seed === run.seed);
      const a = run.checkpoints.find(p => p.tokens === tokens);
      const b = other?.checkpoints.find(p => p.tokens === tokens);
      return a && b ? [{ seed: run.seed, difference: a.val_loss - b.val_loss }] : [];
    });
  }, [selected, baseline, variant, tokens]);
  const mean = comparisons.length ? comparisons.reduce((sum, p) => sum + p.difference, 0) / comparisons.length : null;
  const sd = mean !== null && comparisons.length >= 2 ? Math.sqrt(comparisons.reduce((sum, p) => sum + (p.difference - mean) ** 2, 0) / (comparisons.length - 1)) : null;
  const margin = sd !== null ? T95[comparisons.length - 2] * sd / Math.sqrt(comparisons.length) : null;

  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseData(JSON.parse(await file.text()));
      const names = [...new Set(parsed.runs.map(r => r.variant))];
      setData(parsed); setBaseline(names[0]); setVariant(names[1] ?? names[0]); setSeed('all'); setIndex(0); setSource(file.name); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer el JSON.'); }
    event.target.value = '';
  }

  const options = variants.map(v => ({ value: v, label: v }));
  const series = selected.map(run => ({
    name: `${run.variant === baseline ? 'Referencia' : 'Variante'}: ${run.variant}, semilla ${run.seed}`,
    points: run.checkpoints.map(p => [p.tokens, p.val_loss] as [number, number]),
    color: run.variant === baseline ? 'var(--viz-1)' : 'var(--viz-5)', dashed: run.variant === baseline,
  }));
  return <Widget layout="bottom" hint="Carga el JSON del laboratorio, compara variantes y examina los checkpoints y las semillas." onReset={() => { setBaseline(variants[0] ?? ''); setVariant(variants[1] ?? variants[0] ?? ''); setSeed('all'); setIndex(0); setError(''); }}
    controls={<>
      <label style={{ display: 'block', color: 'var(--ink)' }}>Cargar JSON de ablaciones<input type="file" accept="application/json,.json" onChange={load} style={{ display: 'block', width: '100%', marginTop: '0.4rem', color: 'var(--ink)' }} /></label>
      {data && <><Select label="Referencia" value={baseline} onChange={v => { setBaseline(v); setSeed('all'); setIndex(0); }} options={options} /><Select label="Variante" value={variant} onChange={v => { setVariant(v); setSeed('all'); setIndex(0); }} options={options} /><Select label="Semillas visibles" value={seed} onChange={v => { setSeed(v); setIndex(0); }} options={[{ value: 'all', label: 'Todas' }, ...seeds.map(s => ({ value: String(s), label: `Semilla ${s}` }))]} />{steps.length > 1 && <Slider label="Checkpoint" value={selectedIndex} min={0} max={steps.length - 1} step={1} onChange={setIndex} format={v => `${fmtCount(steps[v])} tokens`} />}</>}
    </>}
    readouts={data && tokens !== undefined ? <><Readout label="Tokens" value={fmtCount(tokens)} /><Readout label="Pares completos" value={String(comparisons.length)} /><Readout label="Diferencia media" value={mean === null ? 'sin pareja' : num(mean, 5)} /><Readout label="Intervalo t del 95 %" value={mean === null || margin === null ? 'insuficiente' : `[${num(mean - margin, 5)}, ${num(mean + margin, 5)}]`} /></> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--ink)' }}>No se cargó el archivo: {error}</p>}
    {!data ? <div style={{ color: 'var(--ink)', lineHeight: 1.5 }}><p><strong>Aún no hay resultados cargados.</strong> Ejecuta el laboratorio y selecciona su JSON.</p><p>El objeto contiene <code>runs</code>, un array con una ejecución por variante y semilla. Cada ejecución tiene <code>variant</code> (texto), <code>seed</code> (entero) y <code>checkpoints</code>, un array de objetos con <code>tokens</code> (entero) y <code>val_loss</code> (número). Admite <code>lr</code>, <code>config</code> y <code>selection</code> para documentar el experimento.</p><p>No se muestran resultados hasta cargar mediciones.</p></div> : <div style={{ minWidth: 0, color: 'var(--ink)', lineHeight: 1.5 }}>
      <p>Origen: {source}. Las líneas unen únicamente los checkpoints registrados; la línea vertical marca el punto seleccionado.</p>
      {series.length ? <LineChart series={series} x={{ label: 'Tokens de entrenamiento' }} y={{ label: 'Pérdida de validación' }} marker={tokens} height={260} /> : <p>No hay curvas para esta selección.</p>}
      {baseline === variant ? <p>Elige variantes distintas para calcular diferencias.</p> : <><p>La diferencia es pérdida de la variante menos pérdida de la referencia: un valor negativo favorece a la variante. Se emparejan solo ejecuciones con la misma semilla y exactamente los mismos tokens; no se interpolan checkpoints.</p>{comparisons.length > 0 && <p>{comparisons.map(p => `Semilla ${p.seed}: ${num(p.difference, 5)}`).join(' · ')}</p>}</>}
      <p style={{ color: 'var(--ink-2)', fontSize: '0.88rem' }}>El intervalo t utiliza la desviación muestral de las diferencias y presupone pares independientes, y normalidad de esas diferencias para cobertura exacta. Con tres semillas es muy impreciso; un intervalo que incluye cero no demuestra equivalencia. La semilla compartida por sí sola no garantiza que el protocolo haya emparejado los datos o la aleatoriedad.</p>
      <details><summary>Protocolo, configuración y selección registrados</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.8rem' }}>{JSON.stringify({ protocol: data.protocol, config: data.config, selection: data.selection, runs: selected.map(({ variant: name, seed: s, lr, config, selection }) => ({ variant: name, seed: s, lr, config, selection })) }, null, 2)}</pre></details>
    </div>}
  </Widget>;
}
