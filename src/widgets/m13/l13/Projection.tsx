import {Widget, Player, useStepper, Readout, LineChart, num} from '@/widgets/kit';
import {kernel,solve} from './kernel';
export default function Projection(){const stepper=useStepper(11,{interval:650}),t=1-stepper.step/10,centers=[-1,0,1],ell=.6,K=centers.map(x=>centers.map(y=>kernel(x,y,ell,'gaussian'))),v=centers.map(x=>kernel(x,.5,ell,'gaussian')),projection=solve(K,v),base=[.8,-.4,.6],normBase=base.reduce((s,v,i)=>s+base.reduce((u,w,j)=>u+v*w*K[i][j],0),0),residual=Math.max(0,1-v.reduce((s,x,i)=>s+x*projection[i],0)),fun=(x:number)=>base.reduce((s,a,i)=>s+a*kernel(x,centers[i],ell,'gaussian'),0),orth=(x:number)=>kernel(x,.5,ell,'gaussian')-projection.reduce((s,a,i)=>s+a*kernel(x,centers[i],ell,'gaussian'),0),xs=Array.from({length:101},(_,i)=>-2+4*i/100);
 return <Widget onReset={stepper.reset} hint="La componente ortogonal es k(0.5,·) menos su proyección sobre los tres representadores. En los datos vale cero; su norma se suma por Pitágoras."
 controls={<Player stepper={stepper} label={s=>`Componente ortogonal: ${num(1-s/10,1)}`}/>}
 readouts={<><Readout label="Norma² proyección" value={num(normBase,3)}/><Readout label="Norma² ortogonal" value={num(t*t*residual,3)} emphasis/><Readout label="Cambios en los datos" value="0"/></>}>
 <LineChart height={250} series={[{name:'función completa',color:'var(--viz-1)',points:xs.map(x=>[x,fun(x)+t*orth(x)] as [number,number])},{name:'proyección',color:'var(--viz-2)',dashed:true,points:xs.map(x=>[x,fun(x)] as [number,number])}]} x={{label:'x; datos en −1, 0, 1',domain:[-2,2]}} y={{label:'valor',domain:[-1.5,1.5]}}/>
 </Widget>;
}
