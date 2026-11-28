import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, r2 } from '@/widgets/kit';

/** Aproximación normal de la diferencia detectable para muestras pareadas o independientes. */
export default function Detectable({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [p,setP]=useState(.8), [rho,setRho]=useState(.3), [power,setPower]=useState('0.8'), [n,setN]=useState(2000);
  const z=power==='0.8'?.841621:1.281552;
  const d=(k:number,r:number)=>(1.959964+z)*Math.sqrt(2*p*(1-p)*(1-r)/k);
  const x=(k:number)=>50+(k-100)*350/9900;
  const y=(v:number)=>190-v*680;
  return <Widget locale={locale} layout="bottom" controls={<>
    <Slider label={tr("Precisión base")} value={p} min={.5} max={.95} step={.01} onChange={setP}/>
    <Slider label={tr("Correlación de aciertos")} value={rho} min={0} max={.9} step={.05} onChange={setRho}/>
    <Slider label={tr("Ítems por modelo")} value={n} min={100} max={10000} step={100} onChange={setN}/>
    <label>{""}{tr("Potencia")}{" "}<select value={power} onChange={e=>setPower(e.target.value)}><option value="0.8">80 %</option><option value="0.9">90 %</option></select></label>
  </>} readouts={<><Readout label={tr("MDD pareada aproximada")} value={`${(100*d(n,rho)).toFixed(2)}${en ? " points" : " puntos"}`}/><Readout label={tr("MDD independiente aproximada")} value={`${(100*d(n,0)).toFixed(2)}${en ? " points" : " puntos"}`}/></>}
    onReset={()=>{setP(.8);setRho(.3);setN(2000);setPower('0.8')}} hint={tr("Aproximación normal bilateral, α=0.05, varianzas iguales alrededor de p; la correlación es entre aciertos del mismo ítem.")}>
    <svg viewBox="0 0 430 240" role="img" aria-label={tr("Diferencia detectable frente al número de ítems para comparación pareada e independiente")} style={{width:'100%',maxWidth:600}}>
      <line x1="50" y1="190" x2="400" y2="190" stroke="currentColor"/><line x1="50" y1="20" x2="50" y2="190" stroke="currentColor"/>
      {[0,.1,.2].map(v=><g key={v}><line x1="46" x2="400" y1={y(v)} y2={y(v)} stroke="var(--viz-grid)"/><text x="40" y={y(v)+4} textAnchor="end" fill="currentColor" fontSize="12">{v.toFixed(1)}</text></g>)}
      {[0,rho].map((r,j)=><polyline key={j} fill="none" stroke={j?'var(--viz-2)':'var(--viz-1)'} strokeWidth="3" points={Array.from({length:100},(_,i)=>{const k=100+i*100;return `${r2(x(k))},${r2(y(d(k,r)))}`}).join(' ')}/>)}
      <line x1={r2(x(n))} x2={r2(x(n))} y1="20" y2="190" stroke="var(--ink-2)" strokeDasharray="4 4"/>
      <text x="70" y="16" fill="currentColor" fontSize="12">{""}{tr("Independiente azul · pareado naranja")}{""}</text><text x="145" y="222" fill="currentColor" fontSize="12">{""}{tr("Ítems: 100 a 10 000")}{""}</text><text x="2" y="35" fill="currentColor" fontSize="12">MDD</text>
    </svg><p>{""}{tr("La línea discontinua indica el tamaño elegido. La curva es una aproximación local, no una garantía para cada muestra.")}{""}</p>
  </Widget>;
}
