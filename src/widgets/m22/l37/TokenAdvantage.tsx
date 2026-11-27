import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
type Token='0'|'1'|'2';
const tokens=['Calcula',' y comprueba',' la respuesta'];
export default function TokenAdvantage(){
 const [success,setSuccess]=useState(2),[token,setToken]=useState<Token>('0'),[ratio,setRatio]=useState(1),[klWeight,setKlWeight]=useState(.1);
 const rewards=[0,1,2,3].map(i=>Number(i<success)),mean=success/4,sd=Math.sqrt(rewards.reduce((s,r)=>s+(r-mean)**2,0)/4),adv=sd>0?(1-mean)/sd:0,clipped=Math.min(1.2,Math.max(.8,ratio));
 const objective=sd>0?Math.min(ratio*adv,clipped*adv):0;
 return <Widget hint="Cuatro respuestas tienen recompensa binaria. Selecciona un token de una respuesta correcta y examina su ventaja de grupo." onReset={()=>{setSuccess(2);setToken('0');setRatio(1);setKlWeight(.1)}}
 controls={<><Slider label="Respuestas correctas del grupo" value={success} min={0} max={4} step={1} onChange={setSuccess}/><Segmented label="Paso de generación" value={token} onChange={setToken} options={[{value:'0',label:'1'},{value:'1',label:'2'},{value:'2',label:'3'}]}/><Slider label="Razón de probabilidad del token" value={ratio} min={.4} max={1.6} step={.05} onChange={setRatio}/><Slider label="Coeficiente de KL" value={klWeight} min={0} max={1} step={.05} onChange={setKlWeight}/></>}
 readouts={<><Readout label="Media y desviación del grupo" value={`${num(mean,2)} / ${num(sd,2)}`}/><Readout label="Ventaja de una respuesta correcta" value={success===0?'sin respuesta correcta':num(adv,3)}/><Readout label="Término PPO recortado" value={success===0?'no definido':num(objective,3)}/><Readout label="Penalización ilustrativa" value={num(klWeight*.1,3)}/></>}>
 <div style={{padding:'1rem',lineHeight:1.8,color:'var(--ink)'}}><div>Estado: instrucción + prefijo anterior</div><div>Acción: <strong>{tokens[Number(token)]}</strong></div><div>Grupo: {rewards.map((r,i)=><span key={i} style={{marginRight:'.45rem',padding:'.2rem .4rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:r?'var(--brand-soft)':'var(--surface-2)'}}>{r}</span>)}</div><div>Recompensa: verificador al finalizar la respuesta</div></div>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La penalización usa KL hipotética 0.1, no una medición de modelo. Si la desviación es cero, esta ilustración fija la ventaja a cero.</p>
 </Widget>;
}
