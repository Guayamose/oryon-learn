import type { Locale } from '@/lib/i18n';
import {Widget,Player,useStepper,Readout,LineChart,Legend} from '@/widgets/kit';
import {emTrace,lbfgsTrace} from './nile-assets';
import {Surface} from './Surface';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function EMvsLBFGS({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const stepper=useStepper(emTrace.length,{interval:300}),i=stepper.step,j=Math.min(i,lbfgsTrace.length-1),e=emTrace[i],b=lbfgsTrace[j];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Advance through actual iterations. L-BFGS finishes earlier; one iteration of each algorithm has different cost.':'Avanza por las iteraciones reales. L-BFGS termina antes; los costes de una iteración de cada algoritmo no son iguales.'} onReset={stepper.reset} controls={<Player locale={localeOverride} stepper={stepper} label={s=>`${en?'iteration':'iteración'} ${s}`}/>} readouts={<><Readout label={en?'EM: iteration / log evidence':'EM: iteración / log evidencia'} value={`${i} / ${e[2].toFixed(3)}`}/><Readout label={en?'L-BFGS: iteration / log evidence':'L-BFGS: iteración / log evidencia'} value={`${j} / ${b[2].toFixed(3)}`}/><Readout label="EM q / r" value={`${e[0].toFixed(3)} / ${e[1].toFixed(3)}`}/><Readout label="L-BFGS q / r" value={`${b[0].toFixed(3)} / ${b[1].toFixed(3)}`}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'1rem'}}><Surface em={emTrace.slice(0,i+1)} lbfgs={lbfgsTrace.slice(0,j+1)}/><LineChart height={230} x={{label:en?'iteration':'iteración'}} y={{label:en?'log likelihood':'log-verosimilitud'}} marker={i} series={[{name:'EM',points:emTrace.map((x,k)=>[k,x[2]] as [number,number]),color:'var(--viz-2)'},{name:'L-BFGS',points:lbfgsTrace.map((x,k)=>[k,x[2]] as [number,number]),color:'var(--viz-5)'}]}/></div>
 <Legend items={[{label:en?'EM trajectory':'trayectoria EM',color:'var(--viz-2)',kind:'line'},{label:en?'L-BFGS trajectory':'trayectoria L-BFGS',color:'var(--viz-5)',kind:'line'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Same real Nile data and fixed prior as the preceding figure. Both curves were calculated using the lab code from q=0.2, r=1; 80 EM iterations and the L-BFGS trajectory to convergence are shown. Iteration count does not equal computation time.':'Mismos datos reales del Nilo y prior fijo de la figura anterior. Ambas curvas se calcularon con el código del laboratorio desde q=0.2, r=1; se muestran 80 iteraciones EM y la trayectoria de L-BFGS hasta converger. El número de iteraciones no equivale al tiempo de cálculo.'}</p>
 </Widget>;
}
