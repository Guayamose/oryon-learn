import {useMemo,useState} from 'react';
import {Widget,Button,Player,Readout,LineChart,useStepper} from '@/widgets/kit';
import {catTrace} from './lib';
export default function BaumWelchIterations(){
 const [seed,setSeed]=useState(1),trace=useMemo(()=>catTrace(seed,30),[seed]),stepper=useStepper(trace.length,{interval:450}),v=trace[stepper.step];
 const matrix=(a:number[][],title:string)=><div><strong>{title}</strong><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(4rem,1fr))',gap:4,marginTop:6}}>{a.flat().map((x,i)=><div key={i} style={{padding:'.5rem',textAlign:'center',border:'1px solid var(--line)',background:`color-mix(in srgb, var(--viz-1) ${Math.round(15+25*x)}%, var(--surface))`,color:'var(--ink)'}}>{x.toFixed(3)}</div>)}</div></div>;
 return <Widget layout="bottom" hint="Avanza por las iteraciones y cambia la semilla de inicialización; las secuencias son siempre las mismas." onReset={()=>{setSeed(1);stepper.reset();}} controls={<><Player stepper={stepper} label={s=>`iteración ${s}`}/><Button onClick={()=>{setSeed(seed+1);stepper.reset();}}>Otra inicialización</Button></>} readouts={<><Readout label="Semilla de inicialización" value={String(seed)}/><Readout label="Log-verosimilitud" value={v.ll.toFixed(3)}/><Readout label="Incremento desde inicio" value={(v.ll-trace[0].ll).toFixed(3)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 13rem),1fr))',gap:'1rem'}}>{matrix(v.A,'Transiciones: fila origen, columna destino')}{matrix(v.B,'Emisiones: fila estado, columnas 0 y 1')}</div>
 <LineChart height={180} x={{label:'iteración'}} y={{label:'log-verosimilitud'}} marker={stepper.step} series={[{name:'Datos observados',points:trace.map((x,i)=>[i,x.ll] as [number,number]),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Doce secuencias sintéticas de 40 símbolos, generadas con semilla 17. El paso M usa conteos esperados sin pseudoconteos; cambiar los nombres de los estados no altera el modelo observado. Una búsqueda local puede terminar en distintos puntos.</p>
 </Widget>;
}
