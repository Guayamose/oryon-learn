import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';

export default function Outcome({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [original,setOriginal]=useState(.65),[replica,setReplica]=useState(.4),[se,setSe]=useState(.12),[margin,setMargin]=useState(.2);
 const d=replica-original, half=1.645*Math.sqrt(.12**2+se**2), x=(v:number)=>28+(v+.6)*160;
 const equivalent=d-half>-margin&&d+half<margin;
 const significant=replica-1.96*se>0;
 const telescope=replica+1.645*se<.493;
 return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("Efecto original")} min={0} max={1} step={.01} value={original} onChange={setOriginal}/><Slider label={tr("Efecto replicado")} min={0} max={1} step={.01} value={replica} onChange={setReplica}/><Slider label={tr("Error estándar de la réplica")} min={.03} max={.3} step={.01} value={se} onChange={setSe}/><Slider label={tr("Margen de equivalencia")} min={.05} max={.5} step={.01} value={margin} onChange={setMargin}/></>} readouts={<><Readout label={tr("Equivalencia con el original")} value={equivalent?tr("Sí (IC 90 % dentro del margen)"):tr("No demostrada")}/><Readout label={tr("Dirección y significación")} value={significant?tr("Positiva y significativa"):tr("Sin evidencia positiva bilateral")}/><Readout label={tr("Telescopio pequeño")} value={telescope?tr("Compatible con efecto menor que d33"):tr("No se demuestra efecto menor")}/></>} onReset={()=>{setOriginal(.65);setReplica(.4);setSe(.12);setMargin(.2)}} hint={tr("Ejemplo normal con estudios independientes y error estándar original 0,12. La equivalencia usa el intervalo del contraste, no el solape visual de intervalos individuales.")}>
 <svg viewBox="0 0 410 145" style={{width:'100%'}} role="img" aria-label={tr("Intervalos individuales, margen alrededor del original y umbral d33")}><rect x={x(original-margin)} y="15" width={2*margin*160} height="80" fill="var(--viz-3)" opacity=".12"/><line x1={x(0)} x2={x(1)} y1="111" y2="111" stroke="currentColor"/><line x1={x(.493)} x2={x(.493)} y1="12" y2="111" stroke="var(--viz-3)" strokeDasharray="4 4"/><line x1={x(original-1.96*.12)} x2={x(original+1.96*.12)} y1="36" y2="36" stroke="var(--viz-1)" strokeWidth="4"/><circle cx={x(original)} cy="36" r="5" fill="var(--viz-1)"/><line x1={x(replica-1.96*se)} x2={x(replica+1.96*se)} y1="78" y2="78" stroke="var(--viz-2)" strokeWidth="4"/><circle cx={x(replica)} cy="78" r="5" fill="var(--viz-2)"/><text x="10" y="40" fill="currentColor" fontSize="12">{""}{tr("Original")}{""}</text><text x="10" y="82" fill="currentColor" fontSize="12">{""}{tr("Réplica")}{""}</text><text x="200" y="137" textAnchor="middle" fill="currentColor" fontSize="12">{""}{tr("Efecto; línea discontinua: d33 = 0,493")}{""}</text></svg>
 <p>{""}{tr("La franja marca el margen alrededor de la estimación original y las barras son IC individuales del 95 %. Para equivalencia se calcula el IC del 90 % de la diferencia: [")}{""}{(d-half).toFixed(2)}, {(d+half).toFixed(2)}{""}{tr("]. Los tres criterios contestan preguntas distintas.")}{""}</p></Widget>;
}
