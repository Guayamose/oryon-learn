import OverfitEnglish from './Overfit.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './training.json';
const keys=['fast','fast_large','pgd','trades3'] as const,names=['FGSM, tasa 0.05','FGSM, tasa 0.20','PGD-AT','TRADES β = 3'];
function OverfitSpanish(){
 const [i,setI]=useState(0),[epoch,setEpoch]=useState(1),row=data.results[keys[i]],h=row.history[epoch-1],x=(n:number)=>50+(n-1)*100,y=(v:number)=>r2(180-v/.3*135);
 const series=[['train_robust','var(--viz-1)'],['val_robust','var(--viz-2)'],['val_clean','var(--viz-3)']] as const;
 return <Widget hint="Elige una de las recetas medidas y una época. La selección se hace con validación robusta, no con test." onReset={()=>{setI(0);setEpoch(1)}} controls={<><Slider label="Receta (índice)" min={0} max={3} step={1} value={i} onChange={setI}/><Slider label="Época" min={1} max={4} step={1} value={epoch} onChange={setEpoch}/></>} readouts={<><Readout label="Receta" value={names[i]}/><Readout label="Tasa de aprendizaje" value={num(h.lr,3)}/><Readout label="Entrenamiento robusto" value={num(h.train_robust,3)}/><Readout label="Validación robusta" value={num(h.val_robust,3)} emphasis/><Readout label="Mejor época validación" value={String(row.best_epoch)}/></>}>
 <div style={{padding:'1rem'}}><p>Azul: entrenamiento robusto; naranja: validación robusta; verde: validación limpia. Eje vertical 0 a 0.3.</p><svg viewBox="0 0 390 215" role="img" aria-label="Exactitudes por época en entrenamiento y validación" style={{width:'100%',maxWidth:550}}><line x1="50" y1="180" x2="350" y2="180" stroke="var(--ink-2)"/><line x1="50" y1="45" x2="50" y2="180" stroke="var(--ink-2)"/>{series.map(([key,color])=><g key={key}><polyline points={row.history.map(h=>`${x(h.epoch)},${y(h[key])}`).join(' ')} fill="none" stroke={color} strokeWidth="2"/>{row.history.map(h=><circle key={h.epoch} cx={x(h.epoch)} cy={y(h[key])} r={h.epoch===epoch?5:3} fill={color}/>)}</g>)}{[1,2,3,4].map(n=><text key={n} x={x(n)} y="199" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{n}</text>)}<text x="8" y="49" fill="var(--ink-2)" fontSize="11">0.3</text><text x="22" y="184" fill="var(--ink-2)" fontSize="11">0</text></svg><p style={{color:'var(--ink-2)'}}>Una sola semilla, 512 imágenes de entrenamiento, 64 de evaluación de entrenamiento y 128 de validación. Son recetas y tasas discretas realmente ejecutadas: no se interpola un calendario ni se afirma que haya colapso catastrófico.</p></div></Widget>
}


export default function Overfit({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <OverfitEnglish /> : <OverfitSpanish />;
}
