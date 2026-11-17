import { useMemo,useState } from 'react';
import { Widget,LineChart,Segmented,Slider,Readout,num,rng } from '@/widgets/kit';
import { normalCdf } from '../l17/lib';

type FunctionKind='square'|'smooth'|'step';
const random=rng(731);
const EPS=Array.from({length:5000},()=>random.normal());
const pdf=(z:number)=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
/** Distribuciones de tres estimadores para gradiente en la media de una normal. */
export default function GradientVariance(){
  const [kind,setKind]=useState<FunctionKind>('square');
  const [mu,setMu]=useState(1);
  const [sigma,setSigma]=useState(1);
  const result=useMemo(()=>{
    const t=mu/sigma;
    const baseline=kind==='square'?mu*mu+3*sigma*sigma:kind==='smooth'?Math.sin(mu)*(1-sigma*sigma)*Math.exp(-sigma*sigma/2):normalCdf(t)-t*pdf(t);
    const f=(z:number)=>kind==='square'?z*z:kind==='smooth'?Math.sin(z):+(z>0);
    const score=EPS.map(e=>f(mu+sigma*e)*e/sigma);
    const controlled=EPS.map(e=>(f(mu+sigma*e)-baseline)*e/sigma);
    const path=kind==='step'?null:EPS.map(e=>kind==='square'?2*(mu+sigma*e):Math.cos(mu+sigma*e));
    const arrays=path?[score,controlled,path]:[score,controlled];
    const sorted=arrays.flat().sort((a,b)=>a-b);
    const low=sorted[Math.floor(sorted.length*.005)], high=sorted[Math.floor(sorted.length*.995)];
    const bins=50, dx=(high-low)/bins;
    const histogram=(v:number[])=>{const counts=Array(bins).fill(0);v.forEach(x=>{const i=Math.floor((x-low)/dx);if(i>=0&&i<bins)counts[i]++;});return counts.map((n,i):[number,number]=>[low+(i+.5)*dx,n/(v.length*dx)]);};
    const variance=(v:number[])=>{const m=v.reduce((a,b)=>a+b,0)/v.length;return v.reduce((s,x)=>s+(x-m)**2,0)/(v.length-1);};
    const truth=kind==='square'?2*mu:kind==='smooth'?Math.cos(mu)*Math.exp(-sigma*sigma/2):pdf(t)/sigma;
    return {arrays:arrays.map(histogram),variances:arrays.map(variance),baseline,truth};
  },[kind,mu,sigma]);
  const series=[{name:'Score',points:result.arrays[0],color:'var(--viz-1)'},{name:'Score con línea base',points:result.arrays[1],color:'var(--viz-2)'},...(result.arrays[2]?[{name:'Reparametrización',points:result.arrays[2],color:'var(--viz-5)'}]:[])];
  return <Widget layout="bottom" hint="Elige función y compara las distribuciones; el escalón carece de estimador pathwise válido por derivación ordinaria." onReset={()=>{setKind('square');setMu(1);setSigma(1);}}
    controls={<><Segmented label="Función f" value={kind} onChange={setKind} options={[{value:'square',label:'Cuadrática'},{value:'smooth',label:'Seno'},{value:'step',label:'Escalón'}]} /><Slider label="Media μ" min={0} max={2} step={0.1} value={mu} onChange={setMu} /><Slider label="Desviación σ" min={0.4} max={1.6} step={0.1} value={sigma} onChange={setSigma} /></>}
    readouts={<><Readout label="Gradiente exacto" value={num(result.truth,3)} /><Readout label="Varianza score" value={num(result.variances[0],2)} /><Readout label="Varianza con línea base" value={num(result.variances[1],2)} /><Readout label="Varianza pathwise" value={result.variances[2]===undefined?'No aplicable':num(result.variances[2],2)} /></>}>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0.3rem 0.5rem'}}>Densidades empíricas en 5000 muestras con semilla fija; se omiten las colas fuera de los percentiles conjuntos 0.5 y 99.5.</div>
    <LineChart series={series} x={{label:'Estimación de gradiente'}} y={{label:'Densidad'}} height={260} />
  </Widget>;
}
