import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Segment, PointMark, pct } from '@/widgets/kit';

const ctcPaths=[[1,1,2],[1,0,2],[0,1,2],[1,2,2],[1,2,0]];
const probs=[[.2,.6,.2],[.4,.4,.2],[.2,.2,.6]];
const rnntPaths=['AABBB','ABABB','ABBAB','BAABB','BABAB','BBAAB'];
const text=['blanco','a','b'];
const blank=(t:number,u:number)=>.45+.05*t+.05*u;
const ctcMass=ctcPaths.reduce((sum,path)=>sum+path.reduce((w,c,t)=>w*probs[t][c],1),0);
const rnntMass=rnntPaths.reduce((sum,path)=>{let t=0,u=0,w=1;for(const move of path){const b=blank(t,u);w*=move==='B'?b:1-b;if(move==='B')t++;else u++;}return sum+w;},0);

/** Caminos de dos retículos y atención normalizada de un modelo didáctico explícito. */
export default function AlignmentLattices(){
 const [mode,setMode]=useState<'ctc'|'rnnt'|'attention'>('ctc');
 const [path,setPath]=useState(0),[step,setStep]=useState(3);
 const maxPath=mode==='ctc'?ctcPaths.length-1:mode==='rnnt'?rnntPaths.length-1:1;
 const end=mode==='ctc'?3:mode==='rnnt'?5:2;
 const k=Math.min(path,maxPath),s=Math.min(step,end);
 let weight=1;const points:[number,number][]=[[0,0]];let t=0,u=0;
 if(mode==='rnnt')for(let i=0;i<s;i++){const move=rnntPaths[k][i];const b=blank(t,u);weight*=move==='B'?b:1-b;if(move==='B')t++;else u++;points.push([t,u]);}
 if(mode==='ctc')for(let i=0;i<s;i++)weight*=probs[i][ctcPaths[k][i]];
 const attention=k===0?[.65,.25,.10]:[.10,.30,.60];
 return <Widget hint="Cambia familia, camino y paso. Las probabilidades pertenecen a un modelo de juguete explícito, no a una grabación."
  onReset={()=>{setMode('ctc');setPath(0);setStep(3);}}
  controls={<><Segmented label="Familia" value={mode} onChange={v=>{setMode(v);setPath(0);setStep(v==='rnnt'?5:v==='ctc'?3:2);}} options={[
   {value:'ctc',label:'CTC'},{value:'rnnt',label:'RNN-T'},{value:'attention',label:'Atención'}]} />
   <Slider label={mode==='attention'?'Token de salida':'Camino'} value={k} min={0} max={maxPath} step={1} onChange={setPath} />
   <Slider label="Paso visible" value={s} min={0} max={end} step={1} onChange={setStep} /></>}
  readouts={<><Readout label="Salida objetivo" value="ab" />
   {mode!=='attention'&&<Readout label="Peso parcial del camino" value={pct(weight,2)} />}
   {mode!=='attention'&&<Readout label="Suma de caminos completos" value={pct(mode==='ctc'?ctcMass:rnntMass,2)} />}
   {mode==='attention'&&<Readout label="Atención total" value={s>k?pct(attention.reduce((a,b)=>a+b,0)):'Sin emitir'} />}</>}>
  {mode==='ctc'?<><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Trama: {ctcPaths[k].map((x,i)=>i<s?text[x]:'·').join(' → ')}. Se muestran los cinco caminos válidos para estas tres tramas y dos símbolos.</p>
   <Plot x={[-.2,3.3]} y={[-.4,2.4]} equal={false} height={220} xLabel="trama" yLabel="símbolo: 0 blanco, 1 a, 2 b" ariaLabel="Camino de emisiones CTC">
    {ctcPaths[k].slice(0,s).map((v,i)=><PointMark key={i} at={[i+1,v]} color="var(--viz-1)" r={5} />)}
    {ctcPaths[k].slice(1,s).map((v,i)=><Segment key={i} from={[i+1,ctcPaths[k][i]]} to={[i+2,v]} color="var(--viz-1)" />)}
   </Plot></>:mode==='rnnt'?<><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>A emite la siguiente letra; B es blanco. Camino completo: {rnntPaths[k].split('').join(' ')}.</p>
   <Plot x={[-.25,3.25]} y={[-.25,2.25]} equal={false} height={220} xLabel="tramas consumidas" yLabel="letras emitidas" ariaLabel="Retículo RNN-T">
    {[0,1,2,3].flatMap(x=>[0,1,2].map(y=><PointMark key={`${x}-${y}`} at={[x,y]} color="var(--ink-3)" r={3} />))}
    {points.slice(1).map((p,i)=><Segment key={i} from={points[i]} to={p} color="var(--viz-5)" width={3} />)}
    <PointMark at={points[points.length-1]} color="var(--viz-5)" r={5} />
   </Plot></>:<div style={{padding:'1rem'}}><p>Pesos de atención del token {k===0?'a':'b'} sobre tres tramas:</p>
   {s>k?attention.map((v,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.4rem'}}><span>Trama {i+1}</span><div style={{height:14,width:`${100*v}%`,background:'var(--viz-1)',borderRadius:'var(--r-xs)'}} /><span>{pct(v)}</span></div>):<p>Este token aún no se ha emitido en el paso elegido.</p>}
   <p style={{color:'var(--ink-2)'}}>Pesos ilustrativos normalizados: no equivalen a la probabilidad de la palabra ni prueban causalidad.</p></div>}
 </Widget>;
}
