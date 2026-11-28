import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, RichText, Slider, Toggle, Widget, num, pct, rng, type Vec2 } from '@/widgets/kit';

const PANELS = 64;
const STEPS = 400;
const LEFT = -5;
const RIGHT = 5;
const INITIAL_SEED = 2026;
const MAX_SAMPLES = 1024;

/** Integral numérica de la densidad normal entre 0 y x mediante Simpson compuesto. */
function normalCdf(x: number): number {
  const h = x / PANELS;
  let sum = 1 + Math.exp(-x * x / 2);
  for (let i = 1; i < PANELS; i++) {
    const u = i * h;
    sum += (i % 2 ? 4 : 2) * Math.exp(-u * u / 2);
  }
  return 0.5 + h * sum / (3 * Math.sqrt(2 * Math.PI));
}
const exactGelu = (x: number) => x * normalCdf(x);
const tanhGelu = (x: number) => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
const GRID = Array.from({ length: STEPS + 1 }, (_, i) => {
  const x = LEFT + (RIGHT - LEFT) * i / STEPS;
  const cdf = normalCdf(x);
  const gelu = x * cdf;
  return { x, cdf, gelu, approx: tanhGelu(x) };
});
const ERROR_CURVE: Vec2[] = GRID.map((p) => [p.x, 1000 * Math.abs(p.approx - p.gelu)]);
const MAX_ERROR = GRID.reduce((a, p) => Math.abs(p.approx - p.gelu) > Math.abs(a.approx - a.gelu) ? p : a);

/** Número de valores uniformes menores que p en una muestra ordenada. */
function countBelow(sorted: number[], p: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (sorted[mid] < p) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Promedia máscaras Bernoulli reproducibles y compara GELU con su aproximación tanh. */
export default function GeluMask({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(32);
  const [x, setX] = useState(1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [showApprox, setShowApprox] = useState(true);
  const draws = useMemo(() => {
    const generator = rng(seed);
    return Array.from({ length: MAX_SAMPLES }, () => generator.uniform());
  }, [seed]);
  const sorted = useMemo(() => draws.slice(0, n).sort((a, b) => a - b), [draws, n]);
  const monteCarlo: Vec2[] = GRID.map((p) => [p.x, p.x * countBelow(sorted, p.cdf) / n]);
  const exact: Vec2[] = GRID.map((p) => [p.x, p.gelu]);
  const approximate: Vec2[] = GRID.map((p) => [p.x, p.approx]);
  const probability = normalCdf(x);
  const accepted = countBelow(sorted, probability);
  const empirical = x * accepted / n;
  const theory = exactGelu(x);
  const standardError = Math.abs(x) * Math.sqrt(probability * (1 - probability) / n);
  const yMin = Math.min(-0.5, ...monteCarlo.map((p) => p[1])) - 0.15;
  const approxError = Math.abs(MAX_ERROR.approx - MAX_ERROR.gelu);

  return <Widget
    layout="bottom"
    hint={en ? 'Choose x and the number of samples. Change the seed to observe another realization and compare the mean curve with the expectation.' : 'Elige x y el número de muestras. Cambia de semilla para observar otra realización y compara la curva media con la esperanza.'}
    onReset={() => { setN(32); setX(1); setSeed(INITIAL_SEED); setShowApprox(true); }}
    controls={<>
      <Slider label={en ? 'Input $x$' : 'Entrada $x$'} value={x} min={LEFT} max={RIGHT} step={0.1} onChange={setX} />
      <Slider label={en ? 'Number of masks $N$' : 'Número de máscaras $N$'} value={n} min={1} max={MAX_SAMPLES} step={1} onChange={setN} format={(v) => String(v)} />
      <Toggle label={en ? 'Overlay tanh' : 'Superponer tanh'} checked={showApprox} onChange={setShowApprox} />
      <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another seed' : 'Otra semilla'}</Button>
    </>}
    readouts={<>
      <Readout label={en ? String.raw`Probability $\Phi(x)$` : String.raw`Probabilidad $\Phi(x)$`} value={probability < 0.00005 ? '< 0.01 %' : probability > 0.99995 ? '> 99.99 %' : pct(probability, 2)} />
      <Readout label={en ? 'Active masks' : 'Máscaras activas'} value={`${accepted} / ${n}`} />
      <Readout label={en ? 'Mean of $xB$' : 'Media de $xB$'} value={num(empirical, 4)} color="var(--viz-5)" />
      <Readout label={en ? 'Computed GELU' : 'GELU calculada'} value={num(theory, 4)} color="var(--viz-1)" emphasis />
      <Readout label={en ? 'Theoretical standard error' : 'Error estándar teórico'} value={standardError > 0 && standardError < 0.00005 ? '< 0.0001' : num(standardError, 4)} />
      <Readout label={en ? 'Seed' : 'Semilla'} value={String(seed)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}><RichText text={en ? String.raw`For each $x$, take $B_j(x)=\mathbf{1}[U_j<\Phi(x)]$ with $U_j$ uniform on $[0,1)$. Each mask is Bernoulli with probability $\Phi(x)$ and the mean of $xB_j(x)$ estimates $x\Phi(x)$.` : String.raw`Para cada $x$, toma $B_j(x)=\mathbf{1}[U_j<\Phi(x)]$ con $U_j$ uniforme en $[0,1)$. Cada máscara es Bernoulli de probabilidad $\Phi(x)$ y la media de $xB_j(x)$ estima $x\Phi(x)$.`} /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', gap: '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'A random mean and its expectation' : 'Una media aleatoria y su esperanza'}</strong>
          <Legend items={[
            { label: 'GELU', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'Mean of masks' : 'Media de máscaras', color: 'var(--viz-5)', kind: 'line' },
            ...(showApprox ? [{ label: en ? 'Tanh approximation' : 'Aproximación tanh', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]} />
          <Plot x={[LEFT - 0.2, RIGHT + 0.2]} y={[yMin, 5.3]} equal={false} height={260} margin={{ bottom: 28, left: 32, right: 15 }} xLabel="x" ariaLabel={en ? 'GELU, tanh approximation and mean of masks' : 'GELU, aproximación tanh y media de máscaras'}>
            <Curve points={exact} color="var(--viz-1)" width={2.5} />
            {showApprox && <Curve points={approximate} color="var(--ink-2)" width={1.5} dashed />}
            <Curve points={monteCarlo} color="var(--viz-5)" width={2} />
            <PointMark at={[x, theory]} color="var(--viz-1)" r={5} />
            <PointMark at={[x, empirical]} color="var(--viz-5)" r={4} />
          </Plot>
          <p style={{ fontSize: 'var(--text-sm)', margin: '0.25rem 0' }}>{en ? 'The same uniform draws are reused at every x, so estimates at different points are correlated. Increasing N keeps the previous sequence; the error of a realization need not decrease at every step.' : 'Se reutilizan los mismos uniformes en todas las abscisas, así que las estimaciones entre puntos están correlacionadas. Al aumentar N se conserva la secuencia anterior; el error de una realización no tiene por qué disminuir en cada paso.'}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'Error of the tanh approximation' : 'Error de la aproximación tanh'}</strong>
          <p style={{ fontSize: 'var(--text-sm)', margin: '0.25rem 0' }}>{en ? 'On the 401-point grid over [−5, 5], the maximum absolute error is ' : 'En la malla de 401 puntos de [−5, 5], el error absoluto máximo es '}{num(approxError, 6)}{en ? '. The plot multiplies it by 1000: its maximum is ' : '. El gráfico lo multiplica por 1000: su máximo es '}{num(1000 * approxError, 3)}{en ? ', at x = ' : ', en x = '}{num(MAX_ERROR.x, 3)}.</p>
          <Plot x={[LEFT, RIGHT]} y={[0, 0.55]} equal={false} height={260} margin={{ bottom: 28, left: 35, right: 15 }} xLabel="x" yLabel="error × 1000" ariaLabel={en ? 'Absolute grid error between the tanh approximation and GELU' : 'Error absoluto en la malla entre la aproximación tanh y GELU'}>
            <Curve points={ERROR_CURVE} color="var(--viz-2)" width={2.3} />
            <PointMark at={[MAX_ERROR.x, 1000 * approxError]} color="var(--viz-2)" r={4} />
          </Plot>
          <p style={{ fontSize: 'var(--text-sm)', margin: '0.25rem 0' }}><RichText text={en ? String.raw`The maximum is searched only on the grid; this does not prove the continuous maximum. To draw $\Phi$, the normal density is numerically integrated using 64 Simpson subintervals.` : String.raw`El máximo se busca solo en la malla, no es una demostración del máximo continuo. Para dibujar $\Phi$ se integra numéricamente la densidad normal con 64 subintervalos de Simpson.`} /></p>
        </div>
      </div>
    </div>
  </Widget>;
}
