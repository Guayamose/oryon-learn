import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, r2 } from '@/widgets/kit';

/** Las tres máscaras de un encoder-decoder, con longitudes distintas y relleno de origen. */
export default function AttentionFlow({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [kind,setKind]=useState<'enc'|'self'|'cross'>('cross');const [src,setSrc]=useState(8);const [dst,setDst]=useState(6);const [pad,setPad]=useState(1);
  const rows=kind==='enc'?src:dst,cols=kind==='self'?dst:src;
  const allowed=(i:number,j:number)=>kind==='enc'?j<src-pad:kind==='self'?j<=i:j<src-pad;
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una atención, cambia las longitudes y añade relleno en origen. Una celda azul significa clave permitida.", "Choose an attention type, change the lengths and add source padding. A blue cell means the key is allowed.")} onReset={()=>{setKind('cross');setSrc(8);setDst(6);setPad(1);}}
    controls={<><Segmented label={tr("Atención", "Attention")} value={kind} onChange={setKind} options={[{value:'enc',label:'Encoder'},{value:'self',label:'Decoder causal'},{value:'cross',label:tr("Cruzada", "Cross")}]}/><Slider label={tr("Longitud fuente", "Source length")} min={4} max={12} step={1} value={src} onChange={v=>{setSrc(v);setPad(Math.min(pad,v-1));}}/><Slider label={tr("Longitud destino", "Target length")} min={2} max={12} step={1} value={dst} onChange={setDst}/><Slider label={tr("Claves de relleno en fuente", "Padding keys in source")} min={0} max={src-1} step={1} value={pad} onChange={setPad}/></>}
    readouts={<><Readout label={tr("Forma de la matriz", "Matrix shape")} value={`${rows} × ${cols}`}/><Readout label={tr("Consultas", "Queries")} value={kind==='enc'?'Encoder':'Decoder'}/><Readout label={tr("Claves y valores", "Keys and values")} value={kind==='self'?'Decoder':'Encoder'}/></>}>
    <div style={{maxWidth:'32rem',margin:'0 auto',padding:'0.5rem'}}><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:'0.85rem'}}>{tr("Columnas: claves", "Columns: keys")}</div><div aria-label={tr("Matriz de posiciones permitidas", "Matrix of allowed positions")} style={{display:'grid',gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`,gap:2,marginTop:8}}>{Array.from({length:rows*cols},(_,idx)=>{const i=Math.floor(idx/cols),j=idx%cols,on=allowed(i,j);return <span key={idx} title={`${tr("consulta", "query")} ${i}, ${tr("clave", "key")} ${j}: ${on?tr("permitida", "allowed"):tr("excluida", "excluded")}`} style={{aspectRatio:'1',background:on?'var(--viz-1)':'var(--surface-3)',opacity:r2(on?0.75:0.55)}}/>;})}</div><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:'0.85rem',marginTop:8}}>{tr("Filas: consultas", "Rows: queries")}</div></div>
  </Widget>;
}
