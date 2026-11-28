import {useState} from 'react';
import {Widget,Segmented,Readout,num,r2} from '@/widgets/kit';
import data from './steering-data.json';

/** Generaciones y perplejidades medidas en Qwen ante vectores contrastivos. */
export default function SteeringDose({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [layer,setLayer]=useState('12'),[alpha,setAlpha]=useState('0');
 const rows=data.rows.filter(r=>r.layer===Number(layer)),row=rows.find(r=>r.alpha===Number(alpha))!;
 const max=Math.max(...data.rows.map(r=>r.ppl))*1.1;
 const xy=(r:typeof row):[number,number]=>[r2(45+(r.alpha+2)*90),r2(180-145*r.ppl/max)];
 return <Widget layout="bottom" hint={en?"Compare the same doses at three layers; perplexity uses two held-out texts.":"Compara las mismas dosis en tres capas; la perplejidad usa dos textos reservados."} onReset={()=>{setLayer('12');setAlpha('0')}} controls={<><Segmented label={en?"Layer":"Capa"} value={layer} onChange={setLayer} options={[4,12,20].map(n=>({value:String(n),label:String(n)}))}/><Segmented label={en?"Coefficient α":"Coeficiente α"} value={alpha} onChange={setAlpha} options={[-2,0,2].map(n=>({value:String(n),label:String(n)}))}/></>} readouts={<><Readout label={en?"Auxiliary perplexity":"Perplejidad auxiliar"} value={num(row.ppl,2)}/><Readout label={en?"Auxiliary NLL":"NLL auxiliar"} value={num(row.nll,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Prompt: <code>{data.prompt}</code></p><p><strong>{en?"Continuation:":"Continuación:"}</strong> {row.text}</p><svg viewBox="0 0 460 220" role="img" aria-label={en?"Perplexity versus coefficient":"Perplejidad frente a coeficiente"} style={{width:'100%',maxWidth:'35rem'}}><line x1="45" y1="180" x2="405" y2="180" stroke="var(--ink)"/><line x1="45" y1="20" x2="45" y2="180" stroke="var(--ink)"/><polyline points={rows.map(r=>xy(r).join(',')).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>{rows.map(r=>{const [x,y]=xy(r);return <circle key={r.alpha} cx={x} cy={y} r={r.alpha===row.alpha?8:5} fill="var(--viz-1)"/>})}<text x="35" y="205" fill="var(--ink)" fontSize="16">−2</text><text x="220" y="205" fill="var(--ink)" fontSize="16">0</text><text x="395" y="205" fill="var(--ink)" fontSize="16">2</text><text x="2" y="25" fill="var(--ink)" fontSize="16">{num(max,0)}</text><text x="18" y="181" fill="var(--ink)" fontSize="16">0</text></svg><p>{en?"Vertical axis: perplexity; horizontal axis: α. Only two control texts, with no guarantee of general fluency.":"Eje vertical: perplejidad; eje horizontal: α. Solo dos textos de control, sin garantía de fluidez general."}</p></div>
 </Widget>;
}
