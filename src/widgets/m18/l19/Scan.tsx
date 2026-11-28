import type { Locale } from '@/lib/i18n';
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
export default function Scan({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [stage,setStage]=useState(0);const row=snapshots[stage];
 let h=0;const expected=input.map(([a,b])=>h=a*h+b);
 const error=Math.max(...snapshots[10].map((p,i)=>Math.abs(p[1]-expected[i])));
 const label=stage===0?tr("Entrada","Input"):stage<=4?`${tr("Subida ","Up-sweep ")}${stage}/4`:stage===5?tr("Raíz = identidad","Root = identity"):stage<=9?`${tr("Bajada ","Down-sweep ")}${stage-5}/4`:tr("Prefijos inclusivos","Inclusive prefixes");
 return <Widget locale={locale} hint={tr("Cada celda muestra (a, b) de una transformación h → ah + b. La subida resume segmentos; la bajada distribuye prefijos exclusivos y el último paso incorpora cada entrada.","Each cell shows (a, b) of a transformation h → ah + b. The up-sweep summarizes segments; the down-sweep distributes exclusive prefixes and the last step incorporates each input.")} onReset={()=>setStage(0)} controls={<Slider label={tr("Etapa","Stage")} min={0} max={10} step={1} value={stage} onChange={setStage}/>} readouts={<><Readout label={tr("Fase","Phase")} value={label} emphasis/><Readout label={tr("Niveles de árbol","Tree levels")} value={tr("4 subida + 4 bajada","4 up-sweep + 4 down-sweep")}/><Readout label={tr("Error final vs secuencial","Final error vs. sequential")} value={num(error,12)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:5,padding:12}} aria-label={tr("Estados del árbol de scan","Scan tree states")}>{row.map(([a,b],i)=><div key={i} style={{padding:'7px 1px',border:'1px solid var(--border)',borderRadius:5,textAlign:'center',fontSize:11}}><div>{i+1}</div><strong>{num(a,2)}, {num(b,2)}</strong></div>)}</div>
 </Widget>;
}
