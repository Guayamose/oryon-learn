import { useState } from 'react';
import { Widget, LineChart, Select, Toggle, Readout } from '@/widgets/kit';
import data from './benchmark.json';

type Case = keyof typeof data.cases;
const methods = ['RK45','DOP853','Radau','BDF','LSODA'] as const;
const colors = ['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-7)','var(--viz-8)'];

/** Experimentos de solve_ivp: error final frente a evaluaciones, sin inventar una curva. */
export default function WorkPrecision({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [problem, setProblem] = useState<Case>('vdp1');
  const [active, setActive] = useState<boolean[]>([true,true,true,true,true]);
  const current = data.cases[problem];
  const series = methods.flatMap((method, i) => active[i] ? [{name:method,color:colors[i],points:current.points.filter(p => p.method === method && p.success && p.error !== null && p.error > 0).map(p => [p.nfev,p.error as number] as [number,number])}] : []);
  const failures = current.points.filter(p => !p.success).length;
  return <Widget layout="bottom" hint={en ? 'Choose the problem and hide methods. Each point corresponds to a tolerance; failed runs are omitted.' : 'Elige el problema y oculta métodos. Cada punto corresponde a una tolerancia; una ejecución fallida no se dibuja.'} onReset={() => {setProblem('vdp1');setActive([true,true,true,true,true]);}}
    controls={<><Select label={en ? 'Problem' : 'Problema'} value={problem} onChange={setProblem} options={[{value:'vdp1',label:'Van der Pol, μ = 1'},{value:'vdp10',label:'Van der Pol, μ = 10'},{value:'vdp100',label:'Van der Pol, μ = 100'},{value:'robertson',label:'Robertson'},{value:'kepler',label:'Kepler'}]} />{methods.map((m,i) => <Toggle key={m} label={m} checked={active[i]} onChange={v => setActive(active.map((x,j)=>j===i?v:x))} />)}</>}
    readouts={<><Readout label={en ? 'Failed runs' : 'Ejecuciones fallidas'} value={String(failures)} /><Readout label={en ? 'Difference between references' : 'Diferencia entre referencias'} value={current.referenceDifference.toExponential(2)} /></>}>
    <LineChart series={series} x={{label:en ? 'field evaluations (nfev)' : 'evaluaciones del campo (nfev)',log:true,domain:[10,100000]}} y={{label:'error',log:true,domain:[1e-15,10]}} height={300} />
    <p>{en ? 'Four tolerances per method. SciPy ' : 'Cuatro tolerancias por método. SciPy '}{data.scipy}{en ? '; nfev excludes the full cost of factorizations and some evaluations used to approximate Jacobians.' : '; nfev no incluye el coste completo de factorizaciones ni todas las evaluaciones usadas para aproximar jacobianos.'}</p>
  </Widget>;
}
