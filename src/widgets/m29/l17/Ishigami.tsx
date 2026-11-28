import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Legend,Readout,num} from '@/widgets/kit';
export default function Ishigami({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [a,setA]=useState(7),[b,setB]=useState(.1),v1=(1+b*Math.PI**4/5)**2/2,v2=a*a/8,v13=8*b*b*Math.PI**8/225,total=v1+v2+v13;
 const first=[v1/total,v2/total,0],st=[(v1+v13)/total,v2/total,v13/total];
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'],cuts=[0,Math.PI/2,Math.PI],xs=Array.from({length:121},(_,i)=>-Math.PI+2*Math.PI*i/120);
 const curves=cuts.map(z=>xs.map(x=>[x,Math.sin(x)+a*.5+b*z**4*Math.sin(x)] as [number,number]));
 const max=Math.max(1,...curves.flatMap(c=>c.map(p=>Math.abs(p[1]))));
 const grid=Array.from({length:7},(_,i)=>-Math.PI+2*Math.PI*i/6),f=(x:number,z:number)=>Math.sin(x)+a*.5+b*z**4*Math.sin(x);
 const project=(x:number,z:number):[number,number]=>[x/Math.PI+.4*z/Math.PI,f(x,z)/(1.5*max)+.3*z/Math.PI];
 const mesh=[...grid.map(z=>xs.map(x=>project(x,z))),...grid.map(x=>xs.map(z=>project(x,z)))];
 return <Widget layout="bottom" hint={en?'Independent uniform inputs on [−π,π]; curves at x₂=π/4 and three values of x₃.':'Entradas independientes uniformes en [−π,π]; curvas a x₂=π/4 y tres valores de x₃.'} onReset={()=>{setA(7);setB(.1)}} controls={<><Slider label={en?'Coefficient a':'Coeficiente a'} value={a} min={0} max={10} step={.5} onChange={setA}/><Slider label={en?'Coefficient b':'Coeficiente b'} value={b} min={0} max={.2} step={.01} onChange={setB}/></>} readouts={<><Readout label={en?'Interaction 1 and 3':'Interacción 1 y 3'} value={num(v13/total,4)}/><Readout label={en?'Total variance':'Varianza total'} value={num(total,3)}/></>}>
 <Plot x={[-1.45,1.45]} y={[-1.1,1.1]} height={190} equal={false} margin={{left:35,right:12,top:10,bottom:20}} ariaLabel={en?'Ishigami surface projected at fixed x two':'Superficie de Ishigami proyectada para x dos fijo'}>{mesh.map((line,i)=><Curve key={i} points={line} color={i<7?'var(--viz-1)':'var(--viz-3)'}/>)}</Plot>
 <p>{en?'Surface in the (x₁,x₃) plane at x₂=π/4, shown in oblique projection. Three slices of that surface appear below.':'Superficie en el plano (x₁,x₃), con x₂=π/4, vista en proyección oblicua. Debajo se muestran tres cortes de esa superficie.'}</p>
 <Legend items={cuts.map((z,i)=>({label:'x₃ = '+(i===0?'0':i===1?'π/2':'π'),color:colors[i],kind:'line' as const}))}/><Plot x={[-Math.PI,Math.PI]} y={[-max,max]} height={240} equal={false} margin={{left:42,right:12,top:10,bottom:20}} ariaLabel={en?'Ishigami slices':'Cortes de Ishigami'}>{curves.map((c,i)=><Curve key={i} points={c} color={colors[i]}/>)}</Plot>
 <div style={{display:'grid',gap:8,padding:'1rem'}}>{first.map((s,i)=><div key={i}><span>{'x'+(i+1)+'  S='+num(s,3)+'  ST='+num(st[i],3)}</span><div style={{background:'var(--surface-2)',height:8}}><div style={{background:colors[i],width:(100*st[i])+'%',height:8}}/></div></div>)}</div>
 <p>{en?'The bar represents the total index; S values show first order. x₃ has zero first order but participates in the interaction with x₁.':'La barra representa el índice total; los valores S muestran el primer orden. x₃ tiene primer orden cero pero participa en la interacción con x₁.'}</p>
 </Widget>;
}
