import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {extension} from './measured';

export default function Sink({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [index,setIndex]=useState(0),[fine,setFine]=useState(false);
 if(!extension || !extension.rows.length || !extension.streaming.length)return <p>{tr("El experimento aún no está disponible.","The experiment is not yet available.")}</p>;
 const data=extension,row=data.rows[Math.min(index,data.rows.length-1)],matrix=(fine?row.after:row.before).attention;
 const sink=data.streaming.find(x=>x.keep_sink),window=data.streaming.find(x=>!x.keep_sink);
 return <Widget locale={locale} layout="bottom" hint={tr("La figura muestra la cabeza 1 de la primera capa, filas muestreadas y las primeras 32 claves. La intensidad usa √peso; el valor exacto aparece al señalar. El modelo pequeño puede no desarrollar un sumidero; la comparación de caché usa RoPE base.","The figure shows head 1 of the first layer, sampled rows and the first 32 keys. Intensity uses √weight; hover for the exact value. The small model may not develop a sink; the cache comparison uses base RoPE.")} onReset={()=>{setIndex(0);setFine(false);}}
 controls={<><Slider label={tr("Método y escala","Method and scale")} min={0} max={Math.max(1,data.rows.length-1)} step={1} value={index} onChange={setIndex}/><label><input type="checkbox" checked={fine} onChange={e=>setFine(e.target.checked)}/> {tr(" Después de afinar"," After fine-tuning")}</label></>}
 readouts={<><Readout label={tr("Método","Method")} value={`${row.method}, ${row.scale}×`}/><Readout label={tr("PPL con token inicial","PPL with initial token")} value={sink?num(sink.perplexity,3):'—'}/><Readout label={tr("PPL ventana reciente","PPL recent window")} value={window?num(window.perplexity,3):'—'}/></>}>
 <p>{tr("Filas muestreadas ↓ · primeras 32 claves →","Sampled rows ↓ · first 32 keys →")}</p><div style={{overflowX:'auto'}}><div role="img" aria-label={tr("Mapa de pesos de atención medidos","Measured attention weights heatmap")} style={{display:'grid',gridTemplateColumns:'repeat(32, 10px)',width:'max-content',gap:1}}>{matrix.flatMap((a,i)=>a.map((p,j)=><span key={`${i}-${j}`} title={`${tr("fila ","row ")}${i}${tr(", clave ",", key ")}${j}: ${p.toFixed(4)}`} style={{width:10,height:10,background:`color-mix(in srgb, var(--viz-1) ${r2(100*Math.sqrt(p))}%, var(--surface-2))`}}/>))}</div></div>
 </Widget>;
}
