import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Procesa puntuaciones fijas en bloques y muestra la suma y salida online. */
export default function OnlineSoftmax({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [block,setBlock] = useState(1);
  const scores = [2,-1,4,0,-2,3], values = [0,1,2,3,4,5];
  let m=-Infinity, sum=0, out=0;
  for (let i=0;i<block*2;i+=2) {
    const next=Math.max(m,scores[i],scores[i+1]);
    const alpha=Number.isFinite(m)?Math.exp(m-next):0;
    out=alpha*out+Math.exp(scores[i]-next)*values[i]+Math.exp(scores[i+1]-next)*values[i+1];
    sum=alpha*sum+Math.exp(scores[i]-next)+Math.exp(scores[i+1]-next);
    m=next;
  }
  return <Widget locale={locale} hint={tr("Avanza de dos en dos: cuando crece el máximo, se reescala la contribución anterior.", "Advance two at a time: when the maximum increases, the previous contribution is rescaled.")} onReset={() => setBlock(1)}
    controls={<Slider label={tr("Bloques procesados", "Blocks processed")} value={block} min={1} max={3} step={1} onChange={setBlock} />}
    readouts={<><Readout label={tr("Máximo corriente", "Running maximum")} value={num(m,2)} /><Readout label={tr("Suma normalizadora", "Normalizing sum")} value={num(sum,3)} /><Readout label={tr("Salida ponderada", "Weighted output")} value={num(out/sum,3)} emphasis /></>}>
    <BarChart data={scores.slice(0,block*2).map((s,i)=>({label:String(i+1),value:s}))} y={{label:tr("Puntuación", "Score")}} height={250} />
  </Widget>;
}
