import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,Legend,num} from '@/widgets/kit';
import data from './data.json';
type Level='0'|'1'|'2'|'3'|'4';
export default function LevelLadder({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [level,setLevel]=useState(2),current=data.paths[String(level) as Level],fine=data.paths['4'],points=(v:number[])=>v.map((x,i)=>[i/(v.length-1),x] as [number,number]);
 const counts=data.counts,max=Math.max(...counts);
 return <Widget layout="bottom" hint={en?'Compare grids for the same trajectory and allocation from the reproducible pilot.':'Compara mallas de una misma trayectoria y la asignación del piloto reproducible.'} onReset={()=>setLevel(2)} controls={<Slider label={en?'Trajectory level':'Nivel de trayectoria'} value={level} min={0} max={4} step={1} onChange={setLevel}/>} readouts={<><Readout label={en?'Level steps':'Pasos del nivel'} value={String(2**level)}/><Readout label={en?'Final value':'Valor final'} value={num(current.at(-1)??0,4)}/><Readout label={en?'State difference from previous level':'Diferencia de estado con nivel anterior'} value={level===0?(en?'no previous level':'no hay nivel anterior'):num((current.at(-1)??0)-(data.paths[String(level-1) as Level].at(-1)??0),4)}/></>}>
 <Legend items={[{label:en?'Selected level':'Nivel elegido',color:'var(--viz-1)',kind:'line'},{label:en?'Coupled level 4':'Nivel 4 acoplado',color:'var(--ink-3)',kind:'dash'}]}/><Plot x={[0,1]} y={[60,145]} height={250} equal={false} margin={{left:42,right:15,top:10,bottom:20}} xStep={.2} yStep={20} ariaLabel={en?'Coupled GBM trajectories':'Trayectorias acopladas de GBM'}><Curve points={points(current)} color="var(--viz-1)"/><Curve points={points(fine)} color="var(--ink-3)" dashed/></Plot>
 <div style={{display:'flex',alignItems:'end',height:95,gap:'0.7rem',padding:'0 1rem'}}>{counts.map((n,i)=><div key={i} style={{flex:1,textAlign:'center',fontSize:12}}><div style={{height:Math.max(2,70*n/max),background:'var(--viz-1)'}}/>{'L'+i+': '+n}</div>)}</div>
 <p>{en?'The allocation comes from an independent pilot for ε=0.5, Euler European option and levels 0 to 3; numbers are final samples, excluding the 1000 pilot samples per level. Coarse-level noise is the sum of fine increments.':'La asignación corresponde a un piloto independiente para ε=0,5, opción europea Euler y niveles 0 a 3; los números son muestras finales, sin contar las 1000 del piloto por nivel. El ruido del nivel grueso es la suma de los incrementos finos.'}</p>
 </Widget>;
}
