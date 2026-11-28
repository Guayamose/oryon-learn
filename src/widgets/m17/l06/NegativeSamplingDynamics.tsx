import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, rng } from '@/widgets/kit';

type Vec = [number, number];
type Power = '0' | '0.75' | '1';
type Point = { name: string; kind: 'centro' | 'contexto'; value: Vec; history: Vec[] };
const names = ['gato', 'perro', 'pelaje', 'maúlla', 'ladra'];
const initial: Vec[] = [[-.65, .3], [-.35, -.45], [.55, .15], [.1, .65], [.2, -.7]];
const positives: [number, number][] = [[0, 2], [1, 2], [0, 3], [1, 4]];
// Frecuencias de ruido del ejemplo, no recuentos de un corpus.
const counts = [4, 1, 1];
const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
const softplus = (x: number) => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];

export function simulate(steps: number, k: number, rate: number, power: number) {
  const random = rng(17061);
  const vectors = initial.map(v => [...v] as Vec);
  const histories = vectors.map(v => [[...v] as Vec]);
  const weights = counts.map(c => c ** power);
  let last: { center: number; positive: number; negatives: number[]; loss: number } | null = null;
  for (let step = 0; step < steps; step++) {
    const [center, positive] = positives[Math.floor(random.uniform() * positives.length)];
    // Condicionar la distribución a no elegir el contexto positivo, con reposición.
    const conditioned = weights.map((weight, i) => i + 2 === positive ? 0 : weight);
    const total = conditioned.reduce((a, b) => a + b, 0);
    const negatives = Array.from({ length: k }, () => {
      let draw = random.uniform() * total;
      for (let i = 0; i < conditioned.length; i++) {
        draw -= conditioned[i];
        if (draw < 0) return i + 2;
      }
      for (let i = conditioned.length - 1; i >= 0; i--) if (conditioned[i] > 0) return i + 2;
      throw new Error('No queda masa de ruido');
    });
    const gradients: Vec[] = vectors.map(() => [0, 0]);
    const terms = [{ index: positive, positive: true }, ...negatives.map(index => ({ index, positive: false }))];
    let loss = 0;
    for (const term of terms) {
      const score = dot(vectors[center], vectors[term.index]);
      const coefficient = term.positive ? -sigmoid(-score) : sigmoid(score);
      loss += softplus(term.positive ? -score : score);
      for (let j = 0; j < 2; j++) {
        gradients[center][j] += coefficient * vectors[term.index][j];
        gradients[term.index][j] += coefficient * vectors[center][j];
      }
    }
    vectors.forEach((v, i) => {
      v[0] -= rate * gradients[i][0]; v[1] -= rate * gradients[i][1];
      histories[i].push([...v] as Vec);
    });
    last = { center, positive, negatives, loss };
  }
  const points: Point[] = vectors.map((value, i) => ({ name: names[i], kind: i < 2 ? 'centro' : 'contexto', value, history: histories[i] }));
  return { points, last };
}

export default function NegativeSamplingDynamics({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [steps, setSteps] = useState(20), [k, setK] = useState(2), [rate, setRate] = useState(.15);
  const [power, setPower] = useState<Power>('0.75');
  const simulation = useMemo(() => simulate(steps, k, rate, Number(power)), [steps, k, rate, power]);
  const extent = Math.max(1, ...simulation.points.flatMap(point => point.history.flatMap(v => v.map(Math.abs)))) * 1.15;
  const x = (v: number) => 210 + 165 * v / extent;
  const y = (v: number) => 190 - 165 * v / extent;
  const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)'];
  const reset = () => { setSteps(20); setK(2); setRate(.15); setPower('0.75'); };
  const last = simulation.last;
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Trayectoria de entrenamiento SGNS en dos dimensiones", "Two-dimensional SGNS training trajectory")} onReset={reset}
    hint={tr("Cambia el número de pasos, los negativos, el exponente o la tasa y compara las trayectorias.\n    El ejemplo usa una semilla fija y se recalcula desde la misma inicialización.", "Change the number of steps, negatives, exponent or rate and compare trajectories. The example uses a fixed seed and recomputes from the same initialization.")}
    controls={<>
      <Slider label={tr("Pasos de entrenamiento", "Training steps")} min={0} max={60} step={1} value={steps} onChange={setSteps} />
      <Slider label={tr("Negativos por par", "Negatives per pair")} min={1} max={5} step={1} value={k} onChange={setK} />
      <Slider label={tr("Tasa de aprendizaje", "Learning rate")} min={0} max={0.4} step={0.01} value={rate} onChange={setRate} format={v => num(v, 2)} />
      <Segmented<Power> label={tr("Exponente del ruido", "Noise exponent")} value={power} onChange={setPower} options={[{value:'0',label:'0'},{value:'0.75',label:'0,75'},{value:'1',label:'1'}]} />
    </>}
    readouts={<><Readout label={tr("Pasos", "Steps")} value={String(steps)} /><Readout label={tr("Pérdida del último par, antes del paso", "Last pair loss before the step")} value={last ? num(last.loss, 3) : tr("Sin pasos", "No steps")} /></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Hay dos vectores de entrada y tres de salida. Los cuatro pares positivos posibles son (gato, pelaje), (perro, pelaje), (gato, maúlla) y (perro, ladra), elegidos uniformemente. Es un modelo explícito de juguete, no un corpus ni una medición de Word2Vec.", "There are two input and three output vectors. The four possible positive pairs are (gato, pelaje), (perro, pelaje), (gato, maúlla) and (perro, ladra), chosen uniformly. This is an explicit toy model, not a corpus or measurement of Word2Vec.")}</p>
    <svg viewBox="0 0 420 380" role="img" aria-label={(locale === 'en' ? `Trajectories of five vectors after ${steps} steps; exact coordinates are in the table` : `Trayectorias de cinco vectores después de ${steps} pasos; las coordenadas exactas aparecen en la tabla`)} style={{display:'block',width:'100%',maxWidth:560,height:'auto'}}>
      <line x1="45" x2="375" y1="190" y2="190" stroke="var(--line)" />
      <line x1="210" x2="210" y1="25" y2="355" stroke="var(--line)" />
      {simulation.points.map((p, i) => <g key={p.name}>
        <polyline points={p.history.map(v => `${x(v[0])},${y(v[1])}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2" opacity=".7" />
        <circle cx={x(p.value[0])} cy={y(p.value[1])} r={p.kind === 'centro' ? 6 : 5} fill={p.kind === 'centro' ? colors[i] : 'var(--surface)'} stroke={colors[i]} strokeWidth="2" />
      </g>)}
      <text x="370" y="206" textAnchor="end" fill="var(--ink-2)" fontSize="11">x</text><text x="218" y="33" fill="var(--ink-2)" fontSize="11">y</text>
    </svg>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:300,borderCollapse:'collapse',fontSize:'var(--text-sm)',fontVariantNumeric:'tabular-nums'}}>
      <caption style={{textAlign:'left',fontWeight:600}}>{tr("Coordenadas actuales: círculos llenos, centros; vacíos, contextos", "Current coordinates: filled circles are centers; empty circles are contexts")}</caption>
      <thead><tr><th scope="col" style={{textAlign:'left'}}>Vector</th><th scope="col">{tr("Tabla", "Table")}</th><th scope="col">x</th><th scope="col">y</th></tr></thead>
      <tbody>{simulation.points.map((p, i) => <tr key={p.name} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}><span aria-hidden="true" style={{display:'inline-block',width:10,height:10,borderRadius:'50%',background:colors[i],marginRight:6}} />{p.name}</th><td style={{textAlign:'center'}}>{tr(p.kind, p.kind === 'centro' ? 'center' : 'context')}</td><td style={{textAlign:'center'}}>{num(p.value[0],3)}</td><td style={{textAlign:'center'}}>{num(p.value[1],3)}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>{last ? (locale === 'en' ? `Last example: (${names[last.center]}, ${names[last.positive]}); negatives: ${last.negatives.map(i => names[i]).join(', ')}.` : `Último ejemplo: (${names[last.center]}, ${names[last.positive]}); negativos: ${last.negatives.map(i => names[i]).join(', ')}.`) : tr("En el paso cero se ven los vectores iniciales.", "At step zero the initial vectors are shown.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Los recuentos para el ruido son pelaje: 4, maúlla: 1 y ladra: 1. Para cada positivo se renormaliza q ∝ frecuencia elevada al exponente, excluyendo ese positivo; los negativos pueden repetirse. La pérdida suma un término positivo y k negativos; las contribuciones repetidas se acumulan y todas las filas se actualizan simultáneamente. La semilla es 17061. La escala del gráfico se ajusta a todas las posiciones de la trayectoria. Cambiar k también cambia la secuencia de sorteos posteriores. El producto escalar impulsa la pérdida, por lo que la distancia entre puntos o la aparición de grupos no tienen una dirección garantizada.", "Noise counts are pelaje: 4, maúlla: 1 and ladra: 1. For each positive q ∝ frequency raised to the exponent is renormalized, excluding that positive; negatives may repeat. Loss sums one positive and k negative terms; repeated contributions accumulate and all rows update simultaneously. The seed is 17061. The chart scale fits every position along the trajectory. Changing k also changes the sequence of subsequent draws. The dot product drives loss, so distances between points or the appearance of clusters have no guaranteed direction.")}</p>
  </Widget>;
}
