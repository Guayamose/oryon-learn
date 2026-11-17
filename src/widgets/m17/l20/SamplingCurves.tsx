import {useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num} from '@/widgets/kit';

export default function SamplingCurves(){
  const [mode,setMode]=useState('inverse'),[iteration,setIteration]=useState(500),[scale,setScale]=useState(100);
  const f=(kind:string,i:number)=>kind==='linear'?Math.max(0,1-i/(10*scale)):kind==='exponential'?Math.exp(-i/(5*scale)):scale/(scale+Math.exp(i/scale));
  const prob=f(mode,iteration), bits=Array.from({length:24},(_,i)=>((i*47+29)%101)/101<prob);
  return <Widget layout="bottom" hint="ε es la probabilidad de usar el token real anterior; la tira usa cuantiles deterministas para comparar calendarios." onReset={()=>{setMode('inverse');setIteration(500);setScale(100)}}
    controls={<><Segmented label="Calendario" value={mode} onChange={setMode} options={[{value:'linear',label:'Lineal'},{value:'exponential',label:'Exponencial'},{value:'inverse',label:'Sigmoide inverso'}]}/><Slider label="Iteración" min={0} max={1000} step={10} value={iteration} onChange={setIteration}/><Slider label="Escala k" min={50} max={200} step={10} value={scale} onChange={setScale}/></>}
    readouts={<Readout label="Probabilidad de real ε" value={num(prob,3)}/> }>
    <div style={{padding:'1rem'}}><LineChart height={190} x={{label:'iteración'}} y={{label:'probabilidad ε'}} series={['linear','exponential','inverse'].map((kind,j)=>({name:['lineal','exponencial','sigmoide inverso'][j],color:['var(--viz-1)','var(--viz-2)','var(--viz-3)'][j],points:Array.from({length:101},(_,i)=>[i*10,f(kind,i*10)] as [number,number])}))}/><p>Ejemplo de un lote: <strong>{bits.filter(Boolean).length}</strong> reales y <strong>{bits.filter(x=>!x).length}</strong> generados. El primer token siempre es BOS y no aparece en la tira.</p><div aria-label="Tira de tokens reales y generados" style={{display:'flex',flexWrap:'wrap',gap:4}}>{bits.map((real,i)=><span key={i} style={{background:real?'var(--viz-1)':'var(--viz-2)',color:'var(--surface)',padding:'0.25rem',borderRadius:3}}>{real?'R':'G'}</span>)}</div><p>Las escalas lineal y exponencial son elecciones de este ejemplo; el sigmoide inverso usa k/(k + exp(i/k)).</p></div>
  </Widget>;
}
