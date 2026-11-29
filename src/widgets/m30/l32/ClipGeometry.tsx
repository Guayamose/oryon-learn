import ClipGeometryEnglish from './ClipGeometry.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const gs=[[3,0],[0,2],[-1,-1]];const colors=['#2879c4','#df572c','#358953'];
/** Recorte por ejemplo de tres gradientes sintéticos explícitos. */
function ClipGeometrySpanish(){
 const [C,setC]=useState(1),[sigma,setSigma]=useState(1);
 const clipped=gs.map(g=>{const norm=Math.hypot(...g),s=norm===0?1:Math.min(1,C/norm);return g.map(x=>x*s)});
 const avg=(xs:number[][])=>xs[0].map((_,j)=>xs.reduce((a,g)=>a+g[j],0)/xs.length);
 const orig=avg(gs),cut=avg(clipped),bias=Math.hypot(orig[0]-cut[0],orig[1]-cut[1]);
 return <Widget layout="bottom" hint="El ruido no se muestrea en la figura: se muestra su desviación por coordenada tras dividir por tres." onReset={()=>{setC(1);setSigma(1);}}
  controls={<><Slider label="Umbral C" value={C} min={.1} max={3} step={.1} onChange={setC}/><Slider label="Multiplicador σ" value={sigma} min={0} max={3} step={.1} onChange={setSigma}/></>}
  readouts={<><Readout label="Diferencia entre medias" value={num(bias,3)}/><Readout label="Desviación del ruido por coordenada" value={num(sigma*C/3,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'1rem',alignItems:'center'}}>
   <svg viewBox="0 0 240 240" role="img" aria-label="Gradientes, medias y escala de ruido" style={{width:'100%',maxWidth:'260px'}}><circle cx="120" cy="120" r={r2(30*C)} fill="none" stroke="var(--ink-2)" strokeDasharray="4 3"/>{gs.map((g,i)=><g key={i}><line x1="120" y1="120" x2={r2(120+30*g[0])} y2={r2(120-30*g[1])} stroke={colors[i]} strokeWidth="2" strokeDasharray="3 3"/><line x1="120" y1="120" x2={r2(120+30*clipped[i][0])} y2={r2(120-30*clipped[i][1])} stroke={colors[i]} strokeWidth="5"/><text x={r2(120+30*g[0]+4)} y={r2(120-30*g[1]-4)} fill="var(--ink)" fontSize="12">{i+1}</text></g>)}<circle cx={r2(120+30*cut[0])} cy={r2(120-30*cut[1])} r={r2(10*sigma*C)} fill="none" stroke="var(--viz-5)" strokeDasharray="2 2"/><line x1="120" y1="120" x2={r2(120+30*orig[0])} y2={r2(120-30*orig[1])} stroke="var(--ink)" strokeWidth="3"/><line x1="120" y1="120" x2={r2(120+30*cut[0])} y2={r2(120-30*cut[1])} stroke="var(--viz-5)" strokeWidth="3"/></svg>
   <div>Trazo discontinuo: gradiente original. Trazo grueso: recortado. La circunferencia gris marca C; la línea del color del texto muestra la media original y la magenta la media recortada. El círculo magenta tiene radio σC/3, una escala por coordenada, y no muestra una muestra aleatoria ni toda la región de ruido. Tres ejemplos y denominador fijo.</div>
  </div>
 </Widget>;
}


export default function ClipGeometry({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ClipGeometryEnglish /> : <ClipGeometrySpanish />;
}
