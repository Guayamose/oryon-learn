import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Button,Readout,num} from '@/widgets/kit';
import data from './data.json';
type Kind='linear'|'quadratic'|'sine'|'mixed';type Bug='none'|'neumann'|'coefficient'|'source';
const bugs:Bug[]=['none','neumann','coefficient','source'],labels:Record<Bug,string>={none:'sin defecto',neumann:'signo Neumann',coefficient:'coeficiente de difusión',source:'fuente desplazada'};
export default function BugHunt(){
 const [scenario,setScenario]=useState(0),[kind,setKind]=useState<Kind>('linear'),[guess,setGuess]=useState<Bug>('none'),[revealed,setRevealed]=useState(false);
 const errors=data.mms[kind][bugs[scenario]],near=errors.some(e=>e<1e-10),order=near?null:Math.log2(errors[2]/errors[3]);
 const points=errors.map((e,i)=>[i,Math.log10(Math.max(1e-15,e))] as [number,number]);
 return <Widget layout="bottom" hint="Selecciona soluciones y observa las tasas antes de dar tu diagnóstico." onReset={()=>{setScenario(0);setKind('linear');setGuess('none');setRevealed(false)}} controls={<><Button onClick={()=>{setScenario((scenario+1)%bugs.length);setRevealed(false)}}>Cambiar caso oculto</Button><Segmented label="Solución manufacturada" value={kind} onChange={setKind} options={[{value:'linear',label:'x'},{value:'quadratic',label:'x²'},{value:'sine',label:'seno'},{value:'mixed',label:'mixta'}]}/><Segmented label="Diagnóstico" value={guess} onChange={setGuess} options={[{value:'none',label:'Sin defecto'},{value:'neumann',label:'Neumann'},{value:'coefficient',label:'Coeficiente'},{value:'source',label:'Fuente'}]}/><Button onClick={()=>setRevealed(true)}>Comprobar diagnóstico</Button></>} readouts={<><Readout label="Caso" value={String(scenario+1)}/><Readout label="Orden entre mallas finas" value={order===null?'cerca del redondeo':num(order,3)}/><Readout label="Diagnóstico" value={revealed?(guess===bugs[scenario]?'coincide: ':'no coincide: ')+labels[bugs[scenario]]:'oculto'}/></>}>
 <Plot x={[0,3]} y={[-15,1]} equal={false} height={250} margin={{left:45,right:15,top:10,bottom:20}} xStep={1} yStep={3} ariaLabel="Errores de solución manufacturada"><Curve points={points} color="var(--viz-1)"/></Plot>
 <p>Eje horizontal: mallas de 16, 32, 64 y 128 intervalos; eje vertical: log₁₀ del error máximo con suelo 10⁻¹⁵. El caso cambia de forma determinista; una solución puede ocultar un defecto al anular el término afectado.</p>
 </Widget>;
}
