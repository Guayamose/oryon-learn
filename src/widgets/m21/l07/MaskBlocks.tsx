import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';

type Mode='causal'|'ventana'|'documentos'|'prefijo';
export default function MaskBlocks({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode]=useState<Mode>('causal'),[block,setBlock]=useState(4),[window,setWindow]=useState(4);
  const n=16, count=n/block;
  const allowed=(i:number,j:number)=>mode==='causal'?j<=i:mode==='ventana'?j<=i&&j>i-window:mode==='documentos'?Math.floor(i/8)===Math.floor(j/8)&&j<=i:j<4||j<=i;
  const cells=useMemo(()=>Array.from({length:count*count},(_,index)=>{const r=Math.floor(index/count),c=index%count;let n=0;for(let i=0;i<block;i++)for(let j=0;j<block;j++)if(allowed(r*block+i,c*block+j))n++;return n===0?'vacío':n===block*block?'completo':'parcial';}),[mode,block,window]);
  const empty=cells.filter(x=>x==='vacío').length, active=cells.length-empty;
  return <Widget layout="bottom" hint={en ? "Classify blocks using a 16 × 16 element mask." : "Clasifica bloques a partir de una máscara de 16 × 16 elementos."} onReset={()=>{setMode('causal');setBlock(4);setWindow(4);}}
    controls={<><Segmented label={en ? "Mask" : "Máscara"} value={mode} onChange={setMode} options={[{value:'causal',label:'Causal'},{value:'ventana',label:en ? "Window" : "Ventana"},{value:'documentos',label:en ? "Documents" : "Documentos"},{value:'prefijo',label:en ? "Prefix" : "Prefijo"}]}/><Segmented label={en ? "Block" : "Bloque"} value={String(block)} onChange={v=>setBlock(Number(v))} options={['2','4','8'].map(value=>({value,label:value}))}/><Slider label={en ? "Window width" : "Anchura de ventana"} min={1} max={8} step={1} value={window} onChange={setWindow}/></>}
    readouts={<><Readout label={en ? "Empty blocks" : "Bloques vacíos"} value={`${empty} / ${cells.length}`} emphasis/><Readout label={en ? "Active blocks" : "Bloques activos"} value={String(active)}/><Readout label={en ? "Ideal block speedup" : "Aceleración ideal por bloques"} value={`${(cells.length/active).toFixed(2)}×`}/></>}>
    <div style={{display:'grid',gridTemplateColumns:`repeat(${count},minmax(0,1fr))`,gap:3}}>{cells.map((v,i)=><div key={i} title={en ? ({ vacío: 'empty', completo: 'full', parcial: 'partial' })[v] : v} style={{height:30,border:'1px solid var(--line)',background:v==='vacío'?'var(--surface-sunken)':v==='completo'?'var(--viz-1)':'var(--viz-3)'}}/>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Blue marks full blocks, green marks partial blocks, and gray marks empty blocks. The ideal speedup assumes identical cost for each active block and zero cost for constructing the mask." : "Azul: completo; verde: parcial; gris: vacío. La aceleración supone coste idéntico por bloque activo y coste cero de construir la máscara; no es una medición."}</p>
  </Widget>;
}
