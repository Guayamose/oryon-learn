import {useState} from 'react';
import {Widget, Slider, Segmented, Readout, num} from '@/widgets/kit';
type Connector='mlp'|'query';
export default function VisualContextBudget(){
 const [resolution,setResolution]=useState(336),[patch,setPatch]=useState('14'),[images,setImages]=useState(1),[connector,setConnector]=useState<Connector>('mlp'),[queries,setQueries]=useState(32);
 const grid=Math.floor(resolution/Number(patch)),patches=grid*grid,tokens=images*(connector==='mlp'?patches:queries),context=4096;
 // Example decoder: 24 layers, 2 KV heads, 64 dimensions/head, fp16, batch 1.
 const mib=tokens*2*24*2*64*2/(1024**2);
 return <Widget layout="bottom" hint="Cambia resolución, parches, imágenes y conector. El cálculo excluye CLS, relleno y caché de texto." onReset={()=>{setResolution(336);setPatch('14');setImages(1);setConnector('mlp');setQueries(32);}}
 controls={<><Slider label="Resolución cuadrada (px)" value={resolution} min={224} max={560} step={56} onChange={setResolution}/><Segmented label="Parche (px)" value={patch} onChange={setPatch} options={[{value:'14',label:'14'},{value:'16',label:'16'}]}/><Slider label="Imágenes" value={images} min={1} max={8} step={1} onChange={setImages}/><Segmented label="Conector" value={connector} onChange={setConnector} options={[{value:'mlp',label:'MLP por parche'},{value:'query',label:'Consultas fijas'}]}/>{connector==='query'&&<Slider label="Consultas por imagen" value={queries} min={8} max={128} step={8} onChange={setQueries}/>}</>}
 readouts={<><Readout label="Parches por imagen" value={String(patches)}/><Readout label="Tokens visuales" value={String(tokens)}/><Readout label="Contexto de 4096" value={`${num(tokens/context*100,1)} %`}/><Readout label="KV visual fp16" value={`${num(mib,2)} MiB`}/></>}>
 <p>Una imagen produce {grid} × {grid} parches completos. Si la resolución no es divisible por el tamaño de parche, el ejemplo descarta el borde; un modelo real puede redimensionar o rellenar. El proyector conserva cada parche; las consultas fijas producen {queries} tokens por imagen.</p>
 <div style={{padding:'0 .8rem'}}><p>Ocupación visual del contexto</p><div role="progressbar" aria-label="Fracción visual del contexto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,tokens/context*100)} style={{height:20,background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:4,overflow:'hidden'}}><div style={{height:'100%',width:`${Math.min(100,tokens/context*100)}%`,background:'var(--viz-1)'}}/></div><p>{tokens>context?`La entrada visual supera el contexto en ${tokens-context} tokens.`:`Quedan ${context-tokens} posiciones para texto, respuesta y separadores.`}</p></div>
 <p>La caché visual supone un decoder de 24 capas, 2 cabezas KV de dimensión 64, clave y valor fp16 y lote 1. Excluye pesos, activaciones, texto y fragmentación; superar el contexto de 4096 no significa que el modelo pueda procesarlo.</p>
 </Widget>;
}
