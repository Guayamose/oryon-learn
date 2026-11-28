import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, r2 } from '@/widgets/kit';

/** Clasifica intervalos según un margen de relevancia fijado antes del estudio. */
export default function Rope({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [center,setCenter]=useState(.02),[half,setHalf]=useState(.012),[margin,setMargin]=useState(.01);
 const lo=center-half,hi=center+half;
 const verdict=lo>margin?tr("mejora relevante"):hi < -margin?tr("empeoramiento relevante"):lo>=-margin&&hi<=margin?tr("equivalencia práctica"):tr("no concluyente para relevancia");
 const x=(v:number)=>r2(210+v*1500);
 return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("Centro de la diferencia B−A")} min={-.08} max={.08} step={.002} value={center} onChange={setCenter}/><Slider label={tr("Semiancho del intervalo")} min={.002} max={.04} step={.002} value={half} onChange={setHalf}/><Slider label={tr("Margen de equivalencia")} min={.002} max={.04} step={.002} value={margin} onChange={setMargin}/></>} readouts={<><Readout label={tr("Intervalo")} value={`${lo.toFixed(3)}${en ? " to " : " a "}${hi.toFixed(3)}`}/><Readout label={tr("Conclusión")} value={verdict}/></>} onReset={()=>{setCenter(.02);setHalf(.012);setMargin(.01)}} hint={tr("La clasificación usa el intervalo y un margen definido antes de ver los datos.")}>
 <svg viewBox="0 0 420 120" role="img" aria-label={tr("Intervalo de diferencia y región de equivalencia")} style={{width:'100%',maxWidth:600}}><rect x={x(-margin)} y="20" width={r2(x(margin)-x(-margin))} height="65" fill="var(--viz-3)" opacity=".2"/><line x1="30" x2="390" y1="85" y2="85" stroke="currentColor"/><line x1={x(0)} x2={x(0)} y1="18" y2="90" stroke="var(--ink-2)" strokeDasharray="4 4"/><line x1={x(lo)} x2={x(hi)} y1="52" y2="52" stroke="var(--viz-1)" strokeWidth="5"/><circle cx={x(center)} cy="52" r="5" fill="var(--viz-1)"/><text x="210" y="110" textAnchor="middle" fill="currentColor" fontSize="12">{""}{tr("0 en la línea discontinua; franja = ROPE")}{""}</text></svg></Widget>;
}
