import { useMemo, useState } from 'react';
import { Legend, Readout, Select, Widget, fmt, r2, rng } from '@/widgets/kit';

type Estimates = { g: number[]; ipw: number[]; aipw: number[] };
type Cell = { outcome: boolean; propensity: boolean; values: Estimates };
type Count = '200' | '400' | '800';

/** Un experimento binario con ajuste saturado o solo de intercepto. */
export function simulateGrid(n: number, repetitions: number): Cell[] {
  const cells: Cell[] = [
    { outcome: true, propensity: true, values: { g: [], ipw: [], aipw: [] } },
    { outcome: true, propensity: false, values: { g: [], ipw: [], aipw: [] } },
    { outcome: false, propensity: true, values: { g: [], ipw: [], aipw: [] } },
    { outcome: false, propensity: false, values: { g: [], ipw: [], aipw: [] } },
  ];
  const random = rng(27115);
  for (let r = 0; r < repetitions; r++) {
    const count = [[0, 0], [0, 0]], sum = [[0, 0], [0, 0]];
    for (let i = 0; i < n; i++) {
      const x = Number(random.uniform() < .5);
      const t = Number(random.uniform() < (x ? .8 : .2));
      const y = t + 1.2 * x + .8 * random.normal();
      count[x][t]++; sum[x][t] += y;
    }
    const nx = count.map(a => a[0] + a[1]);
    const nt = [count[0][0] + count[1][0], count[0][1] + count[1][1]];
    if (count.flat().some(v => v === 0)) throw new Error('Falta un estrato de tratamiento en la simulación.');
    const ybar = [0, 1].map(t => (sum[0][t] + sum[1][t]) / nt[t]);
    for (const cell of cells) {
      let g = 0, ipw = 0, aipw = 0;
      for (let x = 0; x < 2; x++) {
        const e = cell.propensity ? count[x][1] / nx[x] : nt[1] / n;
        const m0 = cell.outcome ? sum[x][0] / count[x][0] : ybar[0];
        const m1 = cell.outcome ? sum[x][1] / count[x][1] : ybar[1];
        const plug = nx[x] * (m1 - m0);
        const residual = (sum[x][1] - count[x][1] * m1) / e - (sum[x][0] - count[x][0] * m0) / (1 - e);
        g += plug;
        ipw += sum[x][1] / e - sum[x][0] / (1 - e);
        aipw += plug + residual;
      }
      cell.values.g.push(g / n); cell.values.ipw.push(ipw / n); cell.values.aipw.push(aipw / n);
    }
  }
  return cells;
}

const configs = [
  { key: 'g' as const, label: 'g', color: 'var(--viz-1)' },
  { key: 'ipw' as const, label: 'IPW', color: 'var(--viz-2)' },
  { key: 'aipw' as const, label: 'AIPW', color: 'var(--viz-3)' },
];
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const histogram = (values: number[]) => {
  const bins = Array(25).fill(0) as number[];
  for (const value of values) bins[Math.min(24, Math.max(0, Math.floor(value * 10)))]++;
  return bins;
};

function MiniHistograms({ cell, locale }: { cell: Cell; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const hists = configs.map(c => histogram(cell.values[c.key]));
  const ymax = Math.max(1, ...hists.flat()), left = 44, right = 390, plot = right - left;
  const x = (value: number) => left + plot * value / 2.5;
  return <svg width="100%" viewBox="0 0 400 171" role="img" aria-label={en ? "Three histograms of estimates compared with true effect 1" : "Tres histogramas de las estimaciones, comparados con el efecto verdadero 1"}>
    {configs.map((c, j) => <g key={c.key}>
      <text x="37" y={j * 46 + 29} textAnchor="end" fill="var(--ink)" fontSize="12">{c.label}</text>
      {hists[j].map((v, i) => <rect key={i} x={r2(left + i * plot / 25)} y={r2(j * 46 + 41 - v / ymax * 32)} width={r2(plot / 25 - 1)} height={r2(v / ymax * 32)} fill={c.color} opacity="0.8" />)}
      <line x1={left} y1={j * 46 + 41} x2={right} y2={j * 46 + 41} stroke="var(--line-strong)" />
    </g>)}
    <line x1={r2(x(1))} y1="2" x2={r2(x(1))} y2="136" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="4 3" />
    {[0, .5, 1, 1.5, 2, 2.5].map(v => <text key={v} x={r2(x(v))} y="154" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{v}</text>)}
    <text x="217" y="169" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{en ? "effect estimate" : "estimación del efecto"}</text>
  </svg>;
}

export default function DoubleRobustGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sample, setSample] = useState<Count>('400');
  const [replicates, setReplicates] = useState<Count>('400');
  const [selected, setSelected] = useState(0);
  const cells = useMemo(() => simulateGrid(Number(sample), Number(replicates)), [sample, replicates]);
  const cell = cells[selected], values = cell.values;
  const p = { fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Double robustness grid" : "Rejilla de doble robustez"} hint={en ? "Select a cell and compare histograms with the true-effect line." : "Selecciona una celda y compara los histogramas con la línea del efecto verdadero."}
    onReset={() => { setSample('400'); setReplicates('400'); setSelected(0); }}
    controls={<><Select label={en ? "Units per replicate" : "Unidades por réplica"} value={sample} onChange={setSample} options={['200', '400', '800'].map(v => ({ value: v as Count, label: v }))} />
      <Select label={en ? "Simulated replicates" : "Réplicas simuladas"} value={replicates} onChange={setReplicates} options={['200', '400', '800'].map(v => ({ value: v as Count, label: v }))} /></>}
    readouts={<><Readout label={en ? "Mean g" : "Media g"} value={fmt(mean(values.g), 3)} /><Readout label={en ? "Mean IPW" : "Media IPW"} value={fmt(mean(values.ipw), 3)} /><Readout label={en ? "Mean AIPW" : "Media AIPW"} value={fmt(mean(values.aipw), 3)} emphasis /><Readout label={en ? "True effect" : "Efecto verdadero"} value="1.000" /></>}>
    <p style={p}>{en ? "Each column changes the propensity model and each row the outcome model. The dashed line marks the true effect; the three distributions share a height scale within each cell." : "Cada columna cambia el modelo de propensity y cada fila el modelo del resultado. La línea discontinua marca el efecto verdadero; las alturas de las tres distribuciones comparten escala dentro de cada celda."}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', gap: '.7rem' }}>
      {cells.map((c, i) => <button key={i} type="button" onClick={() => setSelected(i)} aria-pressed={selected === i} aria-label={(en ? 'Outcome ' : 'Resultado ') + (c.outcome ? (en ? 'correct' : 'correcto') : (en ? 'incorrect' : 'incorrecto')) + ', propensity ' + (c.propensity ? (en ? 'correct' : 'correcto') : (en ? 'incorrect' : 'incorrecto'))}
        style={{ minWidth: 0, border: '1px solid ' + (selected === i ? 'var(--accent)' : 'var(--line-strong)'), borderRadius: '.5rem', background: 'var(--surface-2)', color: 'var(--ink)', padding: '.65rem', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}>
        <strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>{en ? "Outcome" : "Resultado"} {c.outcome ? (en ? 'correct' : 'correcto') : (en ? 'incorrect' : 'incorrecto')}</strong>
        <span style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Propensity {c.propensity ? (en ? 'correct' : 'correcto') : (en ? 'incorrect' : 'incorrecto')}</span>
        <MiniHistograms cell={c} locale={locale} />
      </button>)}
    </div>
    <Legend items={[{ label: (en ? 'g-computation' : 'g-computación'), color: 'var(--viz-1)', kind: 'area' }, { label: 'IPW', color: 'var(--viz-2)', kind: 'area' }, { label: 'AIPW', color: 'var(--viz-3)', kind: 'area' }, { label: (en ? 'True effect' : 'Efecto verdadero'), color: 'var(--ink)', kind: 'dash' }]} />
    <p style={p}>{en ? "Model: X is Bernoulli(0.5), T is Bernoulli with probability 0.2 if X = 0 and 0.8 if X = 1, and Y = T + 1.2X + 0.8ε, with ε standard normal. In each replicate, correct models estimate Y means by treatment and X, and treatment probabilities by X; incorrect ones omit X and use only treatment-specific means or frequencies. IPW is Horvitz-Thompson. Models are fitted and evaluated on the same sample, suitable here for these simple parametric fits but not a guarantee of validity with flexible learners." : "Modelo: X es Bernoulli(0,5), T es Bernoulli con probabilidad 0,2 si X = 0 y 0,8 si X = 1, e Y = T + 1,2X + 0,8ε, con ε normal estándar. En cada réplica, los modelos correctos estiman medias de Y por tratamiento y X, y probabilidades de T por X; los incorrectos omiten X y usan solo medias o frecuencias por tratamiento. IPW es Horvitz-Thompson. Los modelos se ajustan y evalúan en la misma muestra, apropiado aquí para estos ajustes paramétricos sencillos, pero no garantiza validez con aprendices flexibles."}</p>
    <p style={p}>{en ? "In this saturated binary simulation, fitting equations make AIPW exactly equal to g when the outcome model is correct and to IPW when propensity is correct. This sample-by-sample equality does not hold for arbitrary models. Each histogram uses bins of 0.1; values outside 0 to 2.5 accumulate in the end bars. Histograms fluctuate across replicates: double robustness is an asymptotic property, does not guarantee accuracy for each sample, and does not protect against both models failing." : "En esta simulación binaria saturada, las ecuaciones de ajuste hacen que AIPW coincida exactamente con g cuando el modelo del resultado es correcto y con IPW cuando el propensity es correcto. Esa igualdad muestra a muestra no vale para modelos arbitrarios. Cada histograma agrupa en intervalos de 0,1; los valores fuera de 0 a 2,5 se acumulan en las barras de los extremos. Los histogramas fluctúan con las réplicas: la doble robustez es una propiedad asintótica, no garantiza que cada muestra acierte ni protege si ambos modelos fallan."}</p>
  </Widget>;
}
