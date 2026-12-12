import { useState, type ChangeEvent, type CSSProperties } from 'react';
import { Widget, Segmented, Slider, Readout, Button, Legend, num, pct } from '@/widgets/kit';
import recordedMeasurements from './measured-runs.json';

/* Modelo de FLOPs de la lección: GPT de p06-l03 (12 capas, d = 768, tabla de posiciones de 1024). */
const D = 768;
const LAYERS = 12;
const nParams = (vocab: number) => vocab * D + 1024 * D + LAYERS * (12 * D * D + 13 * D) + 2 * D;
const flopsPerToken = (vocab: number, context: number) => 6 * nParams(vocab) + 12 * LAYERS * context * D;
/* Pico denso BF16 con acumulación FP32 de la RTX 4060 Laptop: 24 SM × 2370 MHz × 512 FLOPs por ciclo y SM. */
const PEAK = 24 * 2370e6 * 512;
const BUDGET = 7.5e9;
const MEM_SCALE = 8e9;

type Run = {
  name: string;
  tps: number;
  mem: number | null;
  mfu: number;
  config: Record<string, unknown>;
};

type Metric = 'tps' | 'mfu' | 'mem';

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseRuns(value: unknown, english = false): Run[] {
  if (!value || typeof value !== 'object' || !('runs' in value) || !Array.isArray((value as { runs: unknown }).runs)) {
    throw new Error(english ? 'JSON must contain a runs array, as in the lab runs.json' : 'el JSON debe contener un array runs, como el runs.json del laboratorio');
  }
  const runs = (value as { runs: unknown[] }).runs;
  if (runs.length === 0 || runs.length > 40) throw new Error(english ? 'runs must contain 1 to 40 measurements' : 'runs debe tener entre 1 y 40 mediciones');
  return runs.map((item, i) => {
    if (!item || typeof item !== 'object') throw new Error(english ? `measurement ${i + 1} is not an object` : `la medición ${i + 1} no es un objeto`);
    const r = item as Record<string, unknown>;
    if (typeof r.name !== 'string' || !finite(r.tokens_per_second) || r.tokens_per_second <= 0) {
      throw new Error(english ? `measurement ${i + 1} needs a name and positive tokens_per_second` : `la medición ${i + 1} necesita name y tokens_per_second positivo`);
    }
    const config = r.config && typeof r.config === 'object' ? (r.config as Record<string, unknown>) : {};
    const vocab = finite(config.vocab) ? config.vocab : 50257;
    const context = finite(config.context) ? config.context : 1024;
    const mfu = finite(r.mfu) ? r.mfu : (r.tokens_per_second * flopsPerToken(vocab, context)) / PEAK;
    return {
      name: r.name,
      tps: r.tokens_per_second,
      mem: finite(r.peak_memory_bytes) ? r.peak_memory_bytes : null,
      mfu,
      config,
    };
  });
}

const CHANGE_LABELS: [string, string][] = [
  ['tf32', 'TF32'],
  ['bf16', 'BF16 con autocast'],
  ['cudnn', 'atención cuDNN'],
  ['flash', 'atención flash'],
  ['fused', 'AdamW fusionado'],
  ['vocab', 'vocabulario 50304'],
  ['compile', 'torch.compile'],
  ['checkpoint', 'recomputación'],
  ['batch', 'microlote'],
  ['context', 'contexto'],
];

const EN_LABELS: Record<string, string> = { 'BF16 con autocast': 'BF16 autocast', 'atención cuDNN': 'cuDNN attention', 'atención flash': 'flash attention', 'AdamW fusionado': 'fused AdamW', 'vocabulario 50304': 'vocabulary 50304', 'recomputación': 'recomputation', 'microlote': 'microbatch', 'contexto': 'context' };

function changeLabel(prev: Run | undefined, cur: Run, english: boolean): string {
  if (!prev) return (english ? 'Baseline: ' + cur.name.replace('atención matemática', 'mathematical attention') : 'Línea base: ' + cur.name);
  const changes = CHANGE_LABELS.filter(([key]) => (prev.config[key] ?? false) !== (cur.config[key] ?? false)).map(([, label]) => english ? EN_LABELS[label] ?? label : label);
  return changes.length ? '+ ' + changes.join(', ') : cur.name;
}

const value = (r: Run, m: Metric) => (m === 'tps' ? r.tps : m === 'mfu' ? r.mfu : r.mem);
const show = (v: number | null, m: Metric, english: boolean) =>
  v == null ? english ? 'no data' : 'sin dato' : m === 'tps' ? `${Math.round(v)} tok/s` : m === 'mfu' ? pct(v) : `${num(v / 1e9, 2)} GB`;

const RECORDED = parseRuns(recordedMeasurements);
const GOOD = 'var(--viz-6)';
const BAD = 'var(--viz-8)';
const BASE = 'var(--viz-1)';

/** Cascada de configuraciones medidas: tasa, MFU y memoria pico tras cada optimización. */
export default function OptimizationWaterfall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const referenceSource = english ? 'lesson reference run' : 'ejecución de referencia de la lección';
  const [runs, setRuns] = useState<Run[]>(RECORDED);
  const [source, setSource] = useState(referenceSource);
  const [metric, setMetric] = useState<Metric>('tps');
  const [applied, setApplied] = useState(RECORDED.length - 1);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const k = Math.min(applied, runs.length - 1);
  const current = runs[k];
  const previous = k > 0 ? runs[k - 1] : undefined;
  const base = runs[0];
  const scale =
    metric === 'mfu' ? 1 : metric === 'mem' ? Math.max(MEM_SCALE, ...runs.map((r) => r.mem ?? 0)) : Math.max(...runs.map((r) => r.tps)) * 1.05;
  const lowerIsBetter = metric === 'mem';

  function load(raw: string, origin: string) {
    try {
      const parsed = parseRuns(JSON.parse(raw), english);
      setRuns(parsed);
      setApplied(parsed.length - 1);
      setSource(origin);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : english ? 'could not read the JSON' : 'no se pudo leer el JSON');
    }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) load(await file.text(), `${english ? 'file' : 'fichero'} ${file.name}`);
    event.target.value = '';
  }

  const barStyle = (left: number, width: number, color: string, opacity = 1): CSSProperties => ({
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: `${Math.max(0, Math.min(100, 100 * left))}%`,
    width: `${Math.max(0.4, Math.min(100, 100 * width))}%`,
    background: color,
    opacity,
    borderRadius: '2px',
  });

  const ratio = (a: number | null, b: number | null) => (a == null || b == null || b === 0 ? null : a / b);
  const stepRatio = previous ? ratio(value(current, metric), value(previous, metric)) : null;

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Move the control or select a row to apply optimizations up to that point. Change the metric to view MFU and memory.' : 'Mueve el control o pulsa una fila para aplicar las optimizaciones hasta ese punto. Cambia de métrica para ver MFU y memoria.'}
      onReset={() => {
        setRuns(RECORDED);
        setSource(referenceSource);
        setApplied(RECORDED.length - 1);
        setMetric('tps');
        setError('');
      }}
      controls={
        <>
          <Segmented
            label={english ? 'Metric' : 'Métrica'}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'tps', label: 'tokens/s' },
              { value: 'mfu', label: 'MFU' },
              { value: 'mem', label: english ? 'peak memory' : 'memoria pico' },
            ]}
          />
          <Slider
            label={english ? 'Optimizations applied' : 'Optimizaciones aplicadas'}
            value={k}
            min={0}
            max={runs.length - 1}
            step={1}
            onChange={(v) => setApplied(Math.round(v))}
            format={(v) => `${Math.round(v)} ${english ? 'of' : 'de'} ${runs.length - 1}`}
          />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Last change' : 'Último cambio'} value={k === 0 ? english ? 'none (baseline)' : 'ninguno (línea base)' : changeLabel(previous, current, english)} />
          <Readout label={english ? 'Tokens per second' : 'Tokens por segundo'} value={show(current.tps, 'tps', english)} emphasis={metric === 'tps'} />
          <Readout label='MFU' value={pct(current.mfu)} emphasis={metric === 'mfu'} />
          <Readout label={english ? 'Peak allocated memory' : 'Memoria pico asignada'} value={show(current.mem, 'mem', english)} emphasis={metric === 'mem'} />
          <Readout label={english ? 'Speedup over baseline' : 'Aceleración sobre la base'} value={`${num(current.tps / base.tps, 2)} ×`} />
          <Readout label={english ? 'Effect of change' : 'Efecto del cambio'} value={stepRatio == null ? english ? 'baseline' : 'línea base' : `${num(stepRatio, 3)} × ${english ? 'in' : 'en'} ${metric === 'tps' ? 'tokens/s' : metric === 'mfu' ? 'MFU' : english ? 'memory' : 'memoria'}`} />
        </>
      }
    >
      <div style={{ minWidth: 0, color: 'var(--ink)' }}>
        <Legend
          items={[
            { label: english ? 'previous row level' : 'nivel de la fila anterior', color: BASE, kind: 'area' },
            { label: lowerIsBetter ? english ? 'reduction (better)' : 'reducción (mejor)' : english ? 'gain' : 'ganancia', color: GOOD, kind: 'area' },
            { label: lowerIsBetter ? english ? 'increase (worse)' : 'aumento (peor)' : english ? 'loss' : 'pérdida', color: BAD, kind: 'area' },
          ]}
        />
        <div role="group" aria-label={english ? 'Measured configuration waterfall' : 'Cascada de configuraciones medidas'} style={{ display: 'grid', gap: '0.35rem', marginTop: '0.5rem' }}>
          {runs.map((run, i) => {
            const v = value(run, metric);
            const pv = i > 0 ? value(runs[i - 1], metric) : null;
            const active = i <= k;
            let bars: CSSProperties[] = [];
            if (v != null) {
              if (i === 0 || pv == null) bars = [barStyle(0, v / scale, BASE)];
              else {
                const lo = Math.min(v, pv);
                const better = lowerIsBetter ? v < pv : v > pv;
                bars = [barStyle(0, lo / scale, BASE, 0.35), barStyle(lo / scale, Math.abs(v - pv) / scale, better ? GOOD : BAD)];
              }
            }
            return (
              <button
                key={i}
                type="button"
                onClick={() => setApplied(i)}
                aria-pressed={i === k}
                style={{
                  display: 'block',
                  width: '100%',
                  minWidth: 0,
                  textAlign: 'left',
                  padding: '0.3rem 0.45rem',
                  border: `1px solid ${i === k ? 'var(--accent)' : 'var(--line)'}`,
                  borderRadius: '0.3rem',
                  background: i === k ? 'var(--accent-softer)' : 'var(--surface)',
                  color: 'var(--ink)',
                  opacity: active ? 1 : 0.4,
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.2rem 0.6rem', fontSize: '0.85rem' }}>
                  <span style={{ minWidth: 0 }}>{changeLabel(runs[i - 1], run, english)}</span>
                  <span style={{ color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>{show(v, metric, english)}</span>
                </span>
                <span aria-hidden="true" style={{ position: 'relative', display: 'block', height: '0.75rem', marginTop: '0.25rem', background: 'var(--surface-2)', borderRadius: '2px' }}>
                  {bars.map((s, j) => (
                    <span key={j} style={s} />
                  ))}
                  {metric === 'mem' && <span style={{ position: 'absolute', top: '-2px', bottom: '-2px', left: `${(100 * BUDGET) / scale}%`, borderLeft: '2px dashed var(--ink-2)' }} />}
                </span>
              </button>
            );
          })}
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--ink-2)', margin: '0.5rem 0 0', lineHeight: 1.45 }}>
          {english ? 'Source' : 'Origen'}: {source}. {english ? 'Bar scale' : 'Escala de las barras'}: {metric === 'mfu' ? english ? '0 to 100% of peak' : 'de 0 a 100 % del pico' : metric === 'mem' ? english ? '0 to 8 GB; the dashed line marks the 7.5 GB budget' : 'de 0 a 8 GB; la línea discontinua marca el presupuesto de 7.5 GB' : english ? '0 to the highest measured rate' : 'de 0 a la mayor tasa medida'}.
          {english ? ' Imported MFU uses the file value; if absent, it is calculated using the 29.12 TFLOPS fallback peak.' : ' La MFU importada usa el valor del archivo; si falta, se calcula con el pico alternativo de 29.12 TFLOPS.'}
          {source === referenceSource && (english ? ' Microbatch 1, context 1024, data already on GPU, no dropout. The three flash attention attempts failed (no kernel on Windows) and are omitted.' : ' Microlote 1, contexto 1024, datos ya en GPU, sin dropout. Los tres intentos con atención flash fallaron (sin kernel en Windows) y no aparecen.')}
        </p>
        <details style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
          <summary style={{ cursor: 'pointer' }}>{english ? 'Load your measurements (lab runs.json)' : 'Cargar tus mediciones (runs.json del laboratorio)'}</summary>
          <div style={{ display: 'grid', gap: '0.4rem', marginTop: '0.4rem', minWidth: 0 }}>
            <input type="file" accept="application/json,.json" onChange={loadFile} style={{ maxWidth: '100%', color: 'var(--ink)' }} />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder={english ? 'or paste JSON here' : 'o pega aquí el JSON'}
              style={{ boxSizing: 'border-box', width: '100%', padding: '0.4rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.3rem', resize: 'vertical', font: 'inherit' }}
            />
            <div>
              <Button onClick={() => load(text, english ? 'pasted JSON' : 'JSON pegado')}>{english ? 'Load text' : 'Cargar texto'}</Button>
            </div>
            {error && (
              <p role="alert" style={{ margin: 0, color: 'var(--ink)' }}>
                {english ? 'Could not load:' : 'No se cargó:'} {error}.
              </p>
            )}
          </div>
        </details>
      </div>
    </Widget>
  );
}
