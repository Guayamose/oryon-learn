import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, LineChart, BarChart } from '@/widgets/kit';
import result from './synth_results.json';

const names=['Colorado','Connecticut','Montana','Nevada','New Hampshire','Utah'];
const indexes=names.map(n=>result.states.indexOf(n));
const initial=indexes.map(i=>result.california.weights[result.california.donors.indexOf(i)]);
export default function California(){
 const [manual,setManual]=useState(false),[weights,setWeights]=useState(initial),[show,setShow]=useState(false);
 const y=result.outcomes[38], years=result.years;
 const synthetic=useMemo(()=>{
  if(!manual)return result.california.synthetic;
  const total=weights.reduce((a,b)=>a+b,0);const w=total>0?weights.map(x=>x/total):weights.map(()=>1/weights.length);
  return years.map((_,j)=>w.reduce((s,x,i)=>s+x*result.outcomes[indexes[i]][j],0));
 },[manual,weights]);
 const gap=y.map((value,i)=>value-synthetic[i]);
 const pre=Math.sqrt(gap.slice(0,19).reduce((s,a)=>s+a*a,0)/19);
 const post=gap.slice(19).reduce((s,a)=>s+a,0)/12;
 const top=[...result.placebos.slice(0,4),{state:'California',ratio:result.california.ratio}].sort((a,b)=>b.ratio-a.ratio);
 return <Widget layout="bottom" hint="Datos reales 1970-2000, programa desde 1989. Los placebos se calcularon previamente con la misma optimización; un rango no prueba asignación aleatoria entre estados." onReset={()=>{setManual(false);setWeights(initial);setShow(false);}} controls={<><Toggle label="Ajustar seis pesos a mano" checked={manual} onChange={setManual}/>{manual&&names.map((name,i)=><Slider key={name} label={name} value={weights[i]} min={0} max={1} step={.05} onChange={v=>setWeights(old=>old.map((x,j)=>j===i?v:x))}/>)}<Button onClick={()=>setShow(!show)}>{show?'Ocultar placebos':'Ver placebos calculados'}</Button></>} readouts={<><Readout label="RMSPE antes de 1989" value={pre.toFixed(2)}/><Readout label="Brecha media posterior" value={post.toFixed(2)}/><Readout label="Rango optimizado" value={`${result.california.rank}/39`}/></>}>
 <LineChart series={[{name:'California',points:years.map((year,i)=>[year,y[i]] as [number,number])},{name:manual?'Sintético manual':'Sintético optimizado',points:years.map((year,i)=>[year,synthetic[i]] as [number,number])}]} x={{label:'Año'}} y={{label:'Paquetes por habitante'}} marker={1989} height={260}/>
 <p>{manual?'Los seis controles se renormalizan a suma uno; si todos valen cero se usan pesos iguales.':'El optimizador usa todos los 38 estados donantes y ajusta los 19 años previos.'} La brecha es California menos su control sintético.</p>
 {show&&<><p>Los mayores cocientes RMSPE posterior / anterior de la regla simétrica son:</p><BarChart data={top.map(x=>({label:({Missouri:'MO',Virginia:'VA',California:'CA',Nebraska:'NE',Georgia:'GA'} as Record<string,string>)[x.state]??x.state,value:x.ratio}))} y={{label:'Cociente RMSPE'}} height={220}/><p>MO: Missouri; VA: Virginia; CA: California; NE: Nebraska; GA: Georgia. California ocupa el rango {result.california.rank} de 39; el cociente y rango mostrados corresponden siempre al ajuste optimizado, incluso en modo manual.</p></>}
 </Widget>;
}
