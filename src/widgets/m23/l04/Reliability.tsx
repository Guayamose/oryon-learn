import {useState} from 'react';
import {Widget, Select, Slider, LineChart, Readout, num} from '@/widgets/kit';

export default function Reliability({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode,setMode]=useState('bimodal'),[k,setK]=useState(8);
  const distributions:Record<string,number[]>={bimodal:[0.1,0.9], uniforme:Array.from({length:11},(_,i)=>i/10), concentrada:[0.5]};
  const ps=distributions[mode], avg=(f:(p:number)=>number)=>ps.reduce((s,p)=>s+f(p),0)/ps.length;
  const coverage=Array.from({length:12},(_,i)=>[i+1,avg(p=>1-(1-p)**(i+1))] as [number,number]);
  const reliability=Array.from({length:12},(_,i)=>[i+1,avg(p=>p**(i+1))] as [number,number]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Three synthetic distributions have mean 0.5. Curves assume independent runs conditional on each task." : "Tres distribuciones sintéticas tienen media 0.5. Las curvas suponen ejecuciones independientes condicionadas a cada tarea."} onReset={()=>{setMode('bimodal');setK(8);}}
    controls={<><Select label={en ? "Difficulty distribution" : "Distribución de dificultad"} value={mode} onChange={setMode} options={[{value:'bimodal',label:'Bimodal 0.1 / 0.9'},{value:'uniforme',label:en ? 'Uniform grid' : 'Rejilla uniforme'},{value:'concentrada',label:en ? 'Concentrated at 0.5' : 'Concentrada en 0.5'}]}/><Slider label={en ? "Number of runs k" : "Número de ejecuciones k"} min={1} max={12} step={1} value={k} onChange={setK}/></>}
    readouts={<><Readout label={en ? "Mean success per run" : "Éxito medio por ejecución"} value={num(avg(p=>p),2)}/><Readout label={en ? "Coverage" : "Cobertura"} value={num(coverage[k-1][1],3)}/><Readout label={en ? "Reliability" : "Fiabilidad"} value={num(reliability[k-1][1],3)}/></>}>
    <LineChart series={[{name:'pass@k',points:coverage,color:'var(--viz-1)'},{name:'pass^k',points:reliability,color:'var(--viz-2)',dashed:true}]} x={{label:'k',domain:[1,12]}} y={{label:(en ? 'Mean probability' : 'Probabilidad media'),domain:[0,1]}} marker={k}/>
  </Widget>;
}
