import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';
function randoms(seed: number) { let x=seed >>> 0; return () => {x=(1664525*x+1013904223)>>>0;return x/4294967296;}; }
export default function CaptureRecapture({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [a,setA]=useState(0.5),[b,setB]=useState(0.4),[dep,setDep]=useState(0),[seed,setSeed]=useState(31);
 const rng=randoms(seed); let n1=0,n2=0,m=0;
 for(let i=0;i<200;i++){const u=rng(),v=rng(),mix=rng(), common=rng();const A=(mix<Math.abs(dep)?common:u)<a;const B=(mix<Math.abs(dep)?(dep>=0?common:1-common):v)<b;n1+=+A;n2+=+B;m+=+(A&&B);}
 const union=n1+n2-m, lp=m ? n1*n2/m : null, chap=(n1+1)*(n2+1)/(m+1)-1;
 const variance=(n1+1)*(n2+1)*(n1-m)*(n2-m)/((m+1)**2*(m+2));const sd=Math.sqrt(variance);
 return <Widget locale={locale} layout="bottom" hint={tr("Universo simulado conocido de 200 trabajos; la mezcla cambia la dependencia, no es una correlación de Pearson.")} onReset={()=>{setA(.5);setB(.4);setDep(0);setSeed(31);}}
 controls={<><Slider label={tr("Probabilidad de hallazgo A")} value={a} min={.1} max={.9} step={.05} onChange={setA}/><Slider label={tr("Probabilidad de hallazgo B")} value={b} min={.1} max={.9} step={.05} onChange={setB}/><Slider label={tr("Fuerza de dependencia")} value={dep} min={-1} max={1} step={.1} onChange={setDep}/><Slider label={tr("Semilla")} value={seed} min={1} max={100} step={1} onChange={setSeed}/></>}
 readouts={<><Readout label={tr("A / B / comunes")} value={`${n1} / ${n2} / ${m}`}/><Readout label={tr("Encontrados únicos")} value={String(union)}/><Readout label="Lincoln–Petersen" value={lp===null?tr("indefinido"):lp.toFixed(1)}/><Readout label="Chapman" value={chap.toFixed(1)}/></>}>
 <p>{""}{tr("El total real de esta simulación es 200.")}{" "}{m===0 || chap+1.96*sd<union ? tr("Intervalo normal no informativo con estos conteos.") : `${en ? "Approximate Chapman normal interval: [" : "Intervalo normal aproximado de Chapman: ["}${Math.max(union,chap-1.96*sd).toFixed(1)}, ${(chap+1.96*sd).toFixed(1)}${en ? "], with the lower bound limited to the observed count." : "], con límite inferior restringido a los observados."}`} {" "}{tr("Puede tener cobertura deficiente, especialmente con poco solapamiento.")}{""}</p>
 <p>{""}{tr("La dependencia positiva tiende a aumentar el solapamiento y puede hacer subestimar el total; la negativa puede producir el sesgo contrario. La dirección no es una garantía para cada muestra.")}{""}</p>
 </Widget>;
}
