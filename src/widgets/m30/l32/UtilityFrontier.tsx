import UtilityFrontierEnglish from './UtilityFrontier.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,num,pct,r2} from '@/widgets/kit';
import data from './utility-data.json';
/** Ejecuciones reales y pequeñas de MLP sintético; no son una frontera universal. */
function UtilityFrontierSpanish(){
 const [s,setS]=useState('1.2');const a=data.rows.find(x=>x.sigma===Number(s)&&!x.pretrained)!,b=data.rows.find(x=>x.sigma===Number(s)&&x.pretrained)!;
 const X=(v:number)=>15+270*v/16,Y=(v:number)=>130-120*(v-.8)/.1;
 const path=(pre:boolean)=>data.rows.filter(x=>x.pretrained===pre).sort((x,y)=>x.eps-y.eps).map((v,i)=>`${i?'L':'M'} ${r2(X(v.eps))} ${r2(Y(v.accuracy))}`).join(' ');
 return <Widget layout="bottom" hint="El preentrenamiento público sintético no mejora esta semilla; una comparación de seis puntos no prueba una frontera general." onReset={()=>setS('1.2')}
  controls={<Select label="Multiplicador de ruido σ" value={s} onChange={setS} options={[{value:'0.8',label:'0,8'},{value:'1.2',label:'1,2'},{value:'2',label:'2,0'}]}/>}
  readouts={<><Readout label="Cota ε estándar" value={num(a.eps,3)}/><Readout label="Exactitud sin preentrenar" value={pct(a.accuracy)}/><Readout label="Exactitud preentrenada" value={pct(b.accuracy)}/><Readout label="Fracción recortada sin/con" value={`${pct(a.clipped)} / ${pct(b.clipped)}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>MLP propio y datos artificiales: 600 ejemplos de entrenamiento, 2000 de test y 1200 de preentrenamiento público simulado. Se usa la misma semilla, 100 pasos, q=0,1 y δ=10⁻⁵.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Exactitud y epsilon de dos inicializaciones y tres multiplicadores de ruido" style={{width:'100%',maxWidth:'36rem'}}><line x1="15" y1="130" x2="285" y2="130" stroke="var(--ink-2)"/><line x1="15" y1="10" x2="15" y2="130" stroke="var(--ink-2)"/><path d={path(false)} fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeDasharray="5 3"/><path d={path(true)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>{data.rows.map((v,i)=><circle key={i} cx={r2(X(v.eps))} cy={r2(Y(v.accuracy))} r={v.sigma===Number(s)?4:2} fill={v.pretrained?'var(--viz-2)':'var(--surface)'} stroke={v.pretrained?'var(--viz-2)':'var(--viz-1)'} strokeWidth="1.5"/>)}</svg>
   <div>Horizontal: ε de 0 a 16. Vertical ampliada: exactitud de 0,8 a 0,9. Línea discontinua con círculos huecos: sin preentrenamiento; línea continua con círculos llenos: con preentrenamiento. Las diferencias son menores de un punto porcentual. La cuenta usa RDP de órdenes enteros y muestreo Poisson.</div>
   <div>Generador de ruido reproducible de NumPy para docencia: no es un generador criptográfico ni una implementación para publicar datos sensibles.</div></div>
 </Widget>;
}


export default function UtilityFrontier({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <UtilityFrontierEnglish /> : <UtilityFrontierSpanish />;
}
