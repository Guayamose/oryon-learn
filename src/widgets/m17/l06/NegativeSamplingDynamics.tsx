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

export default function NegativeSamplingDynamics() {
  const [steps, setSteps] = useState(20), [k, setK] = useState(2), [rate, setRate] = useState(.15);
  const [power, setPower] = useState<Power>('0.75');
  const simulation = useMemo(() => simulate(steps, k, rate, Number(power)), [steps, k, rate, power]);
  const extent = Math.max(1, ...simulation.points.flatMap(point => point.history.flatMap(v => v.map(Math.abs)))) * 1.15;
  const x = (v: number) => 210 + 165 * v / extent;
  const y = (v: number) => 190 - 165 * v / extent;
  const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)'];
  const reset = () => { setSteps(20); setK(2); setRate(.15); setPower('0.75'); };
  const last = simulation.last;
  return <Widget layout="bottom" ariaLabel="Trayectoria de entrenamiento SGNS en dos dimensiones" onReset={reset}
    hint="Cambia el número de pasos, los negativos, el exponente o la tasa y compara las trayectorias.
    El ejemplo usa una semilla fija y se recalcula desde la misma inicialización."
    controls={<>
      <Slider label="Pasos de entrenamiento" min={0} max={60} step={1} value={steps} onChange={setSteps} />
      <Slider label="Negativos por par" min={1} max={5} step={1} value={k} onChange={setK} />
      <Slider label="Tasa de aprendizaje" min={0} max={0.4} step={0.01} value={rate} onChange={setRate} format={v => num(v, 2)} />
      <Segmented<Power> label="Exponente del ruido" value={power} onChange={setPower} options={[{value:'0',label:'0'},{value:'0.75',label:'0,75'},{value:'1',label:'1'}]} />
    </>}
    readouts={<><Readout label="Pasos" value={String(steps)} /><Readout label="Pérdida del último par, antes del paso" value={last ? num(last.loss, 3) : 'Sin pasos'} /></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Hay dos vectores de entrada y tres de salida. Los cuatro pares positivos posibles son (gato, pelaje), (perro, pelaje), (gato, maúlla) y (perro, ladra), elegidos uniformemente. Es un modelo explícito de juguete, no un corpus ni una medición de Word2Vec.</p>
    <svg viewBox="0 0 420 380" role="img" aria-label={`Trayectorias de cinco vectores después de ${steps} pasos; las coordenadas exactas aparecen en la tabla`} style={{display:'block',width:'100%',maxWidth:560,height:'auto'}}>
      <line x1="45" x2="375" y1="190" y2="190" stroke="var(--line)" />
      <line x1="210" x2="210" y1="25" y2="355" stroke="var(--line)" />
      {simulation.points.map((p, i) => <g key={p.name}>
        <polyline points={p.history.map(v => `${x(v[0])},${y(v[1])}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2" opacity=".7" />
        <circle cx={x(p.value[0])} cy={y(p.value[1])} r={p.kind === 'centro' ? 6 : 5} fill={p.kind === 'centro' ? colors[i] : 'var(--surface)'} stroke={colors[i]} strokeWidth="2" />
      </g>)}
      <text x="370" y="206" textAnchor="end" fill="var(--ink-2)" fontSize="11">x</text><text x="218" y="33" fill="var(--ink-2)" fontSize="11">y</text>
    </svg>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:300,borderCollapse:'collapse',fontSize:'var(--text-sm)',fontVariantNumeric:'tabular-nums'}}>
      <caption style={{textAlign:'left',fontWeight:600}}>Coordenadas actuales: círculos llenos, centros; vacíos, contextos</caption>
      <thead><tr><th scope="col" style={{textAlign:'left'}}>Vector</th><th scope="col">Tabla</th><th scope="col">x</th><th scope="col">y</th></tr></thead>
      <tbody>{simulation.points.map((p, i) => <tr key={p.name} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}><span aria-hidden="true" style={{display:'inline-block',width:10,height:10,borderRadius:'50%',background:colors[i],marginRight:6}} />{p.name}</th><td style={{textAlign:'center'}}>{p.kind}</td><td style={{textAlign:'center'}}>{num(p.value[0],3)}</td><td style={{textAlign:'center'}}>{num(p.value[1],3)}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>{last ? `Último ejemplo: (${names[last.center]}, ${names[last.positive]}); negativos: ${last.negatives.map(i => names[i]).join(', ')}.` : 'En el paso cero se ven los vectores iniciales.'}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Los recuentos para el ruido son pelaje: 4, maúlla: 1 y ladra: 1. Para cada positivo se renormaliza q ∝ frecuencia elevada al exponente, excluyendo ese positivo; los negativos pueden repetirse. La pérdida suma un término positivo y k negativos; las contribuciones repetidas se acumulan y todas las filas se actualizan simultáneamente. La semilla es 17061. La escala del gráfico se ajusta a todas las posiciones de la trayectoria. Cambiar k también cambia la secuencia de sorteos posteriores. El producto escalar impulsa la pérdida, por lo que la distancia entre puntos o la aparición de grupos no tienen una dirección garantizada.</p>
  </Widget>;
}
