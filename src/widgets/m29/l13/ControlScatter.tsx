import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,num} from '@/widgets/kit';
import data from './data.json';
export default function ControlScatter({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [beta,setBeta]=useState(0),d=data.scatter,n=d.x.length,mx=d.x.reduce((a,b)=>a+b,0)/n,my=d.y.reduce((a,b)=>a+b,0)/n;
 const residual=(b:number)=>{const v=d.y.map((y,i)=>y-b*d.x[i]),mean=v.reduce((a,c)=>a+c,0)/n;return v.reduce((a,c)=>a+(c-mean)**2,0)/(n-1);},base=residual(0);
 const curve=Array.from({length:81},(_,i)=>{const b=i*3.5/80;return [b,residual(b)/base] as [number,number]});
 return <Widget layout="bottom" hint={en?'Move β: the residual is Y−βC; the line uses the sample intercept.':'Mueve β: el residuo es Y−βC; la recta usa el intercepto de la muestra.'} onReset={()=>setBeta(0)} controls={<Slider label={en?'Coefficient β':'Coeficiente β'} value={beta} min={0} max={3.5} step={.05} onChange={setBeta}/>} readouts={<><Readout label={en?'Regression slope':'Pendiente de regresión'} value={num(d.slope,3)}/><Readout label={en?'Residual / initial variance':'Varianza residual / inicial'} value={num(residual(beta)/base,4)}/><Readout label={en?'Sample 1−ρ²':'1−ρ² muestral'} value={num(1-d.rho*d.rho,4)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 16rem),1fr))',gap:'1rem'}}><Plot x={[-3.5,3.5]} y={[-7.5,7.5]} height={250} equal={false} margin={{left:35,right:12,top:10,bottom:20}} ariaLabel={en?'Control and target scatter':'Dispersión de control y objetivo'}>{d.x.map((x,i)=><PointMark key={i} at={[x,d.y[i]]} r={2.5} color="var(--viz-1)"/>)}<Curve points={[[-3.5,my+beta*(-3.5-mx)],[3.5,my+beta*(3.5-mx)]]} color="var(--viz-2)"/></Plot><Plot x={[0,3.5]} y={[0,1.6]} height={250} equal={false} margin={{left:35,right:12,top:10,bottom:20}} xStep={1} yStep={.5} ariaLabel={en?'Residual variance versus coefficient':'Varianza residual frente al coeficiente'}><Curve points={curve} color="var(--viz-1)"/><PointMark at={[beta,residual(beta)/base]} r={5} color="var(--viz-2)"/></Plot></div>
 <p>{en?'Fixed synthetic data: the parabola and slope are calculated from the same sample. In control-variate estimation, fitting β on the same sample can introduce bias; an independent pilot avoids that coupling.':'Datos sintéticos fijos: la parábola y la pendiente se calculan de esa misma muestra. En una estimación con control, ajustar β en la misma muestra puede introducir sesgo; un piloto independiente evita ese acoplamiento.'}</p>
 </Widget>;
}
