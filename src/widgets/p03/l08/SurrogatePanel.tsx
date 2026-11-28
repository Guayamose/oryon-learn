import { useState } from 'react';
import { Widget,Select,Readout,Legend,Plot,Curve,PointMark,num,type Vec2 } from '@/widgets/kit';
import { experiment } from './experiment-data';
import type {Locale} from '@/lib/i18n';

const times=[.0625,.125,.25,.5,1], ks=[-.1,0,.1];
/** Métricas y superficies generadas por el experimento real de la lección. */
export default function SurrogatePanel({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [which,setWhich]=useState('0'),[tenor,setTenor]=useState('4');
 const n=Number(which), t=Number(tenor), sample=experiment.samples[n];
 const network:Vec2[]=ks.map((k,i)=>[Math.exp(k),sample.pred[t*3+i]]), mc:Vec2[]=ks.map((k,i)=>[Math.exp(k),sample.vol[t*3+i]]);
 const vals=[...network,...mc].map(v=>v[1]),lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max(.005,(hi-lo)*.2);
 const train:Vec2[]=experiment.history.map(r=>[r[0],Math.log10(r[1])]);
 const valid:Vec2[]=experiment.history.map(r=>[r[0],Math.log10(r[2])]);
 const losses=[...train,...valid].map(r=>r[1]), lossMin=Math.min(...losses),lossMax=Math.max(...losses);
 const largest=Math.max(...experiment.rmse);
 return <Widget layout="bottom" hint={english?'Choose one of three held-out test parameters and a maturity. MC points are an independent repricing with 16,384 paths; the network and losses were previously calculated in the laboratory.':'Escoge uno de tres parámetros reservados para prueba y un vencimiento. Los puntos MC son una revaloración independiente de 16384 trayectorias; la red y las pérdidas se calcularon previamente en el laboratorio.'} onReset={()=>{setWhich('0');setTenor('4')}}
  controls={<><Select label={english?'Test case':'Caso de prueba'} value={which} onChange={setWhich} options={[{value:'0',label:english?'Case 1':'Caso 1'},{value:'1',label:english?'Case 2':'Caso 2'},{value:'2',label:english?'Case 3':'Caso 3'}]}/><Select label={english?'Maturity':'Vencimiento'} value={tenor} onChange={setTenor} options={times.map((v,i)=>({value:String(i),label:`${v} ${english?(v===1?'year':'years'):(v===1?'año':'años')}`}))}/></>}
  readouts={<><Readout label="ξ₀" value={num(sample.params[0],4)}/><Readout label="H" value={num(sample.params[1],3)}/><Readout label="η" value={num(sample.params[2],3)}/><Readout label="ρ" value={num(sample.params[3],3)}/><Readout label={english?'Largest MC IV SE in this slice':'Mayor SE IV MC en este corte'} value={num(Math.max(...sample.se.slice(t*3,t*3+3)),5)}/></>}>
  <strong>{english?'Network versus independent Monte Carlo':'Red frente a Monte Carlo independiente'}</strong>
  <Legend items={[{label:english?'Network':'Red',color:'var(--viz-1)',kind:'line'},{label:english?'Independent MC':'MC independiente',color:'var(--viz-2)',kind:'line'}]}/>
  <Plot x={[Math.exp(-.1),Math.exp(.1)]} y={[Math.max(0,lo-pad),hi+pad]} equal={false} height={220} margin={{left:48,bottom:30}} xLabel="K/F" yLabel="IV" ariaLabel={english?'Network and Monte Carlo IV':'IV de la red y Monte Carlo'}><Curve points={network} color="var(--viz-1)"/><Curve points={mc} color="var(--viz-2)"/>{mc.map(([x,y])=><PointMark key={x} at={[x,y]} color="var(--viz-2)" r={3}/>)}</Plot>
  <div style={{marginTop:'1.2rem'}}><strong>{english?'Normalized loss per epoch (log₁₀)':'Pérdida normalizada por época (log₁₀)'}</strong></div>
  <Legend items={[{label:english?'Training':'Entrenamiento',color:'var(--viz-1)',kind:'line'},{label:english?'Validation':'Validación',color:'var(--viz-2)',kind:'line'}]}/>
  <Plot x={[1,experiment.history[experiment.history.length-1][0]]} y={[lossMin-.1,lossMax+.1]} equal={false} height={210} margin={{left:48,bottom:30}} xLabel={english?'epoch':'época'} ariaLabel={english?'Training and validation loss':'Pérdida de entrenamiento y validación'}><Curve points={train} color="var(--viz-1)"/><Curve points={valid} color="var(--viz-2)"/></Plot>
  <div style={{marginTop:'1.2rem'}}><strong>{english?'Network IV RMSE against independent MC in 64 cases':'RMSE IV de red contra MC independiente en 64 casos'}</strong></div>
  <div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'center',borderCollapse:'collapse'}}><caption>{english?'Rows: maturity in years; columns: log(K/F). Values in volatility units.':'Filas: vencimiento en años; columnas: log(K/F). Valores en unidades de volatilidad.'}</caption><thead><tr><th scope="col">T</th>{ks.map(k=><th scope="col" key={k}>{k}</th>)}</tr></thead><tbody>{times.map((time,i)=><tr key={time}><th scope="row">{time}</th>{ks.map((k,j)=>{const v=experiment.rmse[i*3+j];return <td key={k} style={{padding:'.3rem',background:`color-mix(in srgb, var(--viz-1) ${Math.round(8+42*v/largest)}%, transparent)`}}>{num(v,4)}</td>})}</tr>)}</tbody></table></div>
 </Widget>;
}
