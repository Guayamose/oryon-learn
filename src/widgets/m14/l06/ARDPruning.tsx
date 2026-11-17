import {Widget,BarChart,Readout,Player,useStepper} from '@/widgets/kit';
import {ardRun} from './lib';
const history=ardRun(40);
export default function ARDPruning(){
 const stepper=useStepper(41,{interval:220,startAtEnd:true}),state=history[stepper.step];
 return <Widget layout="bottom" hint="Reproduce las actualizaciones y compara las precisiones de diez características; las tres primeras generan la señal." onReset={stepper.reset} controls={<Player stepper={stepper} label={s=>`iteración ${s}`}/>} readouts={<><Readout label="Pesos de las tres primeras" value={state.mean.slice(0,3).map(x=>x.toFixed(2)).join(' · ')}/><Readout label="Precisiones mayores de 100" value={String(state.alpha.filter(a=>a>100).length)}/></>}>
 <BarChart height={250} data={state.alpha.map((a,i)=>({label:String(i+1),value:Number(Math.log10(a).toFixed(8))}))} y={{label:'log₁₀ precisión',domain:[-1,6]}} format={v=>v.toFixed(1)}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Datos sintéticos con 80 filas, diez características normales, pesos verdaderos (2, −1.3, 0.7, 0, …) y ruido de desviación 0.35. Se usan hiperpriors pequeños y no se elimina automáticamente ninguna característica; una precisión grande concentra el peso cerca de cero. No se garantiza selección perfecta.</p>
 </Widget>;
}
