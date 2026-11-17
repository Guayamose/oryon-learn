import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './imbalance-data.json';
type Mode='baseline'|'dropout'|'auxiliary';
export default function ModalityImbalance(){
 const [mode,setMode]=useState<Mode>('baseline'),[step,setStep]=useState(12);const rows=data[mode],r=rows[step];
 const curve=(key:'both'|'audio'|'video')=>rows.map((v,i)=>`${i?'L':'M'}${40+i*35} ${270-(v[key]-.4)*300}`).join(' ');
 return <Widget layout="bottom" hint="Elige el método y desplaza la época. Las curvas proceden de entrenamientos reales sobre características sintéticas, no de audio o vídeo grabados." onReset={()=>{setMode('baseline');setStep(12);}}
  controls={<><Segmented label="Entrenamiento" value={mode} onChange={setMode} options={[{value:'baseline',label:'Sin corrección'},{value:'dropout',label:'Dropout'},{value:'auxiliary',label:'Pérdidas por rama'}]}/><Slider label="Época" value={step} min={0} max={12} step={1} onChange={setStep} format={v=>String(v*5)}/></>}
  readouts={<><Readout label="Ambas" value={`${num(100*r.both,1)} %`}/><Readout label="Solo audio" value={`${num(100*r.audio,1)} %`}/><Readout label="Solo vídeo" value={`${num(100*r.video,1)} %`}/></>}>
  <svg viewBox="0 0 500 300" role="img" aria-label="Precisión de las ramas y del clasificador conjunto" style={{width:'100%',maxWidth:700,fontSize:16}}>
   {[.5,.75,1].map(v=><g key={v}><line x1="40" x2="460" y1={270-(v-.4)*300} y2={270-(v-.4)*300} stroke="var(--grid)"/><text x="35" y={275-(v-.4)*300} textAnchor="end" fill="var(--ink-2)">{Math.round(v*100)}</text></g>)}
   {(['both','audio','video'] as const).map((key,i)=><path key={key} d={curve(key)} fill="none" stroke={['#2c9b69','#3185db','#e99336'][i]} strokeWidth="3"/>)}
   <line x1={40+step*35} x2={40+step*35} y1="85" y2="270" stroke="var(--ink-2)" strokeDasharray="4 4"/><text x="40" y="294" fill="var(--ink-2)">0</text><text x="430" y="294" fill="var(--ink-2)">60</text>
  </svg>
  <p>Verde: ambas; azul: solo audio; naranja: solo vídeo. Cada rama recibe ocho características sintéticas. El audio es más fácil, mientras la señal de vídeo es más ruidosa; las ablaciones eliminan la contribución de la otra rama. Son precisiones de un conjunto de 1024 ejemplos retenidos de la misma distribución.</p>
 </Widget>;
}
