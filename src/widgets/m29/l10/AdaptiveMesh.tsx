import {useState} from 'react';
import {Widget,Plot,Polygon,Curve,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
import raw from './data.json';
type Frame={p:number[][],t:number[][],eta:number[],marked:number[],error:number};
const data=raw as unknown as Record<string,Frame[]|{N:number,error:number}[]>;
type Theta='0.25'|'0.5'|'0.75'|'1.0';
export default function AdaptiveMesh(){
 const [theta,setTheta]=useState<Theta>('0.5'),[step,setStep]=useState(0);
 const frames=data[theta] as Frame[],frame=frames[step],marked=new Set(frame.marked),max=Math.max(...frame.eta),uniform=data.uniform as {N:number,error:number}[];
 const adapt=frames.map(d=>[Math.log10(d.p.length),Math.log10(d.error)] as [number,number]),unif=uniform.map(d=>[Math.log10(d.N),Math.log10(d.error)] as [number,number]);
 return <Widget layout="bottom" hint="Escoge θ y recorre las mallas calculadas con el estimador; el contorno naranja señala elementos marcados." onReset={()=>{setTheta('0.5');setStep(0)}} controls={<><Segmented label="Parámetro θ" value={theta} onChange={v=>{setTheta(v);setStep(0)}} options={[{value:'0.25',label:'0,25'},{value:'0.5',label:'0,5'},{value:'0.75',label:'0,75'},{value:'1.0',label:'1'}]}/><Slider label="Iteración" value={step} min={0} max={frames.length-1} step={1} onChange={setStep}/></>} readouts={<><Readout label="Nodos" value={String(frame.p.length)}/><Readout label="Elementos" value={String(frame.t.length)}/><Readout label="Marcados" value={String(marked.size)}/><Readout label="Error de energía estimado por cuadratura" value={num(frame.error,4)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 17rem),1fr))',gap:'1rem'}}><div><strong>Indicadores y marcado</strong><Plot x={[-1,1]} y={[-1,1]} equal height={300} axes={false} grid={false} ariaLabel="Malla adaptativa con elementos marcados">{frame.t.map((t,i)=>{const level=Math.max(1,Math.min(7,Math.ceil(7*frame.eta[i]/max)));return <Polygon key={i} points={t.map(j=>frame.p[j] as [number,number])} fill={'var(--seq-'+level+'00)'} stroke={marked.has(i)?'var(--viz-2)':'var(--line)'} width={marked.has(i)?1.5:.35}/>;})}</Plot></div><div><strong>Error frente a grados de libertad</strong><Legend items={[{label:'Adaptativa',color:'var(--viz-1)',kind:'line'},{label:'Uniforme',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[.8,3.4]} y={[-1.3,-.3]} equal={false} height={300} margin={{left:48,right:15,top:25,bottom:20}} xStep={.5} yStep={.2} yLabel="log₁₀ error" ariaLabel="Curvas de error en norma de energía"><Curve points={adapt} color="var(--viz-1)"/><Curve points={unif} color="var(--viz-2)"/></Plot></div></div>
 <p>El eje horizontal es log₁₀ N. La curva usa todas las iteraciones calculadas; el dato de la malla corresponde a la iteración elegida. El error con singularidad se integra aproximadamente por cuadratura; no equivale a una demostración de tasa óptima.</p>
 </Widget>;
}
