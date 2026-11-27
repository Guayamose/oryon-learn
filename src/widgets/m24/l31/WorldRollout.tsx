import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';
import metrics from './assets/world-drift.json';
import t1 from './assets/h1-truth.png?url';import p1 from './assets/h1-prediction.png?url';
import t4 from './assets/h4-truth.png?url';import p4 from './assets/h4-prediction.png?url';
import t8 from './assets/h8-truth.png?url';import p8 from './assets/h8-prediction.png?url';
type Horizon='1'|'4'|'8';
const images:Record<Horizon,{truth:string;prediction:string}>={'1':{truth:t1,prediction:p1},'4':{truth:t4,prediction:p4},'8':{truth:t8,prediction:p8}};
export default function WorldRollout(){
 const [h,setH]=useState<Horizon>('1');const row=metrics.drift[h];
 return <Widget hint="La secuencia parte de un estado reservado y aplica las mismas acciones al entorno y al predictor. Las imágenes son un ejemplo; la métrica agrega todas las ventanas reservadas." onReset={()=>setH('1')}
 controls={<Segmented label="Horizonte" value={h} onChange={setH} options={[{value:'1',label:'1 paso'},{value:'4',label:'4 pasos'},{value:'8',label:'8 pasos'}]}/>}
 readouts={<><Readout label="MSE medio en RGB [0,1]" value={row.mse.toFixed(6)}/><Readout label="Ventanas reservadas" value={String(row.count)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'1rem',padding:'1rem'}}>{[['Entorno',images[h].truth],['Predicción',images[h].prediction]].map(([label,src])=><div key={label}><p style={{color:'var(--ink)'}}>{label}</p><img src={src} alt={`${label}, horizonte ${h}`} style={{width:'100%',maxWidth:256,imageRendering:'pixelated',aspectRatio:'1',objectFit:'contain'}}/></div>)}</div>
 <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>El mismo error de imagen puede afectar de forma distinta al contacto o al éxito. Compara también los planes ejecutados y no selecciones solo el fotograma más favorable.</p>
 </Widget>;
}
