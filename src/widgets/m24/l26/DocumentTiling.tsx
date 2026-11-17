import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,r2} from '@/widgets/kit';
type Method='tiles'|'native';
export default function DocumentTiling(){
 const [method,setMethod]=useState<Method>('tiles'),[tile,setTile]=useState(448),[source,setSource]=useState(448),[patch,setPatch]=useState(28);
 const width=1344,height=896,cols=Math.ceil(width/source),rows=Math.ceil(height/source),tiles=cols*rows+1;
 const perTile=Math.ceil(tile/patch)**2,tokens=method==='tiles'?tiles*perTile:Math.ceil(width/patch)*Math.ceil(height/patch);
 const letter=method==='tiles'?12*tile/source:12;
 return <Widget layout="bottom" hint="Cambia el método, el tamaño de tesela y la resolución de entrada. La legibilidad es solo una regla geométrica de ejemplo." onReset={()=>{setMethod('tiles');setTile(448);setSource(448);setPatch(28);}}
 controls={<><Segmented label="Método" value={method} onChange={setMethod} options={[{value:'tiles',label:'Teselas + global'},{value:'native',label:'Nativa'}]}/><Slider label="Lado de tesela original (px)" value={source} min={224} max={672} step={224} onChange={setSource}/><Slider label="Resolución de entrada por tesela (px)" value={tile} min={224} max={672} step={56} onChange={setTile}/><Slider label="Tamaño de parche" value={patch} min={14} max={56} step={14} onChange={setPatch}/></>}
 readouts={<><Readout label="Parches visuales" value={String(tokens)}/><Readout label="Altura estimada del texto" value={`${num(letter,1)} px`}/><Readout label="Umbral ilustrativo" value={letter>=8?'superado':'no superado'}/></>}>
 <svg viewBox="0 0 540 385" role="img" aria-label="Documento con cuadrícula de teselas" style={{width:'100%',maxWidth:650}}>
 <rect x="30" y="20" width="480" height="320" fill="var(--surface-2)" stroke="var(--ink-2)"/><text x="55" y="65" fontSize="18" fill="var(--ink)">RECIBO · DOCUMENTO SIMULADO</text>{Array.from({length:8},(_,i)=><line key={i} x1="55" x2={i%3===0?'440':'370'} y1={95+i*22} y2={95+i*22} stroke="var(--ink-2)" strokeWidth={i===7?2:1}/>)}<text x="55" y="325" fontSize="8" fill="var(--ink)">TEXTO PEQUEÑO · SOLO ESQUEMA</text>
 {method==='tiles'&&<g stroke="var(--accent)" strokeWidth="2" strokeDasharray="6 4">{Array.from({length:cols-1},(_,i)=>{const x=r2(30+480*(i+1)*source/width);return <line key={`c${i}`} x1={x} y1="20" x2={x} y2="340"/>})}{Array.from({length:rows-1},(_,i)=>{const y=r2(20+320*(i+1)*source/height);return <line key={`r${i}`} x1="30" y1={y} x2="510" y2={y}/>})}</g>}
 </svg>
 <p>Documento de 1344 × 896 píxeles. Teselas: rejilla {cols} × {rows} más una vista global, cada una rellenada si es parcial y redimensionada a {tile} × {tile}; nativa: parches en la imagen completa, con relleno si hace falta. La altura estimada supone texto original de 12 px; superar 8 px es una regla ficticia, no una prueba de OCR ni una garantía de legibilidad. Ampliar una tesela no recupera detalle perdido.</p>
 </Widget>;
}
