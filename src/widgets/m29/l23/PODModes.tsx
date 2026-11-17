import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,Plot,Curve,Legend,LineChart} from '@/widgets/kit';
import {assets} from './assets';
export default function PODModes(){
 const [kind,setKind]=useState('heat'),[r,setR]=useState(2),d=kind==='heat'?assets.heat:assets.travel;
 const result=useMemo(()=>{const coeff=Array.from({length:r},(_,j)=>d.target.reduce((s,v,i)=>s+v*d.basis[i][j],0));const rec=d.target.map((_,i)=>coeff.reduce((s,v,j)=>s+v*d.basis[i][j],0));const error=Math.sqrt(rec.reduce((s,v,i)=>s+(v-d.target[i])**2,0)/d.target.reduce((s,v)=>s+v*v,0));const sum=d.singular.reduce((s,v)=>s+v*v,0);const energy=Array.from({length:12},(_,i)=>d.singular.slice(0,i+1).reduce((s,v)=>s+v*v,0)/sum);return {rec,error,energy};},[d,r]);
 return <Widget layout="bottom" hint="Añade modos y compara una instantánea reconstruida con la energía acumulada del conjunto." onReset={()=>{setKind('heat');setR(2);}} controls={<><Segmented label="Familia de instantáneas" value={kind} onChange={setKind} options={[{value:'heat',label:'Calor'},{value:'travel',label:'Perfil móvil'}]}/><Slider label="Número de modos" min={1} max={12} step={1} value={r} onChange={setR}/></>} readouts={<><Readout label="Energía acumulada" value={(100*result.energy[r-1]).toFixed(2)+' %'}/><Readout label="Error relativo de esta instantánea" value={result.error.toFixed(4)}/></>}>
 <Plot x={[0,1]} y={[-.2,1.1]} equal={false} height={220} margin={{left:35,right:14}} grid="major" axes xLabel="posición" ariaLabel="Perfil y reconstrucción POD"><Curve points={assets.x.map((x,i)=>[x,d.target[i]])} color="var(--ink-2)" dashed/><Curve points={assets.x.map((x,i)=>[x,result.rec[i]])} color="var(--viz-1)" width={3}/></Plot>
 <Legend items={[{label:'instantánea',color:'var(--ink-2)',kind:'dash'},{label:'proyección POD',color:'var(--viz-1)',kind:'line'}]}/>
 <LineChart height={180} x={{label:'modos'}} y={{label:'energía acumulada',domain:[0,1]}} series={[{name:'Energía',points:result.energy.map((v,i)=>[i+1,v]),color:'var(--viz-2)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>60 instantáneas en 120 puntos. Calor: sin(πx)e⁻ᵗ+0.4 sin(2πx)e⁻⁴ᵗ. Perfil móvil prescrito: exp(−((x−(0.15+0.7t))/0.055)²). Las bases se obtuvieron por SVD; la energía acumulada es la fracción de suma de cuadrados de valores singulares, no un límite de error de simulación fuera de muestra.</p>
 </Widget>;
}
