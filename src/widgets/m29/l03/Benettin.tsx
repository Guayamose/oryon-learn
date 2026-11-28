import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Readout,num,Legend} from '@/widgets/kit';
import {Scene3D,Arrow3D,Points3D,Curve3D} from '@/widgets/kit/Scene3D';
import {useThemeTokens} from '@/widgets/kit/theme';
import {qrRecords,project,type V3} from './lorenz';

/** QR de vectores tangentes integrados con el mismo RK4 que el estado. */
export default function Benettin({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [idx,setIdx]=useState(100),[phase,setPhase]=useState<'before'|'after'>('before'),c=useThemeTokens();
 const records=useMemo(qrRecords,[]),r=records[idx-1],center=project(r.x),vectors=phase==='before'?r.before:r.after;
 const ends=vectors.map(v=>v.map((x,i)=>center[i]+x*1.2) as V3);
 const corners=Array.from({length:8},(_,mask)=>center.map((x,i)=>x+vectors.reduce((s,v,j)=>s+((mask&(1<<j))?1.2*v[i]:0),0)) as V3);
 const edges=corners.flatMap((p,i)=>[0,1,2].filter(j=>!(i&(1<<j))).map(j=>[p,corners[i|(1<<j)]] as [V3,V3]));
 return <Widget layout="bottom" hint={en?'Compare vectors before and after QR; the graph accumulates logarithms of the diagonal of R.':'Compara los vectores antes y después de QR; el gráfico acumula logaritmos de las diagonales de R.'} onReset={()=>{setIdx(100);setPhase('before')}} controls={<><Slider label={en?'QR interval':'Intervalo QR'} value={idx} min={1} max={300} step={1} onChange={setIdx}/><Segmented label={en?'Phase':'Fase'} value={phase} onChange={setPhase} options={[{value:'before',label:en?'Before QR':'Antes de QR'},{value:'after',label:en?'After QR':'Después de QR'}]}/></>} readouts={<><Readout label={en?'Accumulated time':'Tiempo acumulado'} value={num(r.time,1)}/><Readout label={en?'Finite exponents':'Exponentes finitos'} value={r.rates.map(x=>num(x,3)).join(', ')}/><Readout label={en?'Sum':'Suma'} value={num(r.rates.reduce((a,b)=>a+b,0),4)}/><Readout label={en?'Exact divergence':'Divergencia exacta'} value="−13.6667"/></>}>
 <Scene3D height={280} extent={3} camera={[4,-5,3.5]} grid={false} ariaLabel={en?'Tangent vectors before or after QR':'Vectores tangentes antes o después de QR'}><Points3D points={[center]} color={c.ink} size={.08}/>{ends.map((v,i)=><Arrow3D key={i} from={center} to={v} color={c.viz[i]}/>)}{edges.map((e,i)=><Curve3D key={i} points={e} color={c.ink2} width={1}/>)}</Scene3D>
 <Legend items={[0,1,2].map(i=>({label:`${en?'Exponent':'Exponente'} ${i+1}`,color:`var(--viz-${i+1})`,kind:'line' as const}))}/>
 <Plot x={[0,30]} y={[-20,5]} equal={false} height={220} margin={{left:35,right:16,bottom:28,top:12}} xLabel={en?'time':'tiempo'} yLabel={en?'finite exponent':'exponente finito'} ariaLabel={en?'Convergence of Lyapunov exponents':'Convergencia de los exponentes de Lyapunov'}>{[0,1,2].map(i=><Curve key={i} points={records.map(p=>[p.time,p.rates[i]])} color={`var(--viz-${i+1})`}/>)}</Plot>
 <p>{en?'The scene centers z at 25 and divides positions by 12. Arrows and edges share a visual scale. The sum is compared with constant divergence; individual components take time to stabilize.':'La escena centra z en 25 y divide las posiciones por 12. Las flechas y las aristas tienen una escala visual común. La suma se compara con la divergencia constante; las componentes individuales requieren tiempo para estabilizarse.'}</p>
 </Widget>;
}
