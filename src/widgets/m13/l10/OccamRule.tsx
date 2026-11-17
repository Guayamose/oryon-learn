import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, num} from '@/widgets/kit';
type Kind='constant'|'stump'|'and';
const rows=Array.from({length:40},(_,i)=>{const a=(i*17%41)/40,b=(i*29%41)/40,y=((i*13%41)/41)<(.15+.7*(a>.5?1:0))?1:0;return [a,b,y];});
export default function OccamRule(){const [kind,setKind]=useState<Kind>('stump'),[t,setT]=useState(4),[u,setU]=useState(4),code=kind==='constant'?2:kind==='stump'?8:14,predict=(a:number,b:number)=>kind==='constant'?1:kind==='stump'?Number(a>=t/8):Number(a>=t/8&&b>=u/8),err=rows.filter(([a,b,y])=>predict(a,b)!==y).length,margin=Math.sqrt((code*Math.log(2)+Math.log(40))/(2*rows.length));
 return <Widget onReset={()=>{setKind('stump');setT(4);setU(4);}} hint="Código prefijo explícito: 00/01 son constantes; 10 más 6 bits describe un tocón; 11 más 12 bits describe la conjunción de dos tocones. Los ejemplos son un modelo sintético fijo."
 controls={<><Segmented label="Regla" value={kind} onChange={setKind} options={[{value:'constant',label:'Constante'},{value:'stump',label:'Tocón'},{value:'and',label:'Conjunción'}]}/><Slider label="Umbral primer atributo (octavos)" value={t} min={0} max={7} step={1} onChange={setT}/>{kind==='and'&&<Slider label="Umbral segundo atributo (octavos)" value={u} min={0} max={7} step={1} onChange={setU}/>}</>}
 readouts={<><Readout label="Longitud del código" value={`${code} bits`} emphasis/><Readout label="Errores de entrenamiento" value={`${err}/40`}/><Readout label="Cota bilateral" value={num(err/40+margin,3)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:4}}>{rows.map(([a,b,y],i)=><div key={i} title={`ejemplo ${i+1}`} style={{padding:'6px 0',borderRadius:3,textAlign:'center',background:predict(a,b)===y?'var(--viz-surface)':'var(--viz-grid)',color:'var(--ink)',border:'1px solid var(--viz-axis)',fontSize:12}}>{predict(a,b)===y?'✓':'×'}</div>)}</div><p style={{color:'var(--ink-2)',fontSize:13}}>✓ acierto, × error. Se usan muestras fijas generadas por reglas aritméticas; el margen es una comparación de código, no una evaluación poblacional de esta muestra determinista.</p>
 </Widget>;
}
