import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';
type Program='directo'|'fallido'|'dos'|'relacion';
const programs:Record<Program,{instruction:string;lines:string[]}>= {
 directo:{instruction:'Lleva la esponja al fregadero',lines:['coger("esponja")','mover("fregadero")','dejar("fregadero")']},
 fallido:{instruction:'Lleva la esponja al fregadero',lines:['mover("fregadero")','coger("esponja")','mover("mesa")','coger("esponja")','mover("fregadero")','dejar("fregadero")']},
 dos:{instruction:'Lleva dos bloques al fregadero',lines:['detectar("bloques")','coger("rojo")','mover("fregadero")','dejar("rojo")','mover("mesa")','coger("azul")','mover("fregadero")','dejar("azul")']},
 relacion:{instruction:'Deja el rojo a la izquierda del azul',lines:['detectar("azul")','coger("rojo")','mover_a("izquierda_de_azul")','dejar("rojo")']},
};
export default function ProgramScene({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [program,setProgram]=useState<Program>('directo');const [step,setStep]=useState(0);
 const lines=programs[program].lines,done=step>=lines.length;
 const atSink=program==='directo'?step>=2:program==='fallido'?(step>=1&&step<3||step>=5):program==='dos'?(step>=3&&step<5||step>=7):step>=3;
 const heldSponge=program==='directo'?step>=1&&step<3:program==='fallido'?step>=4&&step<6:false;
 const heldRed=program==='dos'?step>=2&&step<4:program==='relacion'?step>=2&&step<4:false;
 const heldBlue=program==='dos'&&step>=6&&step<8;
 const robotX=program==='relacion'?(atSink?245:346):atSink?306:92;
 const redX=program==='relacion'?(heldRed?robotX-6:done?245:340):heldRed?robotX-6:step>=4?282:80;
 const blueX=program==='relacion'?310:heldBlue?robotX-6:step>=8?310:110;
 const result=done?(program==='dos'?'dos bloques en fregadero':program==='relacion'?'rojo a la izquierda del azul':'esponja en fregadero'):
  program==='fallido'&&step===2?'fallo: lejos de la mesa':'en curso';
 return <Widget hint={english ? "Programs are hand-written templates for a symbolic scene. The second shows failure and correction; none comes from a real LLM." : "Programas escritos como plantillas para una escena simbólica. El segundo muestra un fallo y una corrección; ninguno procede de un LLM real."}
 onReset={()=>{setProgram('directo');setStep(0)}} controls={<><Segmented label={english ? "Program" : "Programa"} value={program} onChange={v=>{setProgram(v);setStep(0)}} options={[{value:'directo',label:(english ? 'Direct' : 'Directo')},{value:'fallido',label:(english ? 'With correction' : 'Con corrección')},{value:'dos',label:(english ? 'Two blocks' : 'Dos bloques')},{value:'relacion',label:(english ? 'Spatial relation' : 'Relación espacial')}]}/><button type="button" onClick={()=>setStep(Math.min(step+1,lines.length))} disabled={done}>{english ? "Execute next" : "Ejecutar siguiente"}</button></>}
 readouts={<Readout label={english ? "Step" : "Paso"} value={`${step} / ${lines.length}`}/>}>
 <p style={{padding:'0 1rem',color:'var(--ink)'}}><strong>{english ? "Instruction:" : "Instrucción:"}</strong> {english ? ({directo:"Take the sponge to the sink",fallido:"Take the sponge to the sink",dos:"Take two blocks to the sink",relacion:"Put red to the left of blue"} as Record<Program,string>)[program] : programs[program].instruction}<br/><strong>{english ? "Result:" : "Resultado:"}</strong> <span>{english ? ({"dos bloques en fregadero":"two blocks in sink","rojo a la izquierda del azul":"red left of blue","esponja en fregadero":"sponge in sink","fallo: lejos de la mesa":"failure: far from table","en curso":"in progress"} as Record<string,string>)[result] : result}</span></p>
 <svg viewBox="0 0 400 160" role="img" aria-label={english ? "Table scene with robot and object positions" : "Escena de mesa con posición del robot y objetos"} style={{display:'block',width:'100%',height:'auto'}}>
 <rect x="25" y="78" width="135" height="50" rx="4" fill="var(--viz-surface)" stroke="var(--viz-grid)"/><rect x="240" y="78" width="135" height="50" rx="4" fill="var(--viz-surface)" stroke="var(--viz-grid)"/>
 <text x="92" y="147" textAnchor="middle" fill="var(--ink)">{english ? "Table" : "Mesa"}</text><text x="307" y="147" textAnchor="middle" fill="var(--ink)">{program==='relacion'?(english ? 'Table' : 'Mesa'):(english ? 'Sink' : 'Fregadero')}</text>
 <circle cx={robotX} cy="50" r="13" fill={program==='dos'||program==='relacion'?'var(--ink-2)':'var(--viz-1)'}/>
 {program==='directo'||program==='fallido'?<rect x={done?300:heldSponge?robotX-6:86} y={heldSponge?63:90} width="20" height="12" fill="var(--viz-5)"/>:<>
 <rect x={redX} y={heldRed?63:90} width="18" height="15" fill="#df454b"/><rect x={blueX} y={heldBlue?63:90} width="18" height="15" fill="#2583e6"/>
 <text x={redX+9} y={heldRed?59:86} textAnchor="middle" fill="var(--ink)" fontSize="13">{english ? "red" : "rojo"}</text><text x={blueX+9} y={heldBlue?59:86} textAnchor="middle" fill="var(--ink)" fontSize="13">{english ? "blue" : "azul"}</text></>}
 </svg><ol style={{color:'var(--ink-2)',fontFamily:'monospace',paddingLeft:'3rem'}}>{lines.map((line,i)=><li key={i} style={{fontWeight:i===step?700:400}}>{line}</li>)}</ol>
 </Widget>;
}
