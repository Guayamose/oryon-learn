import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
type Pair=[number,number];
const combine=(left:Pair,right:Pair):Pair=>[right[0]*left[0],right[0]*left[1]+right[1]];
const input:Pair[]=Array.from({length:16},(_,i)=>[.8,(i%4-1)*.25]);
function frames(){
 let x=input.map(v=>[...v] as Pair);const out=[x.map(v=>[...v] as Pair)];
 for(let stride=2;stride<=16;stride*=2){for(let i=stride-1;i<16;i+=stride)x[i]=combine(x[i-stride/2],x[i]);out.push(x.map(v=>[...v] as Pair));}
 x[15]=[1,0];out.push(x.map(v=>[...v] as Pair));
 for(let stride=16;stride>=2;stride/=2){for(let i=stride-1;i<16;i+=stride){const left=x[i-stride/2],prefix=x[i];x[i-stride/2]=prefix;x[i]=combine(prefix,left);}out.push(x.map(v=>[...v] as Pair));}
 out.push(x.map((v,i)=>combine(v,input[i])));return out;
}
const snapshots=frames();
export default function Scan(){
 const [stage,setStage]=useState(0);const row=snapshots[stage];
 let h=0;const expected=input.map(([a,b])=>h=a*h+b);
 const error=Math.max(...snapshots[10].map((p,i)=>Math.abs(p[1]-expected[i])));
 const label=stage===0?'Entrada':stage<=4?`Subida ${stage}/4`:stage===5?'Raíz = identidad':stage<=9?`Bajada ${stage-5}/4`:'Prefijos inclusivos';
 return <Widget hint="Cada celda muestra (a, b) de una transformación h → ah + b. La subida resume segmentos; la bajada distribuye prefijos exclusivos y el último paso incorpora cada entrada." onReset={()=>setStage(0)} controls={<Slider label="Etapa" min={0} max={10} step={1} value={stage} onChange={setStage}/>} readouts={<><Readout label="Fase" value={label} emphasis/><Readout label="Niveles de árbol" value="4 subida + 4 bajada"/><Readout label="Error final vs secuencial" value={num(error,12)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:5,padding:12}} aria-label="Estados del árbol de scan">{row.map(([a,b],i)=><div key={i} style={{padding:'7px 1px',border:'1px solid var(--border)',borderRadius:5,textAlign:'center',fontSize:11}}><div>{i+1}</div><strong>{num(a,2)}, {num(b,2)}</strong></div>)}</div>
 </Widget>;
}
