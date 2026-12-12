import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Segmented,Slider,Readout,num,type Vec2} from '@/widgets/kit';
import data from './pfn_fig.json';
type Mode='prior'|'fuera';
export default function PFNContext({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('prior'),[n,setN]=useState(4),r=data.cases[mode][n];
 const curve=(f:(i:number)=>number):Vec2[]=>data.grid.map((x,i)=>[x,f(i)]);
 const rmse=Math.sqrt(r.mean.reduce((a,v,i)=>a+(v-r.exact[i])**2,0)/r.mean.length);
 return <Widget locale={locale} layout="bottom" hint={en ? "Blue is the PFN trained on 1,000,192 GP tasks. Dashed orange is the nominal-kernel GP reference, without the simulator's small diagonal correction. Outer lines are one predictive standard deviation above and below the mean. The fast sine wave is atypical under the prior. Training queries also exclude context points." : "Azul: PFN entrenado con 1 000 192 tareas GP; naranja discontinuo: referencia GP con kernel nominal, sin la pequeña corrección diagonal del simulador. Líneas exteriores: ± una desviación predictiva. La senoide rápida es atípica bajo el prior; las consultas coincidentes con contexto tampoco aparecen en entrenamiento."} onReset={()=>{setMode('prior');setN(4)}} controls={<><Segmented label={en ? "Context data" : "Datos de contexto"} value={mode} onChange={setMode} options={[{value:'prior',label:(en ? "From the prior" : "Del prior")},{value:'fuera',label:(en ? "Atypical data" : "Dato atípico")}]}/><Slider label={en ? "Context points" : "Puntos de contexto"} min={0} max={6} step={1} value={n} onChange={setN}/></>} readouts={<><Readout label={en ? "RMSE of means against the GP" : "RMSE de medias frente al GP"} value={num(rmse,3)}/><Readout label={en ? "Points" : "Puntos"} value={String(n)}/></>}>
 <Plot x={[-2.1,2.1]} y={[-4,4]} height={280} equal={false} xLabel="x" yLabel="y" ariaLabel={en ? "PFN and GP predictive distributions" : "Predictiva del PFN y del GP"}><Curve points={curve(i=>r.mean[i])} color="var(--viz-1)"/><Curve points={curve(i=>r.mean[i]+r.sd[i])} color="var(--viz-1)" opacity={.55}/><Curve points={curve(i=>r.mean[i]-r.sd[i])} color="var(--viz-1)" opacity={.55}/><Curve points={curve(i=>r.exact[i])} color="var(--viz-2)" dashed/><Curve points={curve(i=>r.exact[i]+r.exact_sd[i])} color="var(--viz-2)" dashed opacity={.55}/><Curve points={curve(i=>r.exact[i]-r.exact_sd[i])} color="var(--viz-2)" dashed opacity={.55}/>{r.points.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} color="var(--ink)" r={4}/>)}</Plot>
 </Widget>
}
