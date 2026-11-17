import {Widget,Player,useStepper,Readout,LineChart,Legend} from '@/widgets/kit';
import {emTrace,lbfgsTrace} from './nile-assets';
import {Surface} from './Surface';
export default function EMvsLBFGS(){
 const stepper=useStepper(emTrace.length,{interval:300}),i=stepper.step,j=Math.min(i,lbfgsTrace.length-1),e=emTrace[i],b=lbfgsTrace[j];
 return <Widget layout="bottom" hint="Avanza por las iteraciones reales. L-BFGS termina antes; los costes de una iteración de cada algoritmo no son iguales." onReset={stepper.reset} controls={<Player stepper={stepper} label={s=>`iteración ${s}`}/>} readouts={<><Readout label="EM: iteración / log evidencia" value={`${i} / ${e[2].toFixed(3)}`}/><Readout label="L-BFGS: iteración / log evidencia" value={`${j} / ${b[2].toFixed(3)}`}/><Readout label="EM q / r" value={`${e[0].toFixed(3)} / ${e[1].toFixed(3)}`}/><Readout label="L-BFGS q / r" value={`${b[0].toFixed(3)} / ${b[1].toFixed(3)}`}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'1rem'}}><Surface em={emTrace.slice(0,i+1)} lbfgs={lbfgsTrace.slice(0,j+1)}/><LineChart height={230} x={{label:'iteración'}} y={{label:'log-verosimilitud'}} marker={i} series={[{name:'EM',points:emTrace.map((x,k)=>[k,x[2]] as [number,number]),color:'var(--viz-2)'},{name:'L-BFGS',points:lbfgsTrace.map((x,k)=>[k,x[2]] as [number,number]),color:'var(--viz-5)'}]}/></div>
 <Legend items={[{label:'trayectoria EM',color:'var(--viz-2)',kind:'line'},{label:'trayectoria L-BFGS',color:'var(--viz-5)',kind:'line'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Mismos datos reales del Nilo y prior fijo de la figura anterior. Ambas curvas se calcularon con el código del laboratorio desde q=0.2, r=1; se muestran 80 iteraciones EM y la trayectoria de L-BFGS hasta converger. El número de iteraciones no equivale al tiempo de cálculo.</p>
 </Widget>;
}
