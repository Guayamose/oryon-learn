import {useMemo,useState} from 'react';
import {Widget,Select,Segmented,Readout,LineChart,Player,useStepper} from '@/widgets/kit';
import {chainMessages} from './lib';
export default function TreeMessages(){
 const [evidence,setEvidence]=useState([0,0,0,0,0]),[node,setNode]=useState('2'),stepper=useStepper(9,{interval:650,startAtEnd:true});
 const r=useMemo(()=>chainMessages(evidence),[evidence]);const b=r.history[stepper.step],error=Math.max(...b.map((v,i)=>Math.abs(v-r.exact[i])));
 const change=(v:string)=>{const value=Number(v);setEvidence(old=>old.map((x,i)=>i===Number(node)?value:x));stepper.setStep(0);stepper.setPlaying(false);};
 return <Widget layout="bottom" hint="Fija o quita evidencia y reproduce las ocho actualizaciones compuestas de la cadena; cada flecha combina variable a factor y factor a variable." onReset={()=>{setEvidence([0,0,0,0,0]);setNode('2');stepper.setStep(8);stepper.setPlaying(false);}} controls={<><Select label="Variable" value={node} onChange={setNode} options={['0','1','2','3','4'].map(v=>({value:v,label:'X'+v}))}/><Segmented label="Evidencia" value={String(evidence[Number(node)])} onChange={change} options={[{value:'0',label:'Sin observar'},{value:'-1',label:'−1'},{value:'1',label:'+1'}]}/><Player stepper={stepper} label={s=>s===0?'Inicio':s<=4?`Hacia la derecha: ${s}/4`:`Regreso: ${s-4}/4`}/></>} readouts={<><Readout label="Error máximo frente a enumeración" value={error.toFixed(5)}/><Readout label="Actualizaciones compuestas" value={String(stepper.step)}/></>}>
 <svg viewBox="0 0 420 80" role="img" aria-label="Cadena y dirección del mensaje actual" style={{display:'block',width:'100%',maxWidth:600,margin:'0 auto'}}>
 {Array.from({length:4},(_,i)=>{const edge=stepper.step<=4?stepper.step-1:8-stepper.step,active=stepper.step>0&&edge===i;return <g key={i}><line x1={40+85*i} x2={125+85*i} y1={38} y2={38} stroke={active?'var(--viz-2)':'var(--ink-3)'} strokeWidth={active?3:1.5}/>{active&&<text x={82+85*i} y={28} textAnchor="middle" fontSize="24" fill="var(--viz-2)">{stepper.step<=4?'→':'←'}</text>}</g>;})}
 {evidence.map((v,i)=><g key={i}><circle cx={40+85*i} cy={38} r={18} fill={v?'var(--viz-1)':'var(--surface-3)'} stroke="var(--ink-2)"/><text x={40+85*i} y={43} textAnchor="middle" fontSize="12" fill={v?'white':'var(--ink)'}>{v? v>0?'+1':'−1':`X${i}`}</text></g>)}
 </svg>
 <LineChart height={240} x={{label:'variable',domain:[0,4]}} y={{label:'P(X=+1)',domain:[0,1]}} series={[{name:'Creencia actual',points:b.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-1)'},{name:'Marginal exacta',points:r.exact.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Cinco espines con potencial de arista exp(0.8 xᵢxᵢ₊₁) y evidencia exacta opcional. Cada flecha resume el paso variable a factor y el paso factor a variable, con evidencia local. La referencia enumera las 32 configuraciones; las creencias intermedias aún pueden ser incorrectas.</p>
 </Widget>;
}
