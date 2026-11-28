import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Legend,Readout,num} from '@/widgets/kit';
import {compare} from './integrators';
export default function EnergyCompare({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [dt,setDt]=useState(.02),data=useMemo(()=>compare(dt),[dt]);
 const values=data.flatMap(d=>d.points.map(p=>p[1])),min=Math.min(-.05,...values),max=Math.max(.05,...values),pad=(max-min)*.08;
 const small=Math.max(1e-5,...data.slice(1).flatMap(d=>d.points.map(p=>Math.abs(p[1]))))*1.1;
 return <Widget layout="bottom" hint={en?'All three integrators start from the same two bodies; a curve stops if energy exceeds the safety scale.':'Los tres integradores parten de los mismos dos cuerpos; una curva se detiene si la energía supera la escala de seguridad.'} onReset={()=>setDt(.02)} controls={<Slider label={en?'Time step':'Paso temporal'} value={dt} min={.005} max={.05} step={.005} onChange={setDt}/>} readouts={<>{data.map(d=><Readout key={d.method} label={d.method} value={`${en ? (d.status==='completo'?'complete':'off scale') : d.status}, t=${num(d.time,2)}`}/>)}</>}>
 <Legend items={[{label:en?'Explicit Euler':'Euler explícito',color:'var(--viz-1)',kind:'line'},{label:'RK4',color:'var(--viz-2)',kind:'line'},{label:'Velocity Verlet',color:'var(--viz-3)',kind:'line'}]}/>
 <Plot x={[0,10]} y={[min-pad,max+pad]} equal={false} height={280} margin={{left:42,right:16,bottom:28,top:12}} xLabel={en?'time':'tiempo'} yLabel="E−E₀" ariaLabel={en?'Energy error for three integrators':'Error de energía de tres integradores'}><Curve points={data[0].points} color="var(--viz-1)"/><Curve points={data[1].points} color="var(--viz-2)"/><Curve points={data[2].points} color="var(--viz-3)"/></Plot>
 <Plot x={[0,10]} y={[-small,small]} equal={false} height={200} margin={{left:50,right:16,bottom:28,top:12}} xLabel={en?'time':'tiempo'} yLabel="E−E₀" ariaLabel={en?'Detail of RK4 and Verlet error':'Detalle de error de RK4 y Verlet'}><Curve points={data[1].points} color="var(--viz-2)"/><Curve points={data[2].points} color="var(--viz-3)"/></Plot>
 <p>{en?'The second plot changes scale and enlarges only RK4 and Verlet; it excludes Euler.':'El segundo gráfico cambia la escala y amplía solo RK4 y Verlet; no incluye Euler.'}</p>
 <p>{en?'Two isolated Lennard-Jones particles, without cutoff or thermostat. A curve stops if |E−E₀| exceeds 4 or separation leaves the safety range. Behavior depends on step and system.':'Dos partículas Lennard-Jones aisladas, sin corte ni termostato. Se detiene una curva si |E−E₀| supera 4 o si la separación sale del rango de seguridad. El comportamiento depende del paso y del sistema.'}</p>
 </Widget>;
}
