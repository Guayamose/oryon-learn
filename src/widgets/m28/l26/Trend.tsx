import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {normal} from './util';
export default function Trend(){
 const [window,setWindow]=useState(63);
 const points=useMemo(()=>{const n=normal(2626),r:number[]=[];for(let t=0;t<2016;t++)r.push((Math.floor(t/126)%4<2?.0015:-.0015)+.01*n());const out:{x:number,y:number}[]=[];for(let start=252;start+63<=r.length;start+=63){let x=0,y=0;for(let t=start;t<start+63;t++){const hist=r.slice(t-window,t),v=Math.sqrt(hist.reduce((a,b)=>a+b*b,0)/window);const w=Math.sign(hist.reduce((a,b)=>a+b,0))*Math.min(1.5,.01/Math.max(v,.001));x+=r[t];y+=w*r[t]}out.push({x,y})}return out},[window]);
 const lim=Math.max(.1,...points.flatMap(p=>[Math.abs(p.x),Math.abs(p.y)]))*1.1;const X=(x:number)=>r2(250+190*x/lim),Y=(y:number)=>r2(150-115*y/lim);
 return <Widget layout="bottom" hint="Cambia la ventana: cada punto es un trimestre sintético. La forma depende del proceso y de los costes." onReset={()=>setWindow(63)} controls={<Slider label="Ventana de señal (días)" min={10} max={126} step={1} value={window} onChange={setWindow}/>} readouts={<><Readout label="Trimestres" value={String(points.length)}/><Readout label="Media estrategia sin costes" value={`${num(100*points.reduce((s,p)=>s+p.y,0)/points.length,2)} %`}/></>}>
 <p>Rendimientos diarios sintéticos con deriva alternante y ruido. La posición usa solo retornos anteriores, escala con volatilidad histórica y tiene tope 1,5; se suman retornos diarios sin composición ni costes.</p>
 <svg viewBox="0 0 500 320" style={{width:'100%',maxWidth:600}} role="img" aria-label="Rendimiento trimestral de tendencia frente al activo"><line x1={X(-lim)} x2={X(lim)} y1={Y(0)} y2={Y(0)} stroke="var(--ink-2)"/><line x1={X(0)} x2={X(0)} y1={Y(-lim)} y2={Y(lim)} stroke="var(--ink-2)"/>{points.map((p,i)=><circle key={i} cx={X(p.x)} cy={Y(p.y)} r="4" fill="var(--viz-1)" opacity=".8"/>)}<text x="250" y="310" textAnchor="middle" fill="var(--ink-2)" fontSize="14">Activo: {num(-100*lim,1)} % a {num(100*lim,1)} %</text><text x="10" y="20" fill="var(--ink-2)" fontSize="14">Estrategia: ±{num(100*lim,1)} %</text></svg>
 <p>Una tendencia larga puede ayudar en movimientos persistentes en ambos sentidos, pero una reversión rápida o un mercado lateral puede perjudicarla. Estos puntos no demuestran convexidad universal.</p></Widget>
}
