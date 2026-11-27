import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, r2 } from '@/widgets/kit';

/** Las tres máscaras de un encoder-decoder, con longitudes distintas y relleno de origen. */
export default function AttentionFlow(){
  const [kind,setKind]=useState<'enc'|'self'|'cross'>('cross');const [src,setSrc]=useState(8);const [dst,setDst]=useState(6);const [pad,setPad]=useState(1);
  const rows=kind==='enc'?src:dst,cols=kind==='self'?dst:src;
  const allowed=(i:number,j:number)=>kind==='enc'?j<src-pad:kind==='self'?j<=i:j<src-pad;
  return <Widget layout="bottom" hint="Elige una atención, cambia las longitudes y añade relleno en origen. Una celda azul significa clave permitida." onReset={()=>{setKind('cross');setSrc(8);setDst(6);setPad(1);}}
    controls={<><Segmented label="Atención" value={kind} onChange={setKind} options={[{value:'enc',label:'Encoder'},{value:'self',label:'Decoder causal'},{value:'cross',label:'Cruzada'}]}/><Slider label="Longitud fuente" min={4} max={12} step={1} value={src} onChange={v=>{setSrc(v);setPad(Math.min(pad,v-1));}}/><Slider label="Longitud destino" min={2} max={12} step={1} value={dst} onChange={setDst}/><Slider label="Claves de relleno en fuente" min={0} max={src-1} step={1} value={pad} onChange={setPad}/></>}
    readouts={<><Readout label="Forma de la matriz" value={`${rows} × ${cols}`}/><Readout label="Consultas" value={kind==='enc'?'Encoder':'Decoder'}/><Readout label="Claves y valores" value={kind==='self'?'Decoder':'Encoder'}/></>}>
    <div style={{maxWidth:'32rem',margin:'0 auto',padding:'0.5rem'}}><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:'0.85rem'}}>Columnas: claves</div><div aria-label="Matriz de posiciones permitidas" style={{display:'grid',gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`,gap:2,marginTop:8}}>{Array.from({length:rows*cols},(_,idx)=>{const i=Math.floor(idx/cols),j=idx%cols,on=allowed(i,j);return <span key={idx} title={`consulta ${i}, clave ${j}: ${on?'permitida':'excluida'}`} style={{aspectRatio:'1',background:on?'var(--viz-1)':'var(--surface-3)',opacity:r2(on?0.75:0.55)}}/>;})}</div><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:'0.85rem',marginTop:8}}>Filas: consultas</div></div>
  </Widget>;
}
