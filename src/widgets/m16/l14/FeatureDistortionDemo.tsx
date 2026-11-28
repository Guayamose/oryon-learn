import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';

type Vector = [number, number];
type Matrix = [Vector, Vector];
type Sample = {x: Vector; y: -1 | 1};
type Run = {a: Matrix; w: Vector};
type Domain = 'train' | 'shift';
type Seed = '5' | '2026';
type Rate = '0.05' | '0.1' | '0.2';

// Datos exactamente especificados: dos clases y once puntos por clase.
function points(domain: Domain): Sample[] {
  const shift = domain === 'train' ? 1 : -1;
  return ([-1, 1] as const).flatMap(y => Array.from({length:11}, (_, j) => ({
    x: [y * (1 + ((j * 7) % 11 - 5) * 0.06), y * shift * (1 + ((j * 3) % 11 - 5) * 0.08)] as Vector,
    y,
  })));
}

function transform(a: Matrix, x: Vector): Vector {
  return [a[0][0] * x[0] + a[0][1] * x[1], a[1][0] * x[0] + a[1][1] * x[1]];
}

function simulate(seed: number, probe: boolean, steps: number, lr: number): Run {
  const generator = rng(seed);
  let w: Vector = [2 * generator.uniform() - 1, 2 * generator.uniform() - 1];
  let a: Matrix = [[1, 0], [0, 1]];
  const train = points('train');
  const probeSteps = probe ? 100 : 0;
  for (let step = 0; step < probeSteps + steps; step++) {
    const gw: Vector = [0, 0], ga: Matrix = [[0, 0], [0, 0]];
    for (const item of train) {
      const h = transform(a, item.x);
      const margin = item.y * (w[0] * h[0] + w[1] * h[1]);
      const derivative = -item.y / (1 + Math.exp(margin)) / train.length;
      for (let i = 0; i < 2; i++) {
        gw[i] += derivative * h[i];
        for (let j = 0; j < 2; j++) ga[i][j] += derivative * w[i] * item.x[j];
      }
    }
    w = [w[0] - lr * gw[0], w[1] - lr * gw[1]];
    if (step >= probeSteps) a = [
      [a[0][0] - lr * ga[0][0], a[0][1] - lr * ga[0][1]],
      [a[1][0] - lr * ga[1][0], a[1][1] - lr * ga[1][1]],
    ];
  }
  return {a, w};
}

function metrics(run: Run, dataset: Sample[]) {
  let correct = 0, loss = 0;
  for (const item of dataset) {
    const h = transform(run.a, item.x);
    const margin = item.y * (run.w[0] * h[0] + run.w[1] * h[1]);
    if (margin > 0) correct++;
    loss += Math.log1p(Math.exp(-margin));
  }
  return {accuracy:correct / dataset.length, loss:loss / dataset.length};
}
const drift = (a: Matrix) => Math.hypot(a[0][0] - 1, a[0][1], a[1][0], a[1][1] - 1);
const plot = {center:140, scale:42};
const px = (v: number) => r2(plot.center + v * plot.scale);
const py = (v: number) => r2(plot.center - v * plot.scale);

function Projection({title, run, dataset, en}: {title: string; run: Run; dataset: Sample[]; en: boolean}) {
  const result = metrics(run, dataset);
  const maximum = Math.max(Math.abs(run.w[0]), Math.abs(run.w[1]));
  const direction: Vector = maximum ? [-2.7 * run.w[1] / maximum, 2.7 * run.w[0] / maximum] : [0, 0];
  return <div style={{minWidth:0, flex:'1 1 245px'}}>
    <strong style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{title}</strong>
    <svg viewBox="0 0 280 280" role="img" aria-label={en ? `${title}: initial gray positions and final positions for both classes` : `${title}: posiciones iniciales grises y finales de las dos clases`} style={{display:'block',width:'100%',height:'auto',maxWidth:340}}>
      <line x1="20" x2="260" y1={plot.center} y2={plot.center} stroke="var(--line)"/>
      <line x1={plot.center} x2={plot.center} y1="20" y2="260" stroke="var(--line)"/>
      {maximum > 0 && <line x1={px(-direction[0])} y1={py(-direction[1])} x2={px(direction[0])} y2={py(direction[1])} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.8"/>}
      {dataset.map((item, i) => {
        const h = transform(run.a, item.x), color = item.y === 1 ? 'var(--viz-1)' : 'var(--viz-2)';
        return <g key={i}>
          <line x1={px(item.x[0])} y1={py(item.x[1])} x2={px(h[0])} y2={py(h[1])} stroke={color} opacity="0.8" strokeWidth="1.5"/>
          <circle cx={px(item.x[0])} cy={py(item.x[1])} r="5" fill="var(--surface)" stroke="var(--ink-2)" strokeWidth="1.5"/>
          <circle cx={px(h[0])} cy={py(h[1])} r="3.3" fill={color} stroke="var(--surface)" strokeWidth="0.8"/>
        </g>;
      })}
      <text x="256" y="156" textAnchor="end" fontSize="13" fill="var(--ink-2)">h₁</text>
      <text x="148" y="26" fontSize="13" fill="var(--ink-2)">h₂</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Accuracy {pct(result.accuracy,1)} · logistic loss {num(result.loss,3)} · change in A {num(drift(run.a),3)}</> : <>Exactitud {pct(result.accuracy,1)} · pérdida logística {num(result.loss,3)} · cambio de A {num(drift(run.a),3)}</>}</p>
  </div>;
}

export default function FeatureDistortionDemo({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [seed, setSeed] = useState<Seed>('5'), [rate, setRate] = useState<Rate>('0.1');
  const [steps, setSteps] = useState(10), [domain, setDomain] = useState<Domain>('shift');
  const random = simulate(Number(seed), false, steps, Number(rate));
  const lpft = simulate(Number(seed), true, steps, Number(rate));
  const dataset = points(domain);
  const reset = () => {setSeed('5');setRate('0.1');setSteps(10);setDomain('shift');};
  return <Widget layout="bottom" hint={en?"Change the steps, initialization and domain to compare the two trajectories.":"Cambia los pasos, la inicialización y el dominio para comparar las dos trayectorias."} onReset={reset}
    controls={<>
      <Slider label={en?"Fine-tuning steps":"Pasos de ajuste fino"} min={0} max={30} step={1} value={steps} onChange={setSteps}/>
      <Segmented<Seed> label={en?"Head seed":"Semilla de la cabeza"} value={seed} onChange={setSeed} options={[{value:'5',label:'5'}, {value:'2026',label:'2026'}]}/>
      <Segmented<Rate> label={en?"Learning rate":"Tasa de aprendizaje"} value={rate} onChange={setRate} options={[{value:'0.05',label:'0,05'}, {value:'0.1',label:'0,1'}, {value:'0.2',label:'0,2'}]}/>
      <Segmented<Domain> label={en?"Displayed points":"Puntos mostrados"} value={domain} onChange={setDomain} options={[{value:'train',label:(en?"Training":"Entrenamiento")}, {value:'shift',label:(en?"Domain shift":"Cambio de dominio")}]}/>
    </>}
    readouts={<>
      <Readout label={en?"Change in A, random head":"Cambio de A, cabeza aleatoria"} value={num(drift(random.a),3)} emphasis/>
      <Readout label={en?"Change in A, LP-FT":"Cambio de A, LP-FT"} value={num(drift(lpft.a),3)}/>
      <Readout label={en?"Displayed accuracy, random head":"Exactitud mostrada, cabeza aleatoria"} value={pct(metrics(random,dataset).accuracy,1)}/>
      <Readout label={en?"Displayed accuracy, LP-FT":"Exactitud mostrada, LP-FT"} value={pct(metrics(lpft,dataset).accuracy,1)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Both paths start from the same extractor A = I and the same initial head. LP-FT first adjusts only the head for 100 steps; then both paths update extractor and head for the same number of steps. Both plots use the same scale and axes.</> : <>Ambas rutas parten del mismo extractor A = I y la misma cabeza inicial. LP-FT primero ajusta solo la cabeza durante 100 pasos; después ambas rutas actualizan extractor y cabeza con el mismo número de pasos. La escala y los ejes son iguales en los dos gráficos.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:16}}>
      <Projection en={en} title={en?"Fine-tuning with random head":"Ajuste fino con cabeza aleatoria"} run={random} dataset={dataset}/>
      <Projection en={en} title={en?"Linear probing followed by fine-tuning":"Sonda lineal seguida de ajuste fino"} run={lpft} dataset={dataset}/>
    </div>
    <Legend items={[{label:(en?"Class +1":"Clase +1"),color:'var(--viz-1)'},{label:(en?"Class −1":"Clase −1"),color:'var(--viz-2)'},{label:(en?"Initial position":"Posición inicial"),color:'var(--ink-2)'},{label:(en?"Linear boundary":"Frontera lineal"),color:'var(--ink)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Each gray circle is an initial feature; the segment ends at its current position. The dashed line is the current head boundary w·h = 0. The prediction changes depending on which side the point falls. The change in A is the Frobenius norm ||A − I||. Accuracy and loss apply only to the 22 displayed points; the shifted-domain set is not used for training.</> : <>Cada círculo gris es una característica inicial; el segmento termina en su posición actual. La línea discontinua es la frontera w·h = 0 de la cabeza actual. La predicción cambia según el lado en que cae el punto. El cambio de A es la norma de Frobenius ||A − I||. La exactitud y la pérdida corresponden solo a los 22 puntos mostrados; el conjunto con cambio de dominio no participa en el entrenamiento.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Reproducible synthetic model: h = Ax, prediction by the sign of w·h and mean loss log(1 + exp(−y w·h)); full-batch gradient descent, without bias or regularization. For each class y = ±1 and j = 0,…,10, x₁ = y[1 + 0.06((7j mod 11) − 5)] and x₂ = sy[1 + 0.08((3j mod 11) − 5)], with s = 1 in training and s = −1 in the shifted domain. The head is initialized with two uniform samples in [−1, 1), using the given seed.</> : <>Modelo sintético reproducible: h = Ax, predicción por signo de w·h y pérdida media log(1 + exp(−y w·h)); descenso por gradiente de lote completo, sin sesgo ni regularización. Para cada clase y = ±1 y j = 0,…,10, x₁ = y[1 + 0,06((7j mod 11) − 5)] y x₂ = sy[1 + 0,08((3j mod 11) − 5)], con s = 1 al entrenar y s = −1 en el dominio desplazado. La cabeza se inicializa con dos muestras uniformes en [−1, 1), usando la semilla indicada.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>This construction illustrates one possibility; it does not measure a CNN or guarantee that LP-FT always reduces distortion or improves out-of-distribution performance. Change the seed: even here the ranking can change. Compare strategies on separate data in a real experiment.</> : <>Esta construcción ilustra una posibilidad, no mide una CNN ni garantiza que LP-FT reduzca siempre la distorsión o mejore fuera de distribución. Cambia la semilla: incluso aquí el orden de los resultados puede cambiar. Compara estrategias con datos separados y un experimento real.</>}</p>
  </Widget>;
}
