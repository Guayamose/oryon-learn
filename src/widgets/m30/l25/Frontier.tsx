import FrontierEnglish from './Frontier.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './training.json';
const keys=['standard','pgd','trades1','trades3','trades6'] as const,names=['Estándar','PGD-AT','TRADES β = 1','TRADES β = 3','TRADES β = 6'];
function FrontierSpanish(){
 const [i,setI]=useState(2),selected=data.results[keys[i]],x=(v:number)=>r2(50+(v-.15)/.15*300),y=(v:number)=>r2(185-(v-.15)/.15*145);
 const dominated=(k:number)=>keys.some((key,j)=>j!==k&&data.results[key].test_clean>=data.results[keys[k]].test_clean&&data.results[key].test_robust>=data.results[keys[k]].test_robust&&(data.results[key].test_clean>data.results[keys[k]].test_clean||data.results[key].test_robust>data.results[keys[k]].test_robust));
 return <Widget hint="Recorre cinco recetas medidas. Un contorno indica que ningún otro punto mostrado mejora ambas métricas." onReset={()=>setI(2)} controls={<Slider label="Receta (índice)" min={0} max={4} step={1} value={i} onChange={setI}/>} readouts={<><Readout label="Receta" value={names[i]}/><Readout label="Exactitud limpia" value={num(selected.test_clean,3)}/><Readout label="Exactitud robusta empírica" value={num(selected.test_robust,3)} emphasis/><Readout label="Época elegida en validación" value={String(selected.best_epoch)}/><Readout label="No dominado en la muestra" value={dominated(i)?'no':'sí'}/></>}>
 <div style={{padding:'1rem'}}><p>Test: eje horizontal exactitud limpia, vertical robusta ante PGD. Ambos ejes muestran el intervalo 0.15 a 0.30.</p><svg viewBox="0 0 390 220" role="img" aria-label="Exactitud limpia y robusta para cinco recetas" style={{width:'100%',maxWidth:550}}><line x1="50" y1="185" x2="350" y2="185" stroke="var(--ink-2)"/><line x1="50" y1="40" x2="50" y2="185" stroke="var(--ink-2)"/>{keys.map((key,j)=>{const r=data.results[key];return <g key={key}><circle cx={x(r.test_clean)} cy={y(r.test_robust)} r={j===i?7:5} fill={j===i?'var(--viz-2)':'var(--viz-1)'} stroke={!dominated(j)?'var(--ink)':'none'} strokeWidth="2"/><text x={x(r.test_clean)+7} y={y(r.test_robust)-7} fill="var(--ink)" fontSize="10">{j}</text></g>})}<text x="10" y="44" fill="var(--ink-2)" fontSize="11">0.30</text><text x="24" y="189" fill="var(--ink-2)" fontSize="11">0.15</text><text x="350" y="205" textAnchor="end" fill="var(--ink-2)" fontSize="11">0.30</text></svg><p style={{color:'var(--ink-2)'}}>Los índices van de 0 estándar a 4 β = 6. Una sola semilla, 128 imágenes de test y cuatro épocas; las diferencias son pequeñas y no prueban una frontera universal ni una relación monótona con β.</p></div></Widget>
}


export default function Frontier({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <FrontierEnglish /> : <FrontierSpanish />;
}
