import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';

/** Compara matrices posicionales calculadas por cuatro modelos explícitos. */
export default function RelativeComparator({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [length,setLength]=useState(12);
  const [slope,setSlope]=useState(0.25);
  const train=8;
  const bucket=(distance:number)=>distance<4?distance:Math.min(7,4+Math.floor(Math.log(distance/4)/Math.log(16/4)*4));
  const methods=[
    {name:en ? "Illustrative absolute table" : "Tabla absoluta ilustrativa",value:(i:number,j:number)=>i<train&&j<train?Math.cos(i*0.7)*Math.cos(j*0.7):0},
    {name:en ? "Buckets (example)" : "Cubetas (ejemplo)",value:(i:number,j:number)=>-bucket(Math.abs(i-j))/7},
    {name:'ALiBi',value:(i:number,j:number)=>-slope*Math.abs(i-j)},
    {name:'RoPE (q = k)',value:(i:number,j:number)=>(Math.cos(i-j)+Math.cos((i-j)*0.1))/2},
  ];
  return <Widget layout="bottom" hint={en ? "Extend the sequence beyond 8. The bucket values are chosen explicitly for this example." : "Extiende la longitud más allá de 8. Las cubetas son parámetros ilustrativos explícitos, no pesos entrenados."} onReset={()=>{setLength(12);setSlope(0.25);}}
    controls={<><Slider label={en ? "Length" : "Longitud"} min={4} max={20} step={1} value={length} onChange={setLength}/><Slider label={en ? "ALiBi slope" : "Pendiente de ALiBi"} min={0.05} max={0.5} step={0.05} value={slope} onChange={setSlope}/></>}
    readouts={<Readout label={en ? "Training length in this example" : "Longitud de entrenamiento del ejemplo"} value={String(train)}/> }>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:'1rem'}}>
      {methods.map(method=><div key={method.name} style={{minWidth:0}}><strong>{method.name}</strong><div aria-label={method.name} style={{display:'grid',gridTemplateColumns:`repeat(${length},minmax(0,1fr))`,marginTop:8,aspectRatio:'1',border:'1px solid var(--line)'}}>{Array.from({length:length*length},(_,idx)=>{const i=Math.floor(idx/length),j=idx%length,v=method.value(i,j);return <span key={idx} title={`${i}, ${j}: ${num(v,2)}`} style={{background:v>=0?'var(--viz-1)':'var(--viz-8)',opacity:r2(0.08+0.85*Math.min(1,Math.abs(v)))}}/>;})}</div></div>)}
    </div>
  </Widget>;
}
