import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {Widget, Player, useStepper, Readout, LineChart, num} from '@/widgets/kit';
import {kernel,solve} from './kernel';
export default function Projection({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const stepper=useStepper(11,{interval:650}),t=1-stepper.step/10,centers=[-1,0,1],ell=.6,K=centers.map(x=>centers.map(y=>kernel(x,y,ell,'gaussian'))),v=centers.map(x=>kernel(x,.5,ell,'gaussian')),projection=solve(K,v),base=[.8,-.4,.6],normBase=base.reduce((s,v,i)=>s+base.reduce((u,w,j)=>u+v*w*K[i][j],0),0),residual=Math.max(0,1-v.reduce((s,x,i)=>s+x*projection[i],0)),fun=(x:number)=>base.reduce((s,a,i)=>s+a*kernel(x,centers[i],ell,'gaussian'),0),orth=(x:number)=>kernel(x,.5,ell,'gaussian')-projection.reduce((s,a,i)=>s+a*kernel(x,centers[i],ell,'gaussian'),0),xs=Array.from({length:101},(_,i)=>-2+4*i/100);
 return <Widget locale={locale} onReset={stepper.reset} hint={tr("La componente ortogonal es k(0.5,·) menos su proyección sobre los tres representadores. En los datos vale cero; su norma se suma por Pitágoras.", "The orthogonal component is k(0.5,·) minus its projection onto the three representers. It is zero on the data; its norm adds by Pythagoras.")}
 controls={<Player locale={locale} stepper={stepper} label={s=>`${tr("Componente ortogonal", "Orthogonal component")}: ${num(1-s/10,1)}`}/>}
 readouts={<><Readout label={tr("Norma² proyección", "Projection norm²")} value={num(normBase,3)}/><Readout label={tr("Norma² ortogonal", "Orthogonal norm²")} value={num(t*t*residual,3)} emphasis/><Readout label={tr("Cambios en los datos", "Changes at data points")} value="0"/></>}>
 <LineChart height={250} series={[{name:tr("función completa", "full function"),color:'var(--viz-1)',points:xs.map(x=>[x,fun(x)+t*orth(x)] as [number,number])},{name:tr("proyección", "projection"),color:'var(--viz-2)',dashed:true,points:xs.map(x=>[x,fun(x)] as [number,number])}]} x={{label:tr("x; datos en −1, 0, 1", "x; data at −1, 0, 1"),domain:[-2,2]}} y={{label:tr("valor", "value"),domain:[-1.5,1.5]}}/>
 </Widget>;
}
