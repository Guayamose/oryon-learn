import {useState} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Slider,Select,Toggle,Readout,fmt} from '@/widgets/kit';
import data from './gpt2-results.json';

/** Patrones y ablaciones medidos en GPT-2 sobre dos fragmentos de validación. */
export default function HeadGallery({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [ex,setEx]=useState('0'),[layer,setLayer]=useState(0),[head,setHead]=useState(0),[query,setQuery]=useState(0),[key,setKey]=useState(0),[ablated,setAblated]=useState(false);
 const sample=data.examples[Number(ex)],weights=sample.weights[layer][head],delta=sample.delta_loss[layer][head],p=weights[query][key];
 return <Widget
   hint={en ? 'Select a cell by its indices and compare the baseline and ablated losses. The displayed weights come from the intact model.' : 'Selecciona una celda por sus índices y compara la pérdida base con la ablación. Los pesos dibujados son del modelo intacto.'}
   onReset={()=>{setEx('0');setLayer(0);setHead(0);setQuery(0);setKey(0);setAblated(false)}}
   controls={<>
     <Select label={en ? 'Text fragment' : 'Fragmento'} value={ex} onChange={setEx} options={[
       {value:'0',label:en ? 'Validation 1' : 'Validación 1'},
       {value:'1',label:en ? 'Validation 2' : 'Validación 2'},
     ]} />
     <Slider label={en ? 'Layer' : 'Capa'} value={layer+1} min={1} max={12} step={1} onChange={v=>setLayer(v-1)} />
     <Slider label={en ? 'Head' : 'Cabeza'} value={head+1} min={1} max={12} step={1} onChange={v=>setHead(v-1)} />
     <Slider label={en ? 'Query' : 'Consulta'} value={query+1} min={1} max={16} step={1} onChange={v=>setQuery(v-1)} />
     <Slider label={en ? 'Key' : 'Clave'} value={key+1} min={1} max={16} step={1} onChange={v=>setKey(v-1)} />
     <Toggle label={en ? 'Use ablated loss' : 'Ablacionar para la pérdida'} checked={ablated} onChange={setAblated} />
   </>}
   readouts={<>
     <Readout label={en ? 'Cell weight' : 'Peso de la celda'} value={fmt(p,4)} />
     <Readout label={en ? 'Next-token loss' : 'Pérdida de siguiente token'} value={fmt(sample.base_loss+(ablated?delta:0),4)} emphasis />
     <Readout label={en ? 'Change from ablation' : 'Cambio por ablación'} value={ablated ? fmt(delta,4) : en ? 'no ablation' : 'sin ablación'} />
   </>}>
 <div style={{padding:'.5rem',fontSize:'.78rem',color:'var(--ink-2)'}}>
   {en ? 'Rows: queries. Columns: keys. Selected cell:' : 'Filas: consultas. Columnas: claves. Celda seleccionada:'} {query+1} → {key+1}.
 </div>
 <div style={{display:'grid',gridTemplateColumns:'repeat(16,minmax(0,1fr))',gap:1,padding:'.5rem'}}>
   {weights.flatMap((row,i)=>row.map((v,j)=>{
     const label = en ? `query ${i+1}, key ${j+1}: ${fmt(v,4)}` : `consulta ${i+1}, clave ${j+1}: ${fmt(v,4)}`;
     return <div key={`${i}-${j}`} title={label} aria-label={label}
       style={{aspectRatio:'1',outline:i===query&&j===key?'2px solid var(--ink)':'none',background:`color-mix(in srgb, var(--viz-1) ${Math.round(v*85)}%, var(--viz-surface))`}} />;
   }))}
 </div>
 <div style={{padding:'.5rem',fontSize:'.76rem',color:'var(--ink-2)',lineHeight:1.6,overflowWrap:'anywhere'}}>{sample.tokens.map((token,i)=><span key={i} style={{marginRight:'.45rem'}}>{i+1}: {token.replace(/ /g,'␠')}</span>)}</div>
 </Widget>;
}
