import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,pct} from '@/widgets/kit';
/** Tasas poblacionales hipotéticas; no son datos de personas. */
export default function BaseRates({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [pA,setA]=useState(.2),[pB,setB]=useState(.6),[tA,setTA]=useState(.8),[tB,setTB]=useState(.8),[fA,setFA]=useState(.1),[fB,setFB]=useState(.1);
 const ppv=(p:number,t:number,f:number)=>p*t/(p*t+(1-p)*f);
 const pa=ppv(pA,tA,fA),pb=ppv(pB,tB,fB);
 return <Widget locale={locale} layout="bottom" hint={en ? "With different prevalences and nondegenerate rates, matching both error rates yields different PPVs." : "Con prevalencias distintas y tasas no degeneradas, igualar ambas tasas de error deja PPV diferentes."} onReset={()=>{setA(.2);setB(.6);setTA(.8);setTB(.8);setFA(.1);setFB(.1);}}
  controls={<><Slider label={en ? "Group A prevalence" : "Prevalencia grupo A"} value={pA} min={.05} max={.95} step={.05} onChange={setA}/><Slider label={en ? "Group B prevalence" : "Prevalencia grupo B"} value={pB} min={.05} max={.95} step={.05} onChange={setB}/><Slider label="TPR A" value={tA} min={.05} max={.95} step={.05} onChange={setTA}/><Slider label="TPR B" value={tB} min={.05} max={.95} step={.05} onChange={setTB}/><Slider label="FPR A" value={fA} min={.05} max={.95} step={.05} onChange={setFA}/><Slider label="FPR B" value={fB} min={.05} max={.95} step={.05} onChange={setFB}/></>}
  readouts={<><Readout label="PPV A / B" value={`${pct(pa)} / ${pct(pb)}`}/><Readout label={en ? "PPV difference A − B" : "Diferencia PPV A − B"} value={pct(pa-pb)}/><Readout label={en ? "FPR difference A − B" : "Diferencia FPR A − B"} value={pct(fA-fB)}/><Readout label={en ? "FNR difference A − B" : "Diferencia FNR A − B"} value={pct(tB-tA)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>{en ? "Using the hypothetical data, try matching predictive values by changing one error rate. Observe the remaining differences." : "Datos hipotéticos: prueba a igualar los valores predictivos cambiando una tasa de error y observa las diferencias restantes."}</div><div>{en ? "PPV = p × TPR / [p × TPR + (1−p) × FPR]. Equivalently, FPR = p/(1−p) × (1−PPV)/PPV × (1−FNR)." : "PPV = p × TPR / [p × TPR + (1−p) × FPR]. Equivalentemente, FPR = p/(1−p) × (1−PPV)/PPV × (1−FNR)."}</div><div>{en ? "The figure uses interior values and positive denominators. PPV parity applies to a decision threshold, while calibration applies across the score range." : "Se muestran valores interiores y denominadores positivos. La igualdad de PPV de una decisión no es lo mismo que calibración de toda una puntuación."}</div></div>
 </Widget>;
}
