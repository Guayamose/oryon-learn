import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Slider, Toggle, Readout, Legend, num } from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';

export type Vector = { a: number; v: [number, number] };
const gamma = .95;
const reward: [number, number][] = [[-1, -1], [-100, 10], [10, -100]];
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
export const value = (v: [number, number], p: number) => p * v[0] + (1 - p) * v[1];

function backup(a: number, left: Vector, right: Vector, accuracy: number): Vector {
  if (a === 0) return { a, v: [reward[a][0] + gamma * (accuracy * left.v[0] + (1 - accuracy) * right.v[0]), reward[a][1] + gamma * ((1 - accuracy) * left.v[1] + accuracy * right.v[1])] };
  const continuation = .25 * (left.v[0] + left.v[1] + right.v[0] + right.v[1]);
  return { a, v: [reward[a][0] + gamma * continuation, reward[a][1] + gamma * continuation] };
}

// En dos estados cada desigualdad entre planos es lineal en p; su intersección
// con [0, 1] certifica si existe un intervalo donde este plano es estrictamente óptimo.
function prune(rows: Vector[]): Vector[] {
  const unique: Vector[] = [];
  rows.forEach(row => {
    if (!unique.some(x => Math.abs(x.v[0] - row.v[0]) < 1e-9 && Math.abs(x.v[1] - row.v[1]) < 1e-9)) unique.push(row);
  });
  return unique.filter((row, i) => {
    let lo = 0, hi = 1;
    for (let j = 0; j < unique.length; j++) {
      if (j === i) continue;
      const other = unique[j];
      const intercept = row.v[1] - other.v[1];
      const slope = row.v[0] - row.v[1] - other.v[0] + other.v[1];
      if (Math.abs(slope) < 1e-10) { if (intercept < -1e-9) return false; continue; }
      const crossing = -intercept / slope;
      if (slope > 0) lo = Math.max(lo, crossing); else hi = Math.min(hi, crossing);
      if (lo > hi + 1e-9) return false;
    }
    return hi - lo > 1e-8 || unique.length === 1;
  });
}

export function generate(horizon: number, accuracy: number): { all: Vector[]; kept: Vector[] } {
  let kept: Vector[] = [{ a: 0, v: [0, 0] }];
  let all = kept;
  for (let h = 0; h < horizon; h++) {
    all = [];
    for (let a = 0; a < 3; a++) for (const x of kept) for (const y of kept) all.push(backup(a, x, y, accuracy));
    kept = prune(all);
  }
  return { all, kept };
}

/** Envolvente exacta del tigre finito, con vectores dominados y acción óptima. */
export default function AlphaEnvelope({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [horizon, setHorizon] = useState(3);
  const [accuracy, setAccuracy] = useState(.85);
  const [belief, setBelief] = useState(.5);
  const [showPruned, setShowPruned] = useState(false);
  const vectors = useMemo(() => generate(horizon, accuracy), [horizon, accuracy]);
  const discarded = useMemo(() => {
    const rows: Vector[] = [];
    vectors.all.forEach(row => {
      const same = (x: Vector) => Math.abs(x.v[0]-row.v[0]) < 1e-9 && Math.abs(x.v[1]-row.v[1]) < 1e-9;
      if (!vectors.kept.some(same) && !rows.some(same)) rows.push(row);
    });
    return rows;
  }, [vectors]);
  const best = vectors.kept.reduce((x, y) => value(y.v, belief) > value(x.v, belief) ? y : x);
  const bestValue = value(best.v, belief);
  const low = Math.max(-30, Math.min(...vectors.kept.flatMap(x => x.v), -5) - 2);
  const high = Math.max(...vectors.kept.flatMap(x => x.v), 10) + 2;
  const envelope = (p: number) => Math.max(...vectors.kept.map(row => value(row.v, p)));
  return <Widget locale={locale} hint={en ? 'Move the belief and change the horizon or accuracy. Thin lines are plans; the envelope chooses the best.' : 'Mueve la creencia y cambia horizonte o precisión. Las líneas finas son planes; la envolvente escoge el mejor.'} onReset={() => { setHorizon(3); setAccuracy(.85); setBelief(.5); setShowPruned(false); }}
    controls={<><Slider label={en ? 'Horizon' : 'Horizonte'} value={horizon} min={1} max={5} step={1} onChange={setHorizon} /><Slider label={en ? 'Hearing accuracy' : 'Precisión del oído'} value={accuracy} min={.5} max={.95} step={.05} onChange={setAccuracy} /><Slider label={en ? 'Probability of tiger on the left' : 'Probabilidad de tigre a la izquierda'} value={belief} min={0} max={1} step={.01} onChange={setBelief} /><Toggle label={en ? 'Show pruned planes' : 'Mostrar planos podados'} checked={showPruned} onChange={setShowPruned} /></>}
    readouts={<><Readout label={en ? 'Optimal action' : 'Acción óptima'} value={(en ? ['Listen', 'Open left', 'Open right'] : ['Escuchar', 'Abrir izquierda', 'Abrir derecha'])[best.a]} /><Readout label={en ? 'Finite-horizon value' : 'Valor finito'} value={num(bestValue, 3)} /><Readout label={en ? 'Retained / candidate vectors' : 'Vectores conservados / candidatos'} value={`${vectors.kept.length} / ${vectors.all.length}`} /></>}>
    <Legend items={[{ label: en ? 'Listen' : 'Escuchar', color: colors[0], kind: 'line' }, { label: en ? 'Open left' : 'Abrir izquierda', color: colors[1], kind: 'line' }, { label: en ? 'Open right' : 'Abrir derecha', color: colors[2], kind: 'line' }, { label: en ? 'Optimal envelope' : 'Envolvente óptima', color: 'var(--ink-2)', kind: 'line' }, ...(showPruned ? [{ label: en ? 'Pruned' : 'Podado', color: 'var(--ink-3)', kind: 'line' as const }] : [])]} />
    <Plot x={[-.04, 1.04]} y={[low, high]} equal={false} height={280} margin={{ left: 42, right: 16 }} ariaLabel={en ? 'Alpha vectors and optimal envelope; horizontal axis, belief that tiger is left; vertical axis, value' : 'Vectores alfa y envolvente óptima; eje horizontal, creencia de tigre a la izquierda; eje vertical, valor'}>
      {showPruned && discarded.map((row, i) => <FunctionGraph key={`d${i}`} domain={[0, 1]} samples={2} f={p => value(row.v, p)} color="var(--ink-3)" width={1} opacity={.3} />)}
      {vectors.kept.map((row, i) => <FunctionGraph key={i} domain={[0, 1]} samples={2} f={p => value(row.v, p)} color={colors[row.a]} width={1.2} />)}
      <FunctionGraph domain={[0, 1]} f={envelope} color="var(--ink-2)" width={3} />
      <PointMark at={[belief, bestValue]} color="var(--viz-5)" r={5} />
    </Plot>
  </Widget>;
}
