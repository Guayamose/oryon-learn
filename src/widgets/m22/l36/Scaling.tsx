import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart} from '@/widgets/kit';
import data from './data.json';
type G='0.7'|'0.9'|'0.97';
export default function Scaling(){
  const [states,setStates]=useState(100),[actions,setActions]=useState(4),[gamma,setGamma]=useState(0.9),[epsilon,setEpsilon]=useState(0.1),[empirical,setEmpirical]=useState<G>('0.9');
  const upper=states*actions*states/(epsilon**2*(1-gamma)**4),lower=states*actions/(epsilon**2*(1-gamma)**3);
  const samples=data.samples[empirical];
  const points=Object.entries(samples).map(([n,loss])=>[Math.log2(Number(n)),loss.reduce((a,b)=>a+b,0)/loss.length] as [number,number]);
  return <Widget layout="bottom" hint="Las cotas son órdenes sin constantes ni logaritmos; el gráfico es un experimento fijo distinto." onReset={()=>{setStates(100);setActions(4);setGamma(.9);setEpsilon(.1);setEmpirical('0.9');}}
    controls={<><Slider label="Estados S" min={2} max={200} step={1} value={states} onChange={setStates}/><Slider label="Acciones A" min={2} max={8} step={1} value={actions} onChange={setActions}/><Slider label="Descuento γ" min={0.5} max={0.99} step={0.01} value={gamma} onChange={setGamma}/><Slider label="Error ε" min={0.05} max={0.5} step={0.01} value={epsilon} onChange={setEpsilon}/><Segmented label="Experimento: γ" value={empirical} onChange={setEmpirical} options={(['0.7','0.9','0.97'] as G[]).map(value=>({value,label:value}))}/></>}
    readouts={<><Readout label="Horizonte efectivo" value={(1/(1-gamma)).toFixed(2)}/><Readout label="Modelo simple: orden total" value={upper.toExponential(2)} emphasis/><Readout label="Minimax: orden total" value={lower.toExponential(2)}/></>}>
    <LineChart series={[{name:'Pérdida media observada',color:'var(--viz-1)',points}]} x={{label:'log₂ muestras por par',domain:[2,11]}} y={{label:'Media de pérdida máxima'}} height={210}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El modelo simple usa S²A/[ε²(1−γ)⁴]; el orden minimax usa SA/[ε²(1−γ)³], con hipótesis y logaritmos indicados en el texto. No son cifras certificadas al fijar constantes en 1. La curva procede de seis MDPs con S=5, A=3 y recompensas conocidas; no cambia con S, A ni ε.</p>
  </Widget>;
}
