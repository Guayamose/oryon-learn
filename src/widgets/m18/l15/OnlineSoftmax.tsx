import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Procesa puntuaciones fijas en bloques y muestra la suma y salida online. */
export default function OnlineSoftmax() {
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
  return <Widget hint="Avanza de dos en dos: cuando crece el máximo, se reescala la contribución anterior." onReset={() => setBlock(1)}
    controls={<Slider label="Bloques procesados" value={block} min={1} max={3} step={1} onChange={setBlock} />}
    readouts={<><Readout label="Máximo corriente" value={num(m,2)} /><Readout label="Suma normalizadora" value={num(sum,3)} /><Readout label="Salida ponderada" value={num(out/sum,3)} emphasis /></>}>
    <BarChart data={scores.slice(0,block*2).map((s,i)=>({label:String(i+1),value:s}))} y={{label:'Puntuación'}} height={250} />
  </Widget>;
}
