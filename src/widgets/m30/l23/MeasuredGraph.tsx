import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,pct} from '@/widgets/kit';
import data from './transcoder-results.json';

/** Poda cinco aristas reales y contrasta una ablación en el modelo original. */
export default function MeasuredGraph({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [threshold,setThreshold]=useState(0),[mode,setMode]=useState('original');const g=data.graph;
 const edges=g.top_features.map((id,i)=>({id,value:g.top_contributions[i]})).filter(e=>Math.abs(e.value)>=threshold);
 const kept=edges.reduce((s,e)=>s+e.value,0),omitted=g.sum_features-kept;
 const totalAbs=g.top_contributions.reduce((s,v)=>s+Math.abs(v),0)/g.retained_fraction_absolute;
 return <Widget layout="bottom" hint={en?"Prune the five main edges and compare the frozen prediction with the real intervention.":"Poda las cinco aristas principales y compara la predicción congelada con la intervención real."} onReset={()=>{setThreshold(0);setMode('original')}} controls={<><Slider label={en?"Contribution threshold":"Umbral de contribución"} min={0} max={.7} step={.05} value={threshold} onChange={setThreshold}/><Segmented label={en?"State":"Estado"} value={mode} onChange={setMode} options={[{value:'original',label:'Original'},{value:'ablation',label:(en?"Suppress latent 16":"Suprimir latente 16")}]}/></>} readouts={<><Readout label={en?"Original logit":"Logit original"} value={num(g.target_logit,3)}/><Readout label={en?"Absolute fraction retained":"Parte absoluta retenida"} value={pct(edges.reduce((s,e)=>s+Math.abs(e.value),0)/totalAbs)}/>{mode==='ablation'&&<><Readout label={en?"Predicted change":"Cambio predicho"} value={num(g.frozen_prediction,3)}/><Readout label={en?"Actual change":"Cambio real"} value={num(g.actual_effect,3)}/></>}</>}>
 <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><p>{en?"Direct contributions of the five leading latents to the RED logit:":"Contribuciones directas de los cinco latentes principales al logit de RED:"}</p>{edges.length===0?<p>{en?"No edge exceeds the threshold.":"Ninguna arista supera el umbral."}</p>:edges.map(e=><div key={e.id} style={{display:'grid',gridTemplateColumns:'6rem minmax(0,1fr) 4rem',gap:'.5rem',alignItems:'center'}}><span>{en ? "Latent " : "Latente "}{e.id}</span><div style={{height:'.7rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${100*Math.min(1,Math.abs(e.value)/.7)}%`,background:'var(--viz-1)'}}/></div><span>{num(e.value,3)}</span></div>)}<p>{en ? "Remaining latents: " : "Resto de latentes: "}{num(omitted,3)} · error: {num(g.error_contribution,4)}{en ? " · other paths and biases: " : " · otras vías y sesgos: "}{num(g.baseline_without_error,3)}.</p></div>
 </Widget>;
}
