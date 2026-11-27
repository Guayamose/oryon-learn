import {useState} from 'react';
import {Widget,Segmented,Toggle,Readout} from '@/widgets/kit';
export default function SayCanToy(){
 const [object,setObject]=useState<'esponja'|'manzana'>('esponja');const [reachable,setReachable]=useState<'si'|'no'>('si');
 const [spongePresent,setSpongePresent]=useState(true),[applePresent,setApplePresent]=useState(true);
 const names=['Coger esponja','Ir al fregadero','Coger manzana'];
 const language=object==='esponja'?[.6,.3,.1]:[.1,.3,.6],value=[spongePresent?(reachable==='si'?.9:.1):0,.9,applePresent?.8:0];
 const scores=language.map((p,i)=>p*value[i]),best=scores.indexOf(Math.max(...scores));
 return <Widget hint="Puntuaciones simuladas por tabla. Cambia la meta, la presencia y la accesibilidad; los números no son salida de un LLM ni un valor aprendido."
 onReset={()=>{setObject('esponja');setReachable('si');setSpongePresent(true);setApplePresent(true)}} controls={<><Segmented label="Instrucción" value={object} onChange={setObject} options={[{value:'esponja',label:'Llevar esponja'},{value:'manzana',label:'Llevar manzana'}]}/><Segmented label="Esponja al alcance" value={reachable} onChange={setReachable} options={[{value:'si',label:'Sí'},{value:'no',label:'No'}]}/><Toggle label="Esponja presente" checked={spongePresent} onChange={setSpongePresent}/><Toggle label="Manzana presente" checked={applePresent} onChange={setApplePresent}/></>}
 readouts={<Readout label="Mejor paso" value={names[best]}/>}>
 <div style={{overflowX:'auto',padding:'0 .5rem 1rem'}}><table style={{width:'100%',fontSize:'.75rem',borderCollapse:'collapse',color:'var(--ink)',textAlign:'left'}}><thead><tr>{['Habilidad','Lenguaje','Afordancia','Producto'].map(label=><th key={label} style={{padding:'.35rem .2rem'}}>{label}</th>)}</tr></thead><tbody>{names.map((name,i)=><tr key={name} style={{fontWeight:best===i?700:400}}>{[name,language[i].toFixed(2),value[i].toFixed(2),scores[i].toFixed(2)].map((cell,j)=><td key={j} style={{padding:'.35rem .2rem'}}>{cell}</td>)}</tr>)}</tbody></table></div>
 </Widget>;
}
