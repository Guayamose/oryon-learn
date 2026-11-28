import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, Callout, num } from '@/widgets/kit';
export default function ZeroOneVariance({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [eta,setEta]=useState(.8), [q,setQ]=useState(.3);
  const main=q>=.5?1:0, bayes=eta>=.5?1:0, noise=Math.min(eta,1-eta), variance=Math.min(q,1-q), bias=Number(main!==bayes);
  const risk=eta*(1-q)+(1-eta)*q;
  return <Widget locale={locale} onReset={()=>{setEta(.8);setQ(.3);}} hint={tr("q es la proporción de muestras de entrenamiento en las que se predice 1. En el empate elegimos 1.", "q is the proportion of training samples for which the prediction is 1. Ties are resolved in favor of 1.")}
    controls={<><Slider label={tr("Probabilidad η de etiqueta 1", "Probability η of label 1")} min={0} max={1} step={.05} value={eta} onChange={setEta} format={v=>num(v,2)}/><Slider label={tr("Probabilidad q de predecir 1", "Probability q of predicting 1")} min={0} max={1} step={.05} value={q} onChange={setQ} format={v=>num(v,2)}/></>}
    readouts={<><Readout label={tr("Predicción principal / Bayes", "Main prediction / Bayes")} value={`${main} / ${bayes}`}/><Readout label={tr("Ruido N", "Noise N")} value={num(noise,2)}/><Readout label={tr("Sesgo B (desacuerdo)", "Bias B (disagreement)")} value={String(bias)}/><Readout label={tr("Varianza V (desacuerdo)", "Variance V (disagreement)")} value={num(variance,2)}/><Readout label={tr("Error esperado", "Expected error")} value={num(risk,3)} emphasis/></>}>
    <div style={{maxWidth:500,padding:'12px 0'}}><div style={{display:'flex',height:48,borderRadius:6,overflow:'hidden'}}><div style={{width:`${100*(1-q)}%`,background:'var(--viz-1)'}}/><div style={{width:`${100*q}%`,background:'var(--viz-2)'}}/></div><p>{tr("Predice 0: ", "Predicts 0: ")}{num(1-q,2)}{tr("; predice 1: ", "; predicts 1: ")}{num(q,2)}</p><Callout tone="info">{bias?tr("La predicción principal discrepa de Bayes: aumentar la variación hacia Bayes puede reducir el error.", "The main prediction differs from Bayes: increasing variation toward Bayes can reduce the error."):tr("La predicción principal coincide con Bayes: alejar predicciones de ella aumenta o conserva el error.", "The main prediction matches Bayes: moving predictions away from it increases or preserves the error.")}</Callout></div>
  </Widget>;
}
