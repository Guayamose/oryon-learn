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

function parseRuns(value: unknown): Run[] {
  if (!value || typeof value !== 'object' || !('runs' in value) || !Array.isArray((value as { runs: unknown }).runs)) {
    throw new Error('el JSON debe contener un array runs, como el runs.json del laboratorio');
  }
  const runs = (value as { runs: unknown[] }).runs;
  if (runs.length === 0 || runs.length > 40) throw new Error('runs debe tener entre 1 y 40 mediciones');
  return runs.map((item, i) => {
    if (!item || typeof item !== 'object') throw new Error(`la medición ${i + 1} no es un objeto`);
    const r = item as Record<string, unknown>;
    if (typeof r.name !== 'string' || !finite(r.tokens_per_second) || r.tokens_per_second <= 0) {
      throw new Error(`la medición ${i + 1} necesita name y tokens_per_second positivo`);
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

function changeLabel(prev: Run | undefined, cur: Run): string {
  if (!prev) return 'Línea base: ' + cur.name;
  const changes = CHANGE_LABELS.filter(([key]) => (prev.config[key] ?? false) !== (cur.config[key] ?? false)).map(([, label]) => label);
  return changes.length ? '+ ' + changes.join(', ') : cur.name;
}

const value = (r: Run, m: Metric) => (m === 'tps' ? r.tps : m === 'mfu' ? r.mfu : r.mem);
const show = (v: number | null, m: Metric) =>
  v == null ? 'sin dato' : m === 'tps' ? `${Math.round(v)} tok/s` : m === 'mfu' ? pct(v) : `${num(v / 1e9, 2)} GB`;

const RECORDED = parseRuns(recordedMeasurements);
const GOOD = 'var(--viz-6)';
const BAD = 'var(--viz-8)';
const BASE = 'var(--viz-1)';

/** Cascada de configuraciones medidas: tasa, MFU y memoria pico tras cada optimización. */
export default function OptimizationWaterfall() {
  const [runs, setRuns] = useState<Run[]>(RECORDED);
  const [source, setSource] = useState('ejecución de referencia de la lección');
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
      const parsed = parseRuns(JSON.parse(raw));
      setRuns(parsed);
      setApplied(parsed.length - 1);
      setSource(origin);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'no se pudo leer el JSON');
    }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) load(await file.text(), `fichero ${file.name}`);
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
      hint="Mueve el control o pulsa una fila para aplicar las optimizaciones hasta ese punto. Cambia de métrica para ver MFU y memoria."
      onReset={() => {
        setRuns(RECORDED);
        setSource('ejecución de referencia de la lección');
        setApplied(RECORDED.length - 1);
        setMetric('tps');
        setError('');
      }}
      controls={
        <>
          <Segmented
            label="Métrica"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'tps', label: 'tokens/s' },
              { value: 'mfu', label: 'MFU' },
              { value: 'mem', label: 'memoria pico' },
            ]}
          />
          <Slider
            label="Optimizaciones aplicadas"
            value={k}
            min={0}
            max={runs.length - 1}
            step={1}
            onChange={(v) => setApplied(Math.round(v))}
            format={(v) => `${Math.round(v)} de ${runs.length - 1}`}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Último cambio" value={k === 0 ? 'ninguno (línea base)' : changeLabel(previous, current)} />
          <Readout label="Tokens por segundo" value={show(current.tps, 'tps')} emphasis={metric === 'tps'} />
          <Readout label="MFU (pico BF16 29.12 TFLOPS)" value={pct(current.mfu)} emphasis={metric === 'mfu'} />
          <Readout label="Memoria pico asignada" value={show(current.mem, 'mem')} emphasis={metric === 'mem'} />
          <Readout label="Aceleración sobre la base" value={`${num(current.tps / base.tps, 2)} ×`} />
          <Readout label="Efecto del cambio" value={stepRatio == null ? 'línea base' : `${num(stepRatio, 3)} × en ${metric === 'tps' ? 'tokens/s' : metric === 'mfu' ? 'MFU' : 'memoria'}`} />
        </>
      }
    >
      <div style={{ minWidth: 0, color: 'var(--ink)' }}>
        <Legend
          items={[
            { label: 'nivel de la fila anterior', color: BASE, kind: 'area' },
            { label: lowerIsBetter ? 'reducción (mejor)' : 'ganancia', color: GOOD, kind: 'area' },
            { label: lowerIsBetter ? 'aumento (peor)' : 'pérdida', color: BAD, kind: 'area' },
          ]}
        />
        <div role="group" aria-label="Cascada de configuraciones medidas" style={{ display: 'grid', gap: '0.35rem', marginTop: '0.5rem' }}>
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
                  <span style={{ minWidth: 0 }}>{changeLabel(runs[i - 1], run)}</span>
                  <span style={{ color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>{show(v, metric)}</span>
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
          Origen: {source}. Escala de las barras: {metric === 'mfu' ? 'de 0 a 100 % del pico' : metric === 'mem' ? 'de 0 a 8 GB; la línea discontinua marca el presupuesto de 7.5 GB' : 'de 0 a la mayor tasa medida'}.
          {source.startsWith('ejecución de referencia') && ' Microlote 1, contexto 1024, datos ya en GPU, sin dropout. Los tres intentos con atención flash fallaron (sin kernel en Windows) y no aparecen.'}
        </p>
        <details style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
          <summary style={{ cursor: 'pointer' }}>Cargar tus mediciones (runs.json del laboratorio)</summary>
          <div style={{ display: 'grid', gap: '0.4rem', marginTop: '0.4rem', minWidth: 0 }}>
            <input type="file" accept="application/json,.json" onChange={loadFile} style={{ maxWidth: '100%', color: 'var(--ink)' }} />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="o pega aquí el JSON"
              style={{ boxSizing: 'border-box', width: '100%', padding: '0.4rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.3rem', resize: 'vertical', font: 'inherit' }}
            />
            <div>
              <Button onClick={() => load(text, 'JSON pegado')}>Cargar texto</Button>
            </div>
            {error && (
              <p role="alert" style={{ margin: 0, color: 'var(--ink)' }}>
                No se cargó: {error}.
              </p>
            )}
          </div>
        </details>
      </div>
    </Widget>
  );
}
