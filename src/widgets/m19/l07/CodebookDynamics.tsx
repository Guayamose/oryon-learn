import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segmented, Toggle, Widget, num, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Method = 'gradient' | 'ema';
type State = { codes: Vec2[]; counts: number[]; sums: Vec2[]; idle: number[]; step: number; resets: number };
const K = 16;
const SIZE = 512;
const DECAY = 0.85;
const LEARNING_RATE = 0.5;
const CENTERS: Vec2[] = [[-2, -2], [2, -2], [-2, 2], [2, 2]];

/** Modelo de datos: mezcla equiprobable de cuatro normales isotrópicas de σ=0,45. */
function makePoints(): Vec2[] {
  const random = rng(190719);
  return Array.from({ length: SIZE }, (_, i) => {
    const center = CENTERS[i % CENTERS.length];
    return [center[0] + random.normal(0, 0.45), center[1] + random.normal(0, 0.45)];
  });
}
const DATA = makePoints();

function initial(): State {
  const random = rng(7019);
  return {
    codes: Array.from({ length: K }, (_, i) => {
      const c: Vec2 = i < 4 ? CENTERS[i] : [4.1, 4.1];
      return [c[0] + random.normal(0, 0.1), c[1] + random.normal(0, 0.1)];
    }),
    counts: Array(K).fill(0), sums: Array.from({ length: K }, () => [0, 0] as Vec2),
    idle: Array(K).fill(0), step: 0, resets: 0,
  };
}

function assign(codes: Vec2[]) {
  const count = Array(K).fill(0) as number[];
  const sum = Array.from({ length: K }, () => [0, 0] as Vec2);
  const distance = DATA.map(([x, y]) => {
    let winner = 0;
    let best = Infinity;
    for (let j = 0; j < K; j++) {
      const d = (x - codes[j][0]) ** 2 + (y - codes[j][1]) ** 2;
      if (d < best) { winner = j; best = d; }
    }
    count[winner]++;
    sum[winner][0] += x;
    sum[winner][1] += y;
    return best;
  });
  const entropy = -count.reduce((s, n) => n ? s + (n / SIZE) * Math.log(n / SIZE) : s, 0);
  return { count, sum, distance, perplexity: Math.exp(entropy), mse: distance.reduce((a, b) => a + b, 0) / SIZE };
}

function advance(state: State, method: Method, restart: boolean): State {
  const { count, sum } = assign(state.codes);
  const codes = state.codes.map((v) => [...v] as Vec2);
  const counts = [...state.counts];
  const sums = state.sums.map((v) => [...v] as Vec2);
  const idle = [...state.idle];
  for (let j = 0; j < K; j++) {
    idle[j] = count[j] ? 0 : idle[j] + 1;
    if (method === 'gradient') {
      // Descenso para mean_i ||x_i - e_asignado||², con asignaciones fijas.
      codes[j][0] += 2 * LEARNING_RATE * (sum[j][0] - count[j] * codes[j][0]) / SIZE;
      codes[j][1] += 2 * LEARNING_RATE * (sum[j][1] - count[j] * codes[j][1]) / SIZE;
    } else {
      counts[j] = DECAY * counts[j] + (1 - DECAY) * count[j];
      sums[j][0] = DECAY * sums[j][0] + (1 - DECAY) * sum[j][0];
      sums[j][1] = DECAY * sums[j][1] + (1 - DECAY) * sum[j][1];
      if (counts[j] > 1e-9) codes[j] = [sums[j][0] / counts[j], sums[j][1] / counts[j]];
    }
  }
  let resets = state.resets;
  if (restart) {
    for (let j = 0; j < K; j++) {
      if (idle[j] < 8) continue;
      // Después de cada reinicio se recalculan las distancias: no duplicar el mismo punto.
      const distances = assign(codes).distance;
      const index = distances.indexOf(Math.max(...distances));
      codes[j] = [...DATA[index]];
      idle[j] = 0;
      counts[j] = 0;
      sums[j] = [0, 0];
      resets++;
    }
  }
  return { codes, counts, sums, idle, step: state.step + 1, resets };
}

/** Intersección de un polígono convexo con el semiplano a*x+b*y <= c. */
function clip(poly: Vec2[], a: number, b: number, c: number): Vec2[] {
  if (!poly.length) return [];
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] - c, fq = a * q[0] + b * q[1] - c;
    const insideP = fp <= 1e-9, insideQ = fq <= 1e-9;
    if (insideP) out.push(p);
    if (insideP !== insideQ) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}
function cells(codes: Vec2[]) {
  return codes.map(([x, y], i) => {
    let poly: Vec2[] = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
    for (let j = 0; j < K; j++) {
      if (j === i) continue;
      const [u, v] = codes[j];
      poly = clip(poly, 2 * (u - x), 2 * (v - y), u * u + v * v - x * x - y * y);
    }
    return poly;
  });
}
function DataPoints() {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" opacity={0.52}>{DATA.map(([x, y], i) => <circle key={i} cx={sx(x)} cy={sy(y)} r={1.7} />)}</g>;
}

export default function CodebookDynamics({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [method, setMethod] = useState<Method>('gradient');
  const [restart, setRestart] = useState(false);
  const [state, setState] = useState<State>(initial);
  const [playing, setPlaying] = useState(false);
  const stats = useMemo(() => assign(state.codes), [state.codes]);
  const regions = useMemo(() => cells(state.codes), [state.codes]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setState((s) => advance(s, method, restart)), 180);
    return () => window.clearInterval(timer);
  }, [playing, method, restart]);
  const reset = () => { setPlaying(false); setState(initial()); };
  return <Widget locale={locale} layout="bottom" hint={tr("Avanza el entrenamiento y activa el reinicio. Observa las celdas sin asignaciones y la perplejidad.")} onReset={() => { setMethod('gradient'); setRestart(false); reset(); }}
    controls={<>
      <Segmented label={tr("Actualización del codebook")} value={method} onChange={(value: Method) => { setMethod(value); reset(); }} options={[{ value: 'gradient', label: tr("Gradiente") }, { value: 'ema', label: 'EMA' }]} />
      <Toggle label={tr("Reiniciar códigos sin uso")} checked={restart} onChange={setRestart} />
      <Button onClick={() => setState((s) => advance(s, method, restart))}>{""}{tr("Un paso")}{""}</Button>
      <Button onClick={() => setPlaying((p) => !p)}>{playing ? tr("Pausar") : tr("Entrenar")}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Paso")} value={String(state.step)} />
      <Readout label={tr("Códigos usados")} value={`${stats.count.filter((n) => n > 0).length} / ${K}`} />
      <Readout label={tr("Perplejidad de uso")} value={num(stats.perplexity, 2)} emphasis />
      <Readout label={tr("Error cuadrático medio")} value={num(stats.mse, 3)} />
      <Readout label={tr("Reinicios")} value={String(state.resets)} />
    </>}>
    <Legend items={[{ label: tr("Datos"), color: 'var(--ink-2)', kind: 'dot' }, { label: tr("Código usado"), color: 'var(--viz-2)', kind: 'dot' }, { label: tr("Código sin asignaciones"), color: 'var(--viz-1)', kind: 'dot' }]} />
    <div style={{ maxWidth: 420, margin: '0 auto' }}>
      <Plot x={[-5, 5]} y={[-5, 5]} ariaLabel={tr("Puntos, códigos y celdas de Voronói")}>
        {regions.map((poly, i) => <Curve key={i} points={poly} closed color="var(--ink-3)" width={0.8} opacity={0.7} />)}
        <DataPoints />
        {state.codes.map((p, i) => <PointMark key={i} at={p} r={5} color={stats.count[i] ? 'var(--viz-2)' : 'var(--viz-1)'} hollow={!stats.count[i]} />)}
      </Plot>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Son 512 puntos reproducibles: cuatro gaussianas isotrópicas de desviación 0,45, centradas en (±2, ±2), con igual número de muestras. Cuatro códigos empiezan cerca de las nubes y doce cerca de x = 4,1 e y = 4,1. La celda asigna el punto al código más próximo. La perplejidad es exp(−Σ p log p), con p calculada sobre todos los puntos; mide equilibrio de uso, no calidad de reconstrucción por sí sola.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {"\n      "}{tr("Cada paso usa todos los datos. Gradiente aplica descenso a la distancia cuadrática media; EMA suaviza conteos y sumas con factor 0,85. Si activas reinicio, tras ocho pasos sin asignaciones se coloca el código en el punto peor representado. Los datos son fijos: esto aísla la cuantización, no entrena un codificador neuronal.")}{"\n    "}</p>
  </Widget>;
}
