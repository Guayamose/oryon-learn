import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Toggle, BarChart, Readout, num } from '@/widgets/kit';

/** Un flujo de juguete suma escrituras deterministas y muestra la lectura de salida. */
export default function ResidualBus({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [depth,setDepth]=useState(3);const [attention,setAttention]=useState(true);const [mlp,setMlp]=useState(true);
  let x=[0.6,-0.4,0.2,0.1];
  for(let i=0;i<depth;i++){
    const a=[x[1],x[2],x[3],x[0]].map(v=>0.25*v);
    if(attention)x=x.map((v,j)=>v+a[j]);
    if(mlp)x=x.map((v,j)=>v+0.2*Math.tanh(v+(j-1.5)*0.2));
  }
  const logit=x[0]-x[1]+0.5*x[2];
  return <Widget locale={locale} hint={tr("Avanza por los bloques y desactiva una rama; la lectura usa un modelo explícito de juguete.", "Advance through the blocks and disable a branch; the readout uses an explicit toy model.")} onReset={()=>{setDepth(3);setAttention(true);setMlp(true);}}
    controls={<><Slider label={tr("Bloques aplicados", "Blocks applied")} min={0} max={6} step={1} value={depth} onChange={setDepth}/><Toggle label={tr("Escritura de atención", "Attention write")} checked={attention} onChange={setAttention}/><Toggle label={tr("Escritura del MLP", "MLP write")} checked={mlp} onChange={setMlp}/></>}
    readouts={<><Readout label={tr("Logit de lectura", "Readout logit")} value={num(logit,3)}/><Readout label={tr("Predicción de dos clases", "Two-class prediction")} value={logit>=0?'A':'B'}/></>}>
    <BarChart data={x.map((value,i)=>({label:`x${i+1}`,value}))} y={{label:tr("Componente", "Component")}} height={260}/>
  </Widget>;
}
