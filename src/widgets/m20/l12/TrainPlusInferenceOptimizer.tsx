import {useState} from 'react';
import {Slider,Toggle,Widget,num} from '@/widgets/kit';
import {A,ALPHA,B,BETA,E,optimum,trainingReference,type Allocation} from './inference-allocation';

const scientific=(x:number)=>x.toExponential(2).replace('e+','e');

function CostBar({label,value,scale}:{label:string;value:Allocation;scale:number}){
 return <div style={{margin:'.8rem 0'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap',fontSize:'var(--text-sm)'}}>
   <strong>{label}</strong><span>{scientific(value.total)} FLOPs</span>
  </div>
  <div role="img" aria-label={`${label}: entrenamiento ${scientific(value.training)} FLOPs e inferencia ${scientific(value.inference)} FLOPs`} style={{display:'flex',height:'1.3rem',marginTop:'.35rem',borderRadius:'.25rem',overflow:'hidden',background:'var(--surface-2)'}}>
   <span style={{width:`${100*value.training/scale}%`,background:'var(--viz-1)'}}/>
   <span style={{width:`${100*value.inference/scale}%`,background:'var(--viz-2)'}}/>
  </div>
  <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',marginTop:'.25rem'}}>Entrenamiento {scientific(value.training)} · inferencia {scientific(value.inference)} FLOPs</div>
 </div>;
}

export default function TrainPlusInferenceOptimizer(){
 const [target,setTarget]=useState(2.5),[logServed,setLogServed]=useState(13),[factor,setFactor]=useState(2),[active,setActive]=useState(true);
 const served=active?10**logServed:0,chosen=optimum(target,served,factor),baseline=trainingReference(target,served,factor);
 const reset=()=>{setTarget(2.5);setLogServed(13);setFactor(2);setActive(true)};
 return <Widget layout="bottom" hint="Sube los tokens servidos y compara el tamaño y el coste total." onReset={reset} controls={<>
  <Slider label="Pérdida objetivo (nats/token)" value={target} min={2.1} max={3.3} step={.05} onChange={setTarget} format={x=>num(x,2)}/>
  <Toggle label="Incluir tokens servidos" checked={active} onChange={setActive}/>
  <Slider label="Tokens servidos, log₁₀ Q" value={logServed} min={9} max={15} step={.25} onChange={setLogServed} disabled={!active} format={x=>scientific(10**x)}/>
  <Slider label="Coste de inferencia, k FLOPs por parámetro y token" value={factor} min={1} max={6} step={.25} onChange={setFactor} format={x=>num(x,2)}/>
 </>} readouts={<>
  <div><span>N óptimo con servicio</span><br/><strong>{scientific(chosen.N)}</strong></div>
  <div><span>D de entrenamiento</span><br/><strong>{scientific(chosen.D)}</strong></div>
  <div><span>Tokens por parámetro</span><br/><strong>{num(chosen.D/chosen.N,2)}</strong></div>
  <div><span>Coste total relativo</span><br/><strong>{num(100*chosen.total/baseline.total,1)} %</strong></div>
 </>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Para la misma pérdida objetivo, compara el mínimo de entrenamiento con el mínimo del coste de entrenar y servir. Las barras comparten escala: <span style={{color:'var(--viz-1)'}}>■</span> entrenamiento y <span style={{color:'var(--viz-2)'}}>■</span> inferencia.</p>
  <CostBar label="Óptimo de entrenamiento" value={baseline} scale={baseline.total}/>
  <CostBar label="Óptimo de entrenamiento más servicio" value={chosen} scale={baseline.total}/>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Referencia: N = <strong>{scientific(baseline.N)}</strong>, D = <strong>{scientific(baseline.D)}</strong>, D/N = <strong>{num(baseline.D/baseline.N,2)}</strong>. Con servicio: N = <strong>{scientific(chosen.N)}</strong>, D = <strong>{scientific(chosen.D)}</strong>. Ambos alcanzan la pérdida fijada dentro de este modelo.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Modelo explícito de <a href="https://arxiv.org/pdf/2203.15556">Hoffmann y colaboradores</a>: L = {E} + {A}/N<sup>{ALPHA}</sup> + {B}/D<sup>{BETA}</sup>, con N y D en unidades absolutas. Minimizamos 6ND + kNQ sobre N y D positivos y L igual a la pérdida objetivo; Q cuenta los tokens servidos. La referencia minimiza 6ND, pero su barra incluye después el mismo coste de servicio. k = 2 aproxima el paso directo denso; el control permite cambiar esa relación.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Es una extrapolación matemática de un ajuste empírico, no un presupuesto medido ni un rendimiento garantizado. Se omiten atención dependiente del contexto, embeddings, memoria, hardware, caché, disponibilidad y calidad de datos, y el entrenamiento adicional puede quedar fuera del régimen en que se ajustó la ley. <a href="https://proceedings.mlr.press/v235/sardana24a.html">Sardana y colaboradores</a> estudian el coste de inferencia y advierten del riesgo de extrapolar a relaciones extremas de tokens por parámetro.</p>
 </Widget>;
}
