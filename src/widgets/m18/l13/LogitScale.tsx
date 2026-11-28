import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num } from '@/widgets/kit';

/** Examina la entropía de una fila con normas de consulta y controles de logits. */
export default function LogitScale({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [norm,setNorm] = useState(4);
  const [qknorm,setQknorm] = useState(false);
  const [cap,setCap] = useState(false);
  // q=(norm,0), tres claves unitarias con primeras coordenadas 1, 0.5 y -0.5.
  const logits=[1,0.5,-0.5].map(c => (qknorm?1:norm)*c/Math.sqrt(2)).map(z=>cap?1.5*Math.tanh(z/1.5):z);
  const max=Math.max(...logits), exp=logits.map(z=>Math.exp(z-max)), sum=exp.reduce((a,b)=>a+b,0);
  const probabilities=exp.map(x=>x/sum);
  const entropy=-probabilities.reduce((a,p)=>a+p*Math.log(p),0);
  return <Widget locale={locale} hint={tr("Aumenta la norma y activa cada control. Es una fila algebraica, no una curva de entrenamiento.", "Increase the norm and enable each control. This is an algebraic row, not a training curve.")} onReset={() => {setNorm(4);setQknorm(false);setCap(false);}}
    controls={<><Slider label={tr("Norma de la consulta", "Query norm")} value={norm} min={0.2} max={10} step={0.2} onChange={setNorm} /><Toggle label={tr("Normalizar Q y K", "Normalize Q and K")} checked={qknorm} onChange={setQknorm} /><Toggle label="Soft-capping, c = 1.5" checked={cap} onChange={setCap} /></>}
    readouts={<><Readout label={tr("Entropía de la fila", "Row entropy")} value={num(entropy,3)} /><Readout label={tr("Probabilidad máxima", "Maximum probability")} value={num(Math.max(...probabilities),3)} emphasis /></>}>
    <BarChart data={probabilities.map((p,i)=>({label:`${tr("Clave", "Key")} ${i+1}`,value:p}))} y={{label:tr("Probabilidad", "Probability"),domain:[0,1]}} height={240} />
  </Widget>;
}
