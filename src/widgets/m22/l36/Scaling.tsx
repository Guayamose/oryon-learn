import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart} from '@/widgets/kit';
import data from './data.json';
type G='0.7'|'0.9'|'0.97';
export default function Scaling({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
  const [states,setStates]=useState(100),[actions,setActions]=useState(4),[gamma,setGamma]=useState(0.9),[epsilon,setEpsilon]=useState(0.1),[empirical,setEmpirical]=useState<G>('0.9');
  const upper=states*actions*states/(epsilon**2*(1-gamma)**4),lower=states*actions/(epsilon**2*(1-gamma)**3);
  const samples=data.samples[empirical];
  const points=Object.entries(samples).map(([n,loss])=>[Math.log2(Number(n)),loss.reduce((a,b)=>a+b,0)/loss.length] as [number,number]);
  return <Widget layout="bottom" hint={en ? "The bounds are orders without constants or logarithms; the chart is a separate fixed experiment." : "Las cotas son órdenes sin constantes ni logaritmos; el gráfico es un experimento fijo distinto."} onReset={()=>{setStates(100);setActions(4);setGamma(.9);setEpsilon(.1);setEmpirical('0.9');}}
    controls={<><Slider label={en ? "States S" : "Estados S"} min={2} max={200} step={1} value={states} onChange={setStates}/><Slider label={en ? "Actions A" : "Acciones A"} min={2} max={8} step={1} value={actions} onChange={setActions}/><Slider label={en ? "Discount γ" : "Descuento γ"} min={0.5} max={0.99} step={0.01} value={gamma} onChange={setGamma}/><Slider label={en ? "Error ε" : "Error ε"} min={0.05} max={0.5} step={0.01} value={epsilon} onChange={setEpsilon}/><Segmented label={en ? "Experiment: γ" : "Experimento: γ"} value={empirical} onChange={setEmpirical} options={(['0.7','0.9','0.97'] as G[]).map(value=>({value,label:value}))}/></>}
    readouts={<><Readout label={en ? "Effective horizon" : "Horizonte efectivo"} value={(1/(1-gamma)).toFixed(2)}/><Readout label={en ? "Simple model: total order" : "Modelo simple: orden total"} value={upper.toExponential(2)} emphasis/><Readout label={en ? "Minimax: total order" : "Minimax: orden total"} value={lower.toExponential(2)}/></>}>
    <LineChart series={[{name:(en ? "Mean observed loss" : 'Pérdida media observada'),color:'var(--viz-1)',points}]} x={{label:(en ? "log₂ samples per pair" : 'log₂ muestras por par'),domain:[2,11]}} y={{label:(en ? "Mean maximum loss" : 'Media de pérdida máxima')}} height={210}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The simple model uses S²A/[ε²(1−γ)⁴]; the minimax order uses SA/[ε²(1−γ)³], under assumptions and logarithms given in the text. These are not certified figures with constants set to 1. The curve comes from six MDPs with S=5, A=3 and known rewards; it does not change with S, A or ε." : "El modelo simple usa S²A/[ε²(1−γ)⁴]; el orden minimax usa SA/[ε²(1−γ)³], con hipótesis y logaritmos indicados en el texto. No son cifras certificadas al fijar constantes en 1. La curva procede de seis MDPs con S=5, A=3 y recompensas conocidas; no cambia con S, A ni ε."}</p>
  </Widget>;
}
