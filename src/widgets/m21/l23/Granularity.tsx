import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import weights from './weights.json';

/** Compara error y sobrecarga de escalas por grupos contiguos en una matriz real. */
export default function Granularity({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [group,setGroup]=useState(32),[mode,setMode]=useState<'tensor'|'canal'|'grupo'>('grupo'),[view,setView]=useState<'error'|'peso'>('error'), bits=4, flat=weights.flat(), qmax=7;
  const chunks:number[][]=mode==='tensor'?[flat]:mode==='canal'?weights:weights.flatMap(row=>Array.from({length:Math.ceil(row.length/group)},(_,i)=>row.slice(i*group,(i+1)*group)));
  const reconstructed:number[]=[],scales:number[]=[];
  for(const chunk of chunks){const scale=Math.max(...chunk.map(Math.abs))/qmax || 1; scales.push(scale); reconstructed.push(...chunk.map(x=>Math.round(x/scale)*scale));}
  const error=flat.map((x,i)=>Math.abs(x-reconstructed[i])), max=Math.max(...error), mse=error.reduce((s,e)=>s+e*e,0)/error.length;
  const maxWeight=Math.max(...flat.map(Math.abs));
  return <Widget locale={locale} hint={tr("Compara una escala por tensor, por fila o por grupo; cada escala cuesta 16 bits. Alterna el mapa de pesos y el de error.")} onReset={()=>{setGroup(32);setMode('grupo');setView('error');}}
    controls={<><Segmented label={tr("Granularidad")} value={mode} onChange={setMode} options={[{value:'tensor',label:'Tensor'},{value:'canal',label:tr("Canal")},{value:'grupo',label:tr("Grupo")}]}/>{mode==='grupo'&&<Slider label={tr("Tamaño de grupo")} value={group} min={8} max={128} step={8} onChange={setGroup}/>}<Segmented label={tr("Mapa")} value={view} onChange={setView} options={[{value:'error',label:'Error'},{value:'peso',label:tr("Peso")}]}/></>}
    readouts={<><Readout label={tr("Bits por peso")} value={num(bits+16*chunks.length/flat.length,3)}/><Readout label={tr("Escalas mínima / máxima")} value={`${num(Math.min(...scales),4)} / ${num(Math.max(...scales),4)}`}/><Readout label={tr("Error cuadrático medio")} value={num(mse,5)}/></>}>
    <div style={{padding:'1rem'}}><p>{view==='error'?tr("Error absoluto: más intensidad indica mayor error."):tr("Pesos: azul negativo, rojo positivo; intensidad proporcional al valor absoluto.")} {" "}{tr("Cuatro filas por 128 columnas; los grupos no cruzan filas.")}{""}</p><div style={{display:'grid',gridTemplateColumns:'repeat(128,minmax(0,1fr))',gap:0}}>{error.map((e,i)=><div key={i} title={`${view==='error'?'Error':tr("Peso")} ${num(view==='error'?e:flat[i],4)}`} style={{height:18,background:view==='error'?'var(--viz-1)':flat[i]<0?'var(--div-neg)':'var(--div-pos)',opacity:0.08+0.92*(view==='error'?(max?e/max:0):Math.abs(flat[i])/maxWeight)}}/>)}</div><p>{""}{tr("Las escalas son FP16 en la cuenta; el modelo utiliza 4 bits simétricos sin punto cero almacenado. Las últimas agrupaciones pueden ser más cortas.")}{""}</p></div>
  </Widget>;
}
