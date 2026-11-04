import { useMemo, useState } from 'react';
import { Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { distribution, labels, sample, type Baseline } from './banditMath';

type Distribution = ReturnType<typeof distribution>;
function Marks({ data }: { data: Distribution }) {
  const { sx, sy } = usePlot();
  const path = data.rows.map((row, i) => `${i ? 'L' : 'M'} ${sx(row.k)} ${sy(row.estimate)}`).join(' ');
  return <><line x1={sx(0)} x2={sx(data.rows.length-1)} y1={sy(data.truth)} y2={sy(data.truth)} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
    <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2" />
    {data.rows.map(row => <circle key={row.k} cx={sx(row.k)} cy={sy(row.estimate)} r={3+8*Math.sqrt(row.probability)} fill="var(--viz-1)" fillOpacity=".75" />)}</>;
}
export default function BaselineVarianceSim() {
  const [p, setP] = useState(.3), [group, setGroup] = useState(4), [baseline, setBaseline] = useState<Baseline>('rloo');
  const [b, setB] = useState(.3), [seed, setSeed] = useState(42);
  const exact = useMemo(() => distribution(group, p, baseline, b), [group, p, baseline, b]);
  const empirical = useMemo(() => sample(group, p, baseline, b, seed), [group, p, baseline, b, seed]);
  const low = Math.min(exact.truth, ...exact.rows.map(r => r.estimate)), high = Math.max(exact.truth, ...exact.rows.map(r => r.estimate)), pad = Math.max(.03, (high-low)*.1);
  return <Widget layout="bottom" hint="Compara esperanza y varianza exactas con 2000 grupos reproducibles; cambia la línea base y el tamaño del grupo." onReset={() => { setP(.3); setGroup(4); setBaseline('rloo'); setB(.3); setSeed(42); }}
    controls={<><Slider label="Probabilidad de acción 1" value={p} min={.05} max={.95} step={.05} onChange={setP} /><Slider label="Tamaño del grupo G" value={group} min={2} max={12} step={1} onChange={setGroup} /><Slider label="Valor baseline independiente" value={b} min={0} max={1} step={.05} onChange={setB} /><Slider label="Semilla del muestreo" value={seed} min={1} max={100} step={1} onChange={setSeed} />
      <Segmented label="Estimador" value={baseline} onChange={v => setBaseline(v as Baseline)} options={(Object.keys(labels) as Baseline[]).map(value => ({ value, label: labels[value] }))} /></>}
    readouts={<><div><span>Gradiente verdadero</span><br/><strong>{num(exact.truth, 4)}</strong></div><div><span>Esperanza exacta</span><br/><strong>{num(exact.mean, 4)}</strong></div><div><span>Sesgo exacto</span><br/><strong>{num(exact.mean-exact.truth, 4)}</strong></div><div><span>Varianza exacta</span><br/><strong>{num(exact.variance, 5)}</strong></div><div><span>Media de 2000 grupos</span><br/><strong>{num(empirical.mean, 4)}</strong></div><div><span>Varianza de 2000 grupos</span><br/><strong>{num(empirical.variance, 5)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Estimador de gradiente según el número de aciertos K en el grupo.</p>
    <Plot x={[-.5, group+.5]} y={[low-pad, high+pad]} equal={false} height={250} margin={{left: 52, right: 20, bottom: 25, top: 20}} xStep={group<=6?1:2} ariaLabel="Estimador para cada número de aciertos y su probabilidad"><Marks data={exact} /></Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>La línea discontinua es el gradiente verdadero; cada círculo representa un número de aciertos y su tamaño crece con la probabilidad binomial. Las cifras exactas enumeran todos los valores de K; las muestreadas proceden de 2000 grupos con la semilla indicada.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Modelo: a es Bernoulli(p), R = a y el score respecto al logit es a − p. La baseline independiente es una constante fijada antes de este grupo, como una media móvil anterior, no su media actual. RLOO excluye cada recompensa propia. La media del grupo sin dividir tiene esperanza (G−1)/G veces el gradiente; RLOO corrige ese factor. La desviación es poblacional y si vale cero se define el estimador normalizado como cero. Esa división aleatoria cambia la esperanza y no es una garantía de insesgadez.</p>
  </Widget>;
}
