import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
import {multiple,simple} from './shootingSolver';
export default function Shooting(){
 const [mode,setMode]=useState<'simple'|'multiple'>('simple'),[digits,setDigits]=useState(8),[k,setK]=useState(4);
 const result=useMemo(()=>multiple(k),[k]),single=useMemo(()=>simple(10**-digits),[digits]);
 const points=mode==='simple'?single:result.points,max=Math.max(1.1,...points.map(p=>p[1]));
 return <Widget layout="bottom" hint="Compara un pequeño error en la pendiente con la solución de un sistema de continuidad por tramos." onReset={()=>{setMode('simple');setDigits(8);setK(4)}} controls={<><Segmented label="Método" value={mode} onChange={setMode} options={[{value:'simple',label:'Disparo simple'},{value:'multiple',label:'Disparo múltiple'}]}/><Slider label="Error de pendiente 10⁻ᵏ" value={digits} min={2} max={10} step={1} onChange={setDigits} disabled={mode!=='simple'}/><Slider label="Número de tramos" value={k} min={1} max={8} step={1} onChange={setK} disabled={mode!=='multiple'}/></>} readouts={<><Readout label="Valor final" value={num(points.at(-1)![1],6)}/><Readout label="Amplificación en un tramo" value={num(mode==='simple'?Math.sinh(10)/10:result.local,4)}/>{mode==='multiple'&&<Readout label="Residuo del sistema múltiple" value={result.residual.toExponential(2)}/>}</>}>
 <Legend items={[{label:mode==='simple'?'Disparo perturbado':'Disparo múltiple',color:'var(--viz-1)',kind:'line'},{label:'Solución del contorno',color:'var(--ink-3)',kind:'dash'}]}/>
 <Plot x={[0,1]} y={[-.1,max*1.1]} equal={false} height={300} margin={{left:38,right:16,bottom:28,top:12}} xLabel="t" yLabel="y" ariaLabel="Trayectorias de disparo para y segunda igual a 100y"><Curve points={points} color="var(--viz-1)" width={2.5}/><Curve points={Array.from({length:201},(_,i)=>{const t=i/200;return [t,Math.sinh(10*(1-t))/Math.sinh(10)] as [number,number]})} color="var(--ink-3)" dashed/></Plot>
 <p>El disparo simple usa la pendiente exacta perturbada; el múltiple resuelve simultáneamente continuidad y fronteras. La amplificación indicada es local por tramo: no es una garantía sobre el condicionamiento del sistema global.</p>
 </Widget>;
}
