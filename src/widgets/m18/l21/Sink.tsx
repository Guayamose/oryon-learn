import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {extension} from './measured';

export default function Sink(){
 const [index,setIndex]=useState(0),[fine,setFine]=useState(false);
 if(!extension || !extension.rows.length || !extension.streaming.length)return <p>El experimento aún no está disponible.</p>;
 const data=extension,row=data.rows[Math.min(index,data.rows.length-1)],matrix=(fine?row.after:row.before).attention;
 const sink=data.streaming.find(x=>x.keep_sink),window=data.streaming.find(x=>!x.keep_sink);
 return <Widget layout="bottom" hint="La figura muestra la cabeza 1 de la primera capa, filas muestreadas y las primeras 32 claves. La intensidad usa √peso; el valor exacto aparece al señalar. El modelo pequeño puede no desarrollar un sumidero; la comparación de caché usa RoPE base." onReset={()=>{setIndex(0);setFine(false);}}
 controls={<><Slider label="Método y escala" min={0} max={Math.max(1,data.rows.length-1)} step={1} value={index} onChange={setIndex}/><label><input type="checkbox" checked={fine} onChange={e=>setFine(e.target.checked)}/> Después de afinar</label></>}
 readouts={<><Readout label="Método" value={`${row.method}, ${row.scale}×`}/><Readout label="PPL con token inicial" value={sink?num(sink.perplexity,3):'—'}/><Readout label="PPL ventana reciente" value={window?num(window.perplexity,3):'—'}/></>}>
 <p>Filas muestreadas ↓ · primeras 32 claves →</p><div style={{overflowX:'auto'}}><div role="img" aria-label="Mapa de pesos de atención medidos" style={{display:'grid',gridTemplateColumns:'repeat(32, 10px)',width:'max-content',gap:1}}>{matrix.flatMap((a,i)=>a.map((p,j)=><span key={`${i}-${j}`} title={`fila ${i}, clave ${j}: ${p.toFixed(4)}`} style={{width:10,height:10,background:`color-mix(in srgb, var(--viz-1) ${r2(100*Math.sqrt(p))}%, var(--surface-2))`}}/>))}</div></div>
 </Widget>;
}
