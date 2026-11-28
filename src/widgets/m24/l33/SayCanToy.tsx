import {useState} from 'react';
import {Widget,Segmented,Toggle,Readout} from '@/widgets/kit';
export default function SayCanToy({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [object,setObject]=useState<'esponja'|'manzana'>('esponja');const [reachable,setReachable]=useState<'si'|'no'>('si');
 const [spongePresent,setSpongePresent]=useState(true),[applePresent,setApplePresent]=useState(true);
 const names=english ? ['Pick up sponge','Go to sink','Pick up apple'] : ['Coger esponja','Ir al fregadero','Coger manzana'];
 const language=object==='esponja'?[.6,.3,.1]:[.1,.3,.6],value=[spongePresent?(reachable==='si'?.9:.1):0,.9,applePresent?.8:0];
 const scores=language.map((p,i)=>p*value[i]),best=scores.indexOf(Math.max(...scores));
 return <Widget hint={english ? "Scores are simulated by table. Change goal, presence and reachability; numbers are neither LLM output nor learned values." : "Puntuaciones simuladas por tabla. Cambia la meta, la presencia y la accesibilidad; los números no son salida de un LLM ni un valor aprendido."}
 onReset={()=>{setObject('esponja');setReachable('si');setSpongePresent(true);setApplePresent(true)}} controls={<><Segmented label={english ? "Instruction" : "Instrucción"} value={object} onChange={setObject} options={[{value:'esponja',label:(english ? 'Carry sponge' : 'Llevar esponja')},{value:'manzana',label:(english ? 'Carry apple' : 'Llevar manzana')}]}/><Segmented label={english ? "Sponge within reach" : "Esponja al alcance"} value={reachable} onChange={setReachable} options={[{value:'si',label:(english ? 'Yes' : 'Sí')},{value:'no',label:'No'}]}/><Toggle label={english ? "Sponge present" : "Esponja presente"} checked={spongePresent} onChange={setSpongePresent}/><Toggle label={english ? "Apple present" : "Manzana presente"} checked={applePresent} onChange={setApplePresent}/></>}
 readouts={<Readout label={english ? "Best step" : "Mejor paso"} value={names[best]}/>}>
 <div style={{overflowX:'auto',padding:'0 .5rem 1rem'}}><table style={{width:'100%',fontSize:'.75rem',borderCollapse:'collapse',color:'var(--ink)',textAlign:'left'}}><thead><tr>{(english ? ['Skill','Language','Affordance','Product'] : ['Habilidad','Lenguaje','Afordancia','Producto']).map(label=><th key={label} style={{padding:'.35rem .2rem'}}>{label}</th>)}</tr></thead><tbody>{names.map((name,i)=><tr key={name} style={{fontWeight:best===i?700:400}}>{[name,language[i].toFixed(2),value[i].toFixed(2),scores[i].toFixed(2)].map((cell,j)=><td key={j} style={{padding:'.35rem .2rem'}}>{cell}</td>)}</tr>)}</tbody></table></div>
 </Widget>;
}
