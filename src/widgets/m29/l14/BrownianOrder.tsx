import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
import data from './data.json';
type Kind='sequential'|'bridge';
export default function BrownianOrder({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [kind,setKind]=useState<Kind>('sequential'),[k,setK]=useState(1),d=data.bridge[kind];
 const points=(v:number[])=>[[0,0],...v.map((x,i)=>[(i+1)/64,x] as [number,number])] as [number,number][];
 return <Widget layout="bottom" hint={en?'Reveal normal coordinates and compare the partial path with the complete one.':'Revela coordenadas normales y compara la trayectoria parcial con la completa.'} onReset={()=>{setKind('sequential');setK(1)}} controls={<><Segmented label={en?'Construction':'Construcción'} value={kind} onChange={setKind} options={[{value:'sequential',label:en?'Increments':'Incrementos'},{value:'bridge',label:en?'Bridge':'Puente'}]}/><Slider label={en?'Coordinates used':'Coordenadas utilizadas'} value={k} min={1} max={64} step={1} onChange={setK}/></>} readouts={<Readout label={en?'Fraction of path variance':'Fracción de varianza de la trayectoria'} value={num(100*d.fractions[k-1],2)+' %'}/>}>
 <Legend items={[{label:en?'Partial':'Parcial',color:'var(--viz-1)',kind:'line'},{label:en?'Complete':'Completa',color:'var(--ink-3)',kind:'dash'}]}/><Plot x={[0,1]} y={[-2.5,2.5]} equal={false} height={260} margin={{left:38,right:12,top:10,bottom:20}} xStep={.2} yStep={1} ariaLabel={en?'Construction of a Brownian path':'Construcción de una trayectoria browniana'}><Curve points={points(d.paths[k-1])} color="var(--viz-1)"/><Curve points={points(d.full)} color="var(--ink-3)" dashed/></Plot>
 <p>{en?'Unrevealed coordinates are set to zero, so the partial curve is the conditional mean in this Gaussian representation. The variance shown sums variances over 64 times; it is not automatically the effective dimension of an option payoff.':'Las coordenadas no reveladas se fijan a cero, por lo que la curva parcial es la media condicional en esta representación gaussiana. La varianza mostrada suma varianzas en los 64 tiempos; no es automáticamente la dimensión efectiva del pago de una opción.'}</p>
 </Widget>;
}
