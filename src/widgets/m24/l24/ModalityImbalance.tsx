import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './imbalance-data.json';
type Mode='baseline'|'dropout'|'auxiliary';
export default function ModalityImbalance({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [mode,setMode]=useState<Mode>('baseline'),[step,setStep]=useState(12);const rows=data[mode],r=rows[step];
 const curve=(key:'both'|'audio'|'video')=>rows.map((v,i)=>`${i?'L':'M'}${40+i*35} ${270-(v[key]-.4)*300}`).join(' ');
 const series=[{key:'both',color:'#2c9b69',dash:undefined,label:english?'Both':'Ambas'},{key:'audio',color:'#3185db',dash:'8 4',label:english?'Audio only':'Solo audio'},{key:'video',color:'#e99336',dash:'2 4',label:english?'Video only':'Solo vídeo'}] as const;
 return <Widget layout="bottom" hint={english ? "Choose the method and move the epoch. Curves come from actual training on synthetic features, not recorded audio or video." : "Elige el método y desplaza la época. Las curvas proceden de entrenamientos reales sobre características sintéticas, no de audio o vídeo grabados."} onReset={()=>{setMode('baseline');setStep(12);}}
  controls={<><Segmented label={english ? "Training" : "Entrenamiento"} value={mode} onChange={setMode} options={[{value:'baseline',label:(english ? 'No correction' : 'Sin corrección')},{value:'dropout',label:'Dropout'},{value:'auxiliary',label:(english ? 'Branch losses' : 'Pérdidas por rama')}]}/><Slider label={english ? "Epoch" : "Época"} value={step} min={0} max={12} step={1} onChange={setStep} format={v=>String(v*5)}/></>}
  readouts={<><Readout label={english ? "Both" : "Ambas"} value={`${num(100*r.both,1)} %`}/><Readout label={english ? "Audio only" : "Solo audio"} value={`${num(100*r.audio,1)} %`}/><Readout label={english ? "Video only" : "Solo vídeo"} value={`${num(100*r.video,1)} %`}/></>}>
  <svg viewBox="0 0 500 300" role="img" aria-label={english ? "Accuracy of branches and joint classifier" : "Precisión de las ramas y del clasificador conjunto"} style={{width:'100%',maxWidth:700,fontSize:16}}>
   {[.5,.75,1].map(v=><g key={v}><line x1="40" x2="460" y1={270-(v-.4)*300} y2={270-(v-.4)*300} stroke="var(--grid)"/><text x="35" y={275-(v-.4)*300} textAnchor="end" fill="var(--ink-2)">{Math.round(v*100)}</text></g>)}
   {series.map(({key,color,dash})=><path key={key} d={curve(key)} fill="none" stroke={color} strokeWidth="3" strokeDasharray={dash}/>)}
   <line x1={40+step*35} x2={40+step*35} y1="85" y2="270" stroke="var(--ink-2)" strokeDasharray="4 4"/><text x="40" y="294" fill="var(--ink-2)">0</text><text x="430" y="294" fill="var(--ink-2)">60</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem'}}>{series.map(({key,color,dash,label})=><span key={key} style={{display:'inline-flex',alignItems:'center',gap:'0.35rem'}}><svg aria-hidden="true" width="36" height="12"><line x1="0" x2="36" y1="6" y2="6" stroke={color} strokeWidth="3" strokeDasharray={dash}/></svg>{label}</span>)}</div>
  <p>{english ? "Each branch receives eight synthetic features. Audio is easier while video is noisier; ablations remove the other branch’s contribution. These are accuracies on 1024 held-out examples from the same distribution." : "Cada rama recibe ocho características sintéticas. El audio es más fácil, mientras la señal de vídeo es más ruidosa; las ablaciones eliminan la contribución de la otra rama. Son precisiones de un conjunto de 1024 ejemplos retenidos de la misma distribución."}</p>
 </Widget>;
}
