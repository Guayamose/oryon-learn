import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, pct } from '@/widgets/kit';
import saved from './sampling.json';

/**
 * Distribución del siguiente token con temperatura, top-k y top-p, calculada sobre todos los
 * logits guardados por el laboratorio (sampling_snapshot), y la muestra registrada para cada
 * combinación de la rejilla. El orden es el del laboratorio: temperatura, top-k, top-p.
 */
type Snapshot = {
  model: string; revision: string; prompt: string; seed: number; max_new_tokens: number;
  grid: { temps: number[]; top_k: number[]; top_p: number[] };
  top_ids: number[]; top_text: string[]; all_logits: number[]; samples: Record<string, string>;
};
const data = saved as Snapshot;
const temps = data.grid.temps.map(String);
const topKs = data.grid.top_k.map(String);
const topPs = data.grid.top_p.map(String);
const INITIAL = { temp: '0.7', k: '0', p: '0.95' };
// Python escribe 1.0 como "1.0" en la clave de la muestra; String(1) da "1".
const pyNum = (s: string) => (s.includes('.') ? s : `${s}.0`);
const visible = (s: string) => s.replaceAll(' ', '·').replaceAll('\n', '↵');

function filter(temp: number, k: number, p: number) {
  const n = data.all_logits.length;
  const z = data.all_logits.map((v) => v / temp);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => z[b] - z[a] || a - b);
  const max = z[order[0]];
  const tempered = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) { tempered[i] = Math.exp(z[i] - max); total += tempered[i]; }
  for (let i = 0; i < n; i++) tempered[i] /= total;
  // top-k: se conservan los logits mayores o iguales que el k-ésimo (empates incluidos)
  const kept = k > 0 ? order.filter((id) => z[id] >= z[order[k - 1]]) : order;
  let massK = 0;
  for (const id of kept) massK += tempered[id];
  // top-p sobre la distribución tras top-k: prefijo mínimo con masa >= p
  let retained = kept.length;
  if (p < 1) {
    let before = 0;
    retained = 0;
    while (retained < kept.length && before < p) { before += tempered[kept[retained]] / massK; retained++; }
  }
  const nucleus = kept.slice(0, retained);
  let mass = 0;
  for (const id of nucleus) mass += tempered[id];
  const final = new Map<number, number>();
  let entropy = 0;
  for (const id of nucleus) {
    const f = tempered[id] / mass;
    final.set(id, f);
    if (f > 0) entropy -= f * Math.log2(f);
  }
  const shown = data.top_ids.map((id, i) => ({ id, text: data.top_text[i], tempered: tempered[id], final: final.get(id) ?? 0 }));
  const outside = Math.max(0, 1 - shown.reduce((s, x) => s + x.final, 0));
  return { shown, retained, mass, entropy, outside };
}

export default function SamplingExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [temp, setTemp] = useState(INITIAL.temp);
  const [k, setK] = useState(INITIAL.k);
  const [p, setP] = useState(INITIAL.p);
  const r = useMemo(() => filter(Number(temp), Number(k), Number(p)), [temp, k, p]);
  const sample = data.samples[`${pyNum(temp)}|${k}|${pyNum(p)}`];
  const scale = Math.max(...r.shown.map((x) => Math.max(x.final, x.tempered)), 1e-9);
  return (
    <Widget
      layout="bottom"
      hint={english ? 'Change temperature, top-k, and top-p. The thin bar is probability after temperature; the thick one is the final probability after truncation and renormalization.' : 'Cambia temperatura, top-k y top-p. La barra fina es la probabilidad tras la temperatura; la gruesa, la final tras truncar y renormalizar.'}
      onReset={() => { setTemp(INITIAL.temp); setK(INITIAL.k); setP(INITIAL.p); }}
      controls={<>
        <Segmented label={english ? 'Temperature' : 'Temperatura'} value={temp} onChange={setTemp} options={temps.map((t) => ({ value: t, label: t }))} />
        <Segmented label="Top-k" value={k} onChange={setK} options={topKs.map((t) => ({ value: t, label: t === '0' ? english ? 'unlimited' : 'sin límite' : t }))} />
        <Segmented label="Top-p" value={p} onChange={setP} options={topPs.map((t) => ({ value: t, label: t === '1' ? english ? '1 (no nucleus)' : '1 (sin núcleo)' : t }))} />
      </>}
      readouts={<>
        <Readout label={english ? 'Tokens retained' : 'Tokens retenidos'} value={String(r.retained)} emphasis />
        <Readout label={english ? 'Mass retained before renormalization' : 'Masa retenida antes de renormalizar'} value={pct(r.mass, 1)} />
        <Readout label={english ? 'Final entropy' : 'Entropía final'} value={`${r.entropy.toFixed(2)} bits`} />
        <Readout label={english ? 'Final probability outside the 8 bars' : 'Probabilidad final fuera de las 8 barras'} value={pct(r.outside, 1)} />
      </>}
    >
      <div style={{ color: 'var(--ink)', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.5rem' }}><strong>{data.model}</strong> · {english ? 'context' : 'contexto'} <code>{data.prompt}</code> · {data.all_logits.length} logits</p>
        <Legend items={[
          { label: english ? 'After temperature' : 'Tras la temperatura', color: 'var(--viz-3)', kind: 'area' },
          { label: english ? 'Final: after top-k, top-p, and renormalization' : 'Final: tras top-k, top-p y renormalizar', color: 'var(--viz-1)', kind: 'area' },
        ]} />
        <div style={{ display: 'grid', gap: '0.35rem', marginTop: '0.5rem' }}>
          {r.shown.map((row) => (
            <div key={row.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(3.5rem, 6rem) minmax(0, 1fr) minmax(0, 4.6rem)', gap: '0.5rem', alignItems: 'center', fontSize: '0.83rem' }}>
              <code title={`ID ${row.id}`} style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{visible(row.text)}</code>
              <div style={{ display: 'grid', gap: '2px', minWidth: 0 }}>
                <div style={{ height: '0.3rem', width: `${(100 * row.tempered / scale).toFixed(2)}%`, background: 'var(--viz-3)', borderRadius: '0.15rem' }} />
                <div style={{ height: '0.65rem', width: `${(100 * row.final / scale).toFixed(2)}%`, background: 'var(--viz-1)', borderRadius: '0.15rem' }} />
              </div>
              <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: row.final === 0 ? 'var(--ink-3)' : 'var(--ink)' }}>{row.final === 0 ? english ? 'excluded' : 'fuera' : pct(row.final, 1)}</span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '0.84rem', lineHeight: 1.5, color: 'var(--ink-2)', margin: '0.6rem 0' }}>
          {english ? 'The eight highest-logit tokens (· marks a leading space). Temperature does not change their order; it changes how much mass they receive and whether they survive filtering.' : 'Los ocho tokens de mayor logit (· marca un espacio inicial). Su orden no cambia con la temperatura; lo que cambia es cuánta masa reciben y si sobreviven al filtro.'}
        </p>
        <p style={{ margin: '0.4rem 0 0.25rem' }}><strong>{english ? 'Recorded sample' : 'Muestra registrada'}</strong> · {english ? 'seed' : 'semilla'} {data.seed}, {english ? 'up to' : 'hasta'} {data.max_new_tokens} {english ? 'new tokens' : 'tokens nuevos'}</p>
        <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', borderLeft: '3px solid var(--viz-1)', paddingLeft: '0.7rem', margin: 0 }}>
          {sample ?? (english ? 'No sample recorded for this combination.' : 'No hay muestra registrada para esta combinación.')}
        </p>
      </div>
    </Widget>
  );
}
