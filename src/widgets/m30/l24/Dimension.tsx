import DimensionEnglish from './Dimension.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const ds=[10,100,1000,10000];
function DimensionSpanish(){
 const [i,setI]=useState(2),[eps,setEps]=useState(2),e=eps/100,w=.02,d=ds[i],gain=e*w*d;
 return <Widget hint="Cada coordenada tiene peso fijo 0.02 y perturbación máxima ε." onReset={()=>{setI(2);setEps(2)}} controls={<><Slider label="Dimensión (índice)" min={0} max={3} step={1} value={i} onChange={setI}/><Slider label="ε × 100" min={0} max={10} step={1} value={eps} onChange={setEps}/></>} readouts={<><Readout label="Dimensión" value={String(d)} emphasis/><Readout label="ε" value={num(e,2)}/><Readout label="||w||₁" value={num(w*d,2)}/><Readout label="Cambio máximo" value={num(gain,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Con pesos todos iguales a 0.02, la longitud de cada barra representa el cambio máximo en una escala fija.</p><svg viewBox="0 0 460 180" role="img" aria-label="Contribución acumulada de las coordenadas" style={{width:'100%',maxWidth:560}}>{ds.map((n,j)=>{const width=r2(340*n/ds[3]*e/.1);return <g key={n}><text x="2" y={34+j*35} fill="var(--ink)" fontSize="14">{n}</text><rect x="65" y={20+j*35} width={width} height="16" fill={i===j?'var(--viz-2)':'var(--viz-1)'}/><text x="450" y={34+j*35} textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(e*w*n,3)}</text></g>})}</svg><p style={{color:'var(--ink-2)'}}>Esta escala lineal supone pesos por coordenada constantes; si se normaliza la norma del vector de pesos, la dependencia puede ser distinta. ε pequeño por coordenada no garantiza imperceptibilidad semántica.</p></div></Widget>
}


export default function Dimension({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DimensionEnglish /> : <DimensionSpanish />;
}
