import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
/** Composición básica y dispersión de una media de Laplace independiente. */
export default function Budget({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [eps,setEps]=useState(.5),[k,setK]=useState(10);
 const b=1/eps,std=Math.SQRT2*b/Math.sqrt(k);
 return <Widget locale={locale} layout="bottom" hint={en ? "Each new response spends privacy budget. The mean uses k independent noise draws with sensitivity 1." : "Cada respuesta nueva consume presupuesto; la media usa k ruidos independientes con sensibilidad 1."} onReset={()=>{setEps(.5);setK(10);}}
  controls={<><Slider label={en ? "ε per query" : "ε por consulta"} value={eps} min={.1} max={2} step={.1} onChange={setEps}/><Slider label={en ? "Independent queries" : "Consultas independientes"} value={k} min={1} max={100} step={1} onChange={setK}/></>}
  readouts={<><Readout label={en ? "Basic composition ε" : "ε de composición básica"} value={num(k*eps,2)}/><Readout label={en ? "Standard deviation of the mean noise" : "Desviación de la media del ruido"} value={num(std,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>{en ? "For a fixed count with sensitivity 1, each query adds Laplace noise with scale 1/ε. The mean of k independent noise draws has standard deviation √2/(ε√k)." : "Para un conteo fijo de sensibilidad 1, cada consulta suma ruido Laplace de escala 1/ε. La media de k ruidos independientes tiene desviación √2/(ε√k)."}</div><div>{en ? "Composition adds up to kε for the k releases. Publishing just their mean is still post-processing of that sequence and inherits this potentially loose bound." : "La composición suma kε para las k liberaciones; publicar solo su media sigue siendo postprocesado de esa secuencia y hereda esta cota, que puede no ser ajustada."}</div></div>
 </Widget>;
}
