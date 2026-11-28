import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2, rng, useWidth } from '@/widgets/kit';

type Unit = { score: number; ability: number; willingness: number; noise: number };
const N = 1600;
const SEED = 272121;
const WINDOW = 0.2;
const BIN = 0.1;
const EFFECT = 1.2;

function sample(): Unit[] {
  const random = rng(SEED);
  return Array.from({ length: N }, () => ({
    score: 2 * random.uniform() - 1,
    ability: Number(random.uniform() < 0.5),
    willingness: random.uniform(),
    noise: 0.8 * (random.uniform() - 0.5),
  }));
}

const UNITS = sample();

// Exact two-sided binomial test under P(right | |X| < h) = 1/2.
export function binomialP(left: number, right: number) {
  const n = left + right;
  if (!n) return 1;
  const extreme = Math.min(left, right);
  let logChoose = 0;
  let tail = 0;
  for (let k = 0; k <= extreme; k++) {
    if (k > 0) logChoose += Math.log(n - k + 1) - Math.log(k);
    tail += Math.exp(logChoose - n * Math.LN2);
  }
  return Math.min(1, 2 * tail);
}

function localIntercept(points: { x: number; y: number }[]) {
  let sw = 0, sx = 0, sxx = 0, sy = 0, sxy = 0;
  for (const point of points) {
    const w = 1 - Math.abs(point.x) / WINDOW;
    sw += w;
    sx += w * point.x;
    sxx += w * point.x * point.x;
    sy += w * point.y;
    sxy += w * point.x * point.y;
  }
  const determinant = sw * sxx - sx * sx;
  return determinant > 1e-12 ? (sy * sxx - sx * sxy) / determinant : NaN;
}

export function calculate(strength: number) {
  const bins = Array.from({ length: 16 }, () => 0);
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  let moved = 0;
  for (const unit of UNITS) {
    const manipulates = unit.ability === 1 && unit.score < 0 && unit.score >= -0.4 && unit.willingness < strength;
    const x = manipulates ? -unit.score / 2 : unit.score;
    if (manipulates) moved++;
    const y = 2 + 0.7 * unit.score + 1.2 * unit.ability + unit.noise + EFFECT * Number(x >= 0);
    if (x >= -0.8 && x < 0.8) bins[Math.min(15, Math.floor((x + 0.8) / BIN))]++;
    if (x >= -WINDOW && x < 0) left.push({ x, y });
    else if (x >= 0 && x < WINDOW) right.push({ x, y });
  }
  const estimate = localIntercept(right) - localIntercept(left);
  const expectedRightAbility = (0.5 + strength) / (1 + strength);
  const expectedLeftAbility = (1 - strength) / (2 - strength);
  const populationJump = EFFECT + 1.2 * (expectedRightAbility - expectedLeftAbility);
  return { bins, left: left.length, right: right.length, moved, estimate, populationJump, p: binomialP(left.length, right.length) };
}

/** Muestra cómo la selección alrededor de un corte altera la densidad y el salto RD. */
export default function ManipulationDensity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [strength, setStrength] = useState(0.7);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const result = useMemo(() => calculate(strength), [strength]);
  const l = 45, r = width - 15, top = 22, bottom = 185;
  const px = (x: number) => l + (x + 0.8) / 1.6 * (r - l);
  const max = Math.max(0.7, ...result.bins.map(count => count / (N * BIN))) * 1.13;
  const py = (value: number) => bottom - value / max * (bottom - top);
  const body = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  const pText = result.p < 0.001 ? (en ? '< 0.001' : '< 0,001') : num(result.p, 3);

  return <Widget locale={locale} layout="bottom" hint={en ? "Increase manipulation and observe what changes in density and the estimated jump." : "Aumenta la manipulación y observa qué cambia en la densidad y en el salto estimado."}
    onReset={() => setStrength(0.7)}
    controls={<Slider label={en ? "Proportion of candidates crossing" : "Proporción de candidatos que cruzan"} min={0} max={1} step={0.05} value={strength} onChange={setStrength} format={value => pct(value, 0)} />}
    readouts={<>
      <Readout label={en ? "Estimated local RD jump" : "Salto RD local estimado"} value={num(result.estimate, 2)} emphasis />
      <Readout label={en ? "True causal effect" : "Efecto causal verdadero"} value={num(EFFECT, 2)} />
      <Readout label={en ? "Observed population jump" : "Salto poblacional observado"} value={num(result.populationJump, 2)} />
      <Readout label={en ? "Exact test: p-value" : "Prueba exacta: valor p"} value={pText} />
    </>}>
    <p style={body}>{en ? "Treatment is received from score 0 onward. The sample is fixed; the control determines which candidates between −0.4 and 0 cross the threshold." : "El tratamiento se recibe a partir de la puntuación 0. La muestra es fija; el control decide qué candidatos de entre −0,4 y 0 cruzan el umbral."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="230" viewBox={`0 0 ${width} 230`} role="img" aria-label={en ? "Histogram of scores on both sides of the threshold" : "Histograma de puntuaciones a ambos lados del umbral"}>
        <line x1={l} x2={r} y1={bottom} y2={bottom} stroke="var(--viz-axis)" />
        <line x1={l} x2={l} y1={top} y2={bottom} stroke="var(--viz-axis)" />
        {[0, 0.5, 1].filter(v => v <= max).map(v => <g key={v}>
          <line x1={l} x2={r} y1={r2(py(v))} y2={r2(py(v))} stroke="var(--viz-grid)" />
          <text x={l - 7} y={r2(py(v) + 4)} textAnchor="end" fill="var(--viz-text)" fontSize="10">{num(v, 1)}</text>
        </g>)}
        {result.bins.map((count, i) => {
          const start = -0.8 + i * BIN, x1 = px(start), x2 = px(start + BIN), y = py(count / (N * BIN));
          return <rect key={i} x={r2(x1 + 1)} y={r2(y)} width={r2(Math.max(0, x2 - x1 - 2))} height={r2(bottom - y)} fill={i < 8 ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={i >= 6 && i <= 9 ? 0.95 : 0.48}>
            <title>{`${num(start, 1)} ${en ? 'to' : 'a'} ${num(start + BIN, 1)}: ${count} ${en ? 'units' : 'unidades'}`}</title>
          </rect>;
        })}
        <line x1={r2(px(0))} x2={r2(px(0))} y1={top} y2={bottom} stroke="var(--viz-axis)" strokeDasharray="4 3" />
        {[-0.8, -0.4, -0.2, 0, 0.2, 0.4, 0.8].map(v => <text key={v} x={r2(px(v))} y={bottom + 16} textAnchor="middle" fill="var(--viz-text)" fontSize="10">{num(v, 1)}</text>)}
        <text x={l} y="13" fill="var(--viz-text)" fontSize="11">{en ? 'Histogram density' : 'Densidad del histograma'}</text>
        <text x={r2((l + r) / 2)} y="226" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{en ? 'Observed score' : 'Puntuación observada'}</text>
      </svg>
    </div>
    <Legend items={[
      { label: en ? 'Untreated' : 'No reciben tratamiento', color: 'var(--viz-1)', kind: 'dot' },
      { label: en ? 'Treated' : 'Reciben tratamiento', color: 'var(--viz-2)', kind: 'dot' },
    ]} />
    <p style={body}>{en ? <>Darker bars indicate the window [−0.2, 0.2): {result.left} scores on the left and {result.right} on the right. Across the sample, {result.moved} of {N} units crossed ({pct(result.moved / N, 1)}).</> : <>Las barras más intensas indican la ventana [−0,2, 0,2): {result.left} puntuaciones a la izquierda y {result.right} a la derecha. En toda la muestra cruzaron {result.moved} de {N} unidades ({pct(result.moved / N, 1)}).</>}</p>
    <p style={body}>{en ? 'The two-sided binomial test compares equal masses in both halves of this fixed window. Under the no-manipulation model they are equal, so the test is exact conditional on the window total. A continuous but sloped density does not imply equal masses: this test does not replace the local density test of ' : 'La prueba binomial bilateral contrasta masas iguales en las dos mitades de esta ventana fija. Bajo el modelo sin manipulación son iguales, así que el contraste es exacto condicionado al total de observaciones en la ventana. Una densidad continua pero inclinada no implica masas iguales: esta prueba no sustituye al contraste local de densidad de '}<a href="https://doi.org/10.1016/j.jeconom.2007.05.005" target="_blank" rel="noreferrer">McCrary</a>{en ? ' or ' : ' o a '}<a href="https://rdpackages.github.io/rddensity/" target="_blank" rel="noreferrer">rddensity</a>{en ? '. A nonsignificant result also does not establish absence of manipulation.' : '. Un resultado no significativo tampoco demuestra ausencia de manipulación.'}</p>
    <p style={body}>{en ? <>Model: initial score S uniform on [−1,1], binary ability B with probability 1/2, independent of S. Among those with B=1 and −0.4 ≤ S &lt; 0, each crosses with the chosen probability and obtains X=−S/2; others retain X=S. Outcome is Y=2+0.7S+1.2B+ε+1.2·1(X≥0), with independent ε uniform on [−0.4,0.4]. The RD jump uses local lines with triangular kernel and bandwidth 0.2, without an interval. The population jump includes the composition change in B as well as the 1.2 effect.</> : <>Modelo: puntuación inicial S uniforme en [−1,1], capacidad B binaria con probabilidad 1/2, ambas independientes. Entre quienes tienen B=1 y −0,4 ≤ S &lt; 0, cada uno cruza con la probabilidad elegida y obtiene X=−S/2; los demás conservan X=S. El resultado es Y=2+0,7S+1,2B+ε+1,2·1(X≥0), con ε uniforme en [−0,4,0,4], independiente. El salto RD usa rectas locales con núcleo triangular y ancho 0,2, sin intervalo. El salto poblacional incluye el cambio de composición en B, además del efecto 1,2.</>}</p>
  </Widget>;
}
