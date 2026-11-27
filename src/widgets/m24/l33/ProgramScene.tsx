import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';
type Program='directo'|'fallido'|'dos'|'relacion';
const programs:Record<Program,{instruction:string;lines:string[]}>= {
 directo:{instruction:'Lleva la esponja al fregadero',lines:['coger("esponja")','mover("fregadero")','dejar("fregadero")']},
 fallido:{instruction:'Lleva la esponja al fregadero',lines:['mover("fregadero")','coger("esponja")','mover("mesa")','coger("esponja")','mover("fregadero")','dejar("fregadero")']},
 dos:{instruction:'Lleva dos bloques al fregadero',lines:['detectar("bloques")','coger("rojo")','mover("fregadero")','dejar("rojo")','mover("mesa")','coger("azul")','mover("fregadero")','dejar("azul")']},
 relacion:{instruction:'Deja el rojo a la izquierda del azul',lines:['detectar("azul")','coger("rojo")','mover_a("izquierda_de_azul")','dejar("rojo")']},
};
export default function ProgramScene(){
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
 return <Widget hint="Programas escritos como plantillas para una escena simbólica. El segundo muestra un fallo y una corrección; ninguno procede de un LLM real."
 onReset={()=>{setProgram('directo');setStep(0)}} controls={<><Segmented label="Programa" value={program} onChange={v=>{setProgram(v);setStep(0)}} options={[{value:'directo',label:'Directo'},{value:'fallido',label:'Con corrección'},{value:'dos',label:'Dos bloques'},{value:'relacion',label:'Relación espacial'}]}/><button type="button" onClick={()=>setStep(Math.min(step+1,lines.length))} disabled={done}>Ejecutar siguiente</button></>}
 readouts={<Readout label="Paso" value={`${step} / ${lines.length}`}/>}>
 <p style={{padding:'0 1rem',color:'var(--ink)'}}><strong>Instrucción:</strong> {programs[program].instruction}<br/><strong>Resultado:</strong> <span>{result}</span></p>
 <svg viewBox="0 0 400 160" role="img" aria-label="Escena de mesa con posición del robot y objetos" style={{display:'block',width:'100%',height:'auto'}}>
 <rect x="25" y="78" width="135" height="50" rx="4" fill="var(--viz-surface)" stroke="var(--viz-grid)"/><rect x="240" y="78" width="135" height="50" rx="4" fill="var(--viz-surface)" stroke="var(--viz-grid)"/>
 <text x="92" y="147" textAnchor="middle" fill="var(--ink)">Mesa</text><text x="307" y="147" textAnchor="middle" fill="var(--ink)">{program==='relacion'?'Mesa':'Fregadero'}</text>
 <circle cx={robotX} cy="50" r="13" fill={program==='dos'||program==='relacion'?'var(--ink-2)':'var(--viz-1)'}/>
 {program==='directo'||program==='fallido'?<rect x={done?300:heldSponge?robotX-6:86} y={heldSponge?63:90} width="20" height="12" fill="var(--viz-5)"/>:<>
 <rect x={redX} y={heldRed?63:90} width="18" height="15" fill="#df454b"/><rect x={blueX} y={heldBlue?63:90} width="18" height="15" fill="#2583e6"/>
 <text x={redX+9} y={heldRed?59:86} textAnchor="middle" fill="var(--ink)" fontSize="13">rojo</text><text x={blueX+9} y={heldBlue?59:86} textAnchor="middle" fill="var(--ink)" fontSize="13">azul</text></>}
 </svg><ol style={{color:'var(--ink-2)',fontFamily:'monospace',paddingLeft:'3rem'}}>{lines.map((line,i)=><li key={i} style={{fontWeight:i===step?700:400}}>{line}</li>)}</ol>
 </Widget>;
}
