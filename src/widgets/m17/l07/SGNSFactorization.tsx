import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2, rng } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

// Misma matriz explícita que el control sintético del laboratorio de la lección.
const counts = [[12, 4, 3, 1], [3, 11, 2, 4], [1, 2, 10, 7], [5, 1, 4, 10]];
const words = ['w₁', 'w₂', 'w₃', 'w₄'], contexts = ['c₁', 'c₂', 'c₃', 'c₄'];
const n = counts.length;
const rowSums = counts.map(row => row.reduce((a, b) => a + b, 0));
const columnSums = contexts.map((_, j) => counts.reduce((sum, row) => sum + row[j], 0));
const total = rowSums.reduce((a, b) => a + b, 0);
const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
const softplus = (x: number) => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));

export function factorize(dim: number, k: number, steps: number) {
  const random = rng(17071);
  const W = Array.from({ length: n }, () => Array.from({ length: dim }, () => random.normal(0, .12)));
  const C = Array.from({ length: n }, () => Array.from({ length: dim }, () => random.normal(0, .12)));
  const negative = rowSums.map(row => columnSums.map(col => k * row * col / total));
  const target = counts.map((row, i) => row.map((a, j) => Math.log(a / negative[i][j])));
  const matrix = () => W.map(w => C.map(c => w.reduce((sum, v, d) => sum + v * c[d], 0)));
  for (let step = 0; step < steps; step++) {
    const scores = matrix();
    const grad = scores.map((row, i) => row.map((score, j) => (-counts[i][j] * sigmoid(-score) + negative[i][j] * sigmoid(score)) / total));
    const gradW = W.map((row, i) => row.map((_, d) => grad[i].reduce((sum, value, j) => sum + value * C[j][d], 0)));
    const gradC = C.map((row, j) => row.map((_, d) => grad.reduce((sum, values, i) => sum + values[j] * W[i][d], 0)));
    for (let i = 0; i < n; i++) for (let d = 0; d < dim; d++) { W[i][d] -= .8 * gradW[i][d]; C[i][d] -= .8 * gradC[i][d]; }
  }
  const scores = matrix();
  let squared = 0, loss = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    squared += (scores[i][j] - target[i][j]) ** 2;
    loss += counts[i][j] * softplus(-scores[i][j]) + negative[i][j] * softplus(scores[i][j]);
  }
  return { scores, target, rmse: Math.sqrt(squared / (n * n)), loss: loss / total };
}

export default function SGNSFactorization({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [dim, setDim] = useState(4), [k, setK] = useState(2), [steps, setSteps] = useState(1000);
  const data = useMemo(() => factorize(dim, k, steps), [dim, k, steps]);
  const extent = Math.max(1, ...data.scores.flat().map(Math.abs), ...data.target.flat().map(Math.abs)) * 1.1;
  const shade = (value: number) => `color-mix(in srgb, ${value < 0 ? 'var(--viz-2)' : 'var(--viz-1)'} ${r2(Math.min(70, 70 * Math.abs(value) / extent))}%, var(--surface))`;
  const plotX = (v: number) => r2(40 + 230 * (v + extent) / (2 * extent));
  const plotY = (v: number) => r2(240 - 200 * (v + extent) / (2 * extent));
  const reset = () => { setDim(4); setK(2); setSteps(1000); };
  const panel = (matrix: number[][], title: string) => <div style={{minWidth:245,flex:'1 1 245px'}}>
    <table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',fontVariantNumeric:'tabular-nums',textAlign:'center'}}>
      <caption style={{textAlign:'left',fontWeight:600,marginBottom:6}}>{title}</caption>
      <thead><tr><th scope="col">{english ? 'Center' : 'Centro'}</th>{contexts.map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead>
      <tbody>{matrix.map((row, i) => <tr key={words[i]}><th scope="row">{words[i]}</th>{row.map((v,j) => <td key={contexts[j]} style={{padding:'7px 3px',background:shade(v),color:'var(--ink)',border:'1px solid var(--line)'}}>{num(v,2)}</td>)}</tr>)}</tbody>
    </table>
  </div>;
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Trained SGNS factorization and shifted PMI' : 'Factorización entrenada de SGNS y PMI desplazada'} onReset={reset}
    hint={english ? 'Compare the trained product matrix with its scalar optimum; change dimension, k, and the number of steps.' : 'Compara la matriz de productos entrenada con su óptimo escalar; cambia la dimensión, k y el número de pasos.'}
    controls={<><Slider label={english ? 'Vector dimension' : 'Dimensión de los vectores'} min={1} max={4} step={1} value={dim} onChange={setDim}/><Slider label={english ? 'Expected negatives k' : 'Negativos esperados k'} min={1} max={5} step={1} value={k} onChange={setK}/><Slider label={english ? 'Full descent steps' : 'Pasos de descenso completo'} min={0} max={3000} step={100} value={steps} onChange={setSteps}/></>}
    readouts={<><Readout label={english ? 'Root mean squared error' : 'Raíz del error cuadrático medio'} value={num(data.rmse,4)}/><Readout label={english ? 'Expected loss per pair' : 'Pérdida esperada por par'} value={num(data.loss,4)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'Training runs in your browser on the lab’s synthetic count matrix: ' : 'Se entrena en tu navegador sobre la matriz de recuentos sintética del laboratorio: '}{counts.map(row => `[${row.join(', ')}]`).join(' · ')}. {english ? 'Rows are centers and columns are contexts. All sixteen counts are positive.' : 'Las filas son centros y las columnas contextos. Los dieciséis recuentos son positivos.'}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:18}}>{panel(data.scores, english ? 'Learned products' : 'Productos aprendidos')}{panel(data.target, 'PMI − ln(k)')}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'Both tables share a color scale: shades of the first color for positive values and of the second for negative values; the numbers show the values. Zero is the background. The scale adjusts to their joint range.' : 'Las dos tablas comparten escala de color: tonos del primer color para valores positivos y del segundo para negativos; las cifras muestran los valores. El cero corresponde al fondo. La escala se ajusta al rango conjunto.'}</p>
    <svg viewBox="0 0 310 280" role="img" aria-label={english ? 'Scatterplot of the 16 trained products against their scalar optima. The diagonal indicates equality.' : 'Dispersión de los 16 productos entrenados frente a los óptimos escalares. La diagonal indica igualdad.'} style={{display:'block',width:'100%',height:'auto',maxWidth:400}}>
      <line x1="40" x2="270" y1="240" y2="240" stroke="var(--ink-2)"/><line x1="40" x2="40" y1="40" y2="240" stroke="var(--ink-2)"/>
      <line x1={plotX(-extent)} y1={plotY(-extent)} x2={plotX(extent)} y2={plotY(extent)} stroke="var(--line)" strokeWidth="2" strokeDasharray="5 4"/>
      {data.target.map((row,i) => row.map((v,j) => <circle key={`${i}-${j}`} cx={plotX(v)} cy={plotY(data.scores[i][j])} r="4" fill="var(--viz-1)" opacity=".8"/>))}
      <text x="155" y="268" textAnchor="middle" fontSize="11" fill="var(--ink)">PMI − ln(k)</text><text transform="translate(13 140) rotate(-90)" textAnchor="middle" fontSize="11" fill="var(--ink)">{english ? 'Learned product' : 'Producto aprendido'}</text>
      <text x="40" y="253" fontSize="10" fill="var(--ink-2)">{num(-extent,1)}</text><text x="270" y="253" textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(extent,1)}</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'Each point represents a cell; the diagonal marks equality. The error shown is the root mean square of differences across the 16 scores, without frequency weighting.' : 'Cada punto representa una celda; la diagonal marca la igualdad. El error mostrado es la raíz de la media de los cuadrados de las diferencias de los 16 scores, sin ponderar por frecuencia.'}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'The loss sums the exact expectation of independent negatives, permits collisions, and uses the column marginal as noise. At each step both gradients are computed using the previous vectors and updated simultaneously, with learning rate 0.8 and seed 17071. The fit uses a different initialization for each dimension; it does not guarantee convergence or monotonic score error. Dimension restricts the matrix rank, but logistic loss weights cells differently from that error. This is a synthetic control, not an empirical comparison of semantic quality.' : 'La pérdida suma la esperanza exacta de los negativos independientes, admite colisiones y usa como ruido la marginal de columnas. En cada paso se calculan ambos gradientes con los vectores anteriores y se actualizan simultáneamente, con tasa 0,8 y semilla 17071. El ajuste usa una inicialización distinta para cada dimensión; no garantiza convergencia ni monotonía del error de scores. La dimensión restringe el rango de la matriz, pero la pérdida logística pondera las celdas de otra manera que ese error. Es un control sintético, no una comparación empírica de calidad semántica.'}</p>
  </Widget>;
}
