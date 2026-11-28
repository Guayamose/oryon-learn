import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, HeatmapImage, PointMark, Polygon, LineChart, Segmented, Slider, Button, Readout, useThemeTokens, num, rng, type Vec2 } from '@/widgets/kit';
import { chol, forward, back, dot } from '../l16/lib';
import { branin, ei, normalCdf } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

type Method = 'pi' | 'ei' | 'ucb';
const INITIAL: Vec2[] = [[0.1,0.1],[0.8,0.2],[0.3,0.8]];
const REF = 5/(4*Math.PI);
const N = 21;
const candidates: Vec2[] = Array.from({ length: N*N }, (_, i) => [(i%N)/(N-1), Math.floor(i/N)/(N-1)]);
const cov = (a: Vec2, b: Vec2) => Math.exp(-((a[0]-b[0])**2+(a[1]-b[1])**2)/(2*0.2**2));
const random = rng(722);
const BASELINE: Vec2[] = Array.from({ length: 12 }, () => [random.uniform(),random.uniform()]);
const regret = (ps: Vec2[]) => {
  let best = Infinity;
  return ps.map((p,i): [number,number] => { best = Math.min(best,branin(...p)); return [i+1,best-REF]; }).slice(2);
};
/** Branin en [0,1]², GP estándar y búsqueda discreta de adquisición. */
export default function BraninExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [points, setPoints] = useState<Vec2[]>(INITIAL);
  const [method, setMethod] = useState<Method>('ei');
  const [beta, setBeta] = useState(2);
  const tokens = useThemeTokens();
  const result = useMemo(() => {
    const y = points.map(p => branin(...p));
    const average = y.reduce((a,b) => a+b,0)/y.length;
    const scale = Math.max(1e-6,Math.sqrt(y.reduce((s,v) => s+(v-average)**2,0)/y.length));
    const ys = y.map(v => (v-average)/scale);
    const L = chol(points.map((p,i) => points.map((q,j) => cov(p,q)+(i===j ? 1e-6 : 0))));
    const alpha = back(L,forward(L,ys));
    const scores = candidates.map(p => {
      if (points.some(q => Math.hypot(q[0]-p[0],q[1]-p[1]) < 0.02)) return -Infinity;
      const k = points.map(q => cov(p,q));
      const m = dot(k,alpha), v = forward(L,k);
      const sd = Math.sqrt(Math.max(1e-12,1-dot(v,v)));
      const target = Math.min(...ys);
      return method === 'ei' ? ei(m,sd,target) : method === 'pi' ? normalCdf((target-m)/sd) : -m+Math.sqrt(beta)*sd;
    });
    const valid = scores.filter(Number.isFinite);
    const lo = Math.min(...valid), hi = Math.max(...valid);
    const normalized = scores.map(s => Number.isFinite(s) ? (s-lo)/Math.max(1e-12,hi-lo) : 0);
    return { normalized, next: candidates[scores.indexOf(hi)] };
  }, [points,method,beta]);
  const heat = useMemo(() => (x: number,y: number) => x<0 || x>1 || y<0 || y>1 ? -1 : result.normalized[Math.max(0,Math.min(N-1,Math.round(y*(N-1))))*N+Math.max(0,Math.min(N-1,Math.round(x*(N-1))))], [result]);
  const color = useMemo(() => (v: number) => v<0 ? tokens.surface : tokens.seq[Math.min(6,Math.max(0,Math.floor(v*6)))], [tokens]);
  const own = regret(points);
  const baseline = regret([...INITIAL,...BASELINE.slice(0,points.length-3)]);
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Choose acquisition and evaluate candidates. The map changes after each observation; the random reference uses the same budget.':'Elige la adquisición y evalúa candidatos. El mapa cambia tras cada observación; la referencia aleatoria usa el mismo presupuesto.'} onReset={() => { setPoints(INITIAL); setMethod('ei'); setBeta(2); }}
    controls={<><Segmented label={en?'Acquisition':'Adquisición'} value={method} onChange={setMethod} options={[{value:'pi',label:'PI'},{value:'ei',label:'EI'},{value:'ucb',label:'UCB'}]} /><Slider label={en?'β for UCB':'β para UCB'} value={beta} min={0} max={9} step={0.5} onChange={setBeta} /><Button disabled={points.length>=15} onClick={() => setPoints(p => [...p,result.next])}>{en?'Evaluate next':'Evaluar siguiente'}</Button></>}
    readouts={<><Readout label={en?'Evaluations':'Evaluaciones'} value={String(points.length)} /><Readout label={en?'Best Branin':'Mejor Branin'} value={num(Math.min(...points.map(p => branin(...p))),3)} /><Readout label={en?'Next point':'Siguiente punto'} value={`${num(result.next[0],2)}, ${num(result.next[1],2)}`} /></>}>
    <div style={{ color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0.3rem 0.5rem' }}>{en?'Normalized acquisition: ':'Adquisición normalizada: '}<span>0 </span>{[100,200,300,400,500,600,700].map(v => <span key={v} style={{display:'inline-block',width:'1rem',height:'0.65rem',backgroundColor:`var(--seq-${v})`}} />)}<span> 1</span>{en?'. Points: evaluations; ring: next candidate. The u and v axes run from 0 to 1, left to right and bottom to top respectively.':'. Puntos: evaluaciones; anillo: siguiente candidato. Los ejes u y v van de 0 a 1, respectivamente de izquierda a derecha y de abajo arriba.'}</div>
    <div style={{ maxWidth: 320, margin: '0 auto' }}>
      <Plot x={[-0.03,1.03]} y={[-0.03,1.03]} equal grid={false} axes={false} ticks={false} ariaLabel={en?'Acquisition map on Branin':'Mapa de adquisición sobre Branin'}>
        <HeatmapImage f={heat} color={color} resolution={84} />
        <Polygon points={[[0,0],[1,0],[1,1],[0,1]]} fill="none" stroke="var(--line-strong)" width={1} />
        {points.map((p,i) => <PointMark key={i} at={p} color="var(--ink)" r={4} />)}
        <PointMark at={result.next} color="var(--viz-5)" r={6} hollow />
      </Plot>
    </div>
    <LineChart series={[{name:en?'Acquisition':'Adquisición',points:own,color:'var(--viz-5)'},{name:en?'Random':'Aleatoria',points:baseline,color:'var(--viz-1)'}]} x={{label:en?'Evaluations':'Evaluaciones',domain:[3,15]}} y={{label:en?'Simple regret':'Arrepentimiento simple',domain:[0,25]}} height={210} />
  </Widget>;
}
