import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout} from '@/widgets/kit';
import {algorithms} from './measured';

export default function LengthLab({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [task,setTask]=useState<'copy'|'addition'>('copy'),[metric,setMetric]=useState<'exact'|'token'>('exact');
 const rows=algorithms.filter(x=>x.task===task);
 if(!rows.length)return <p>{tr("El experimento aún no está disponible.","The experiment is not yet available.")}</p>;
 const labels:Record<string,string>={absolute:tr("Absoluta","Absolute"),rope:'RoPE',alibi:'ALiBi',nope:tr("Sin posición","No position")};
 return <Widget locale={locale} layout="bottom" hint={tr("Generación voraz, incluida la terminación EOS. Cada punto usa 32 ejemplos; estos resultados no garantizan extrapolación ilimitada.","Greedy generation, including EOS termination. Each point uses 32 examples; these results do not guarantee unlimited extrapolation.")} onReset={()=>{setTask('copy');setMetric('exact');}}
 controls={<><Segmented label={tr("Tarea","Task")} value={task} onChange={setTask} options={[{value:'copy',label:tr("Copia","Copy")},{value:'addition',label:tr("Suma binaria","Binary addition")}]}/><Segmented label={tr("Métrica","Metric")} value={metric} onChange={setMetric} options={[{value:'exact',label:tr("Secuencia completa","Full sequence")},{value:'token',label:tr("Por token","Per token")}]}/></>}
 readouts={<><Readout label={tr("Longitudes de entrenamiento","Training lengths")} value="4–20"/><Readout label={tr("Semilla y pasos","Seed and steps")} value={`51 · ${rows[0].steps}`}/></>}>
 <LineChart series={rows.map(x=>({name:labels[x.mode],points:x.metrics.map(m=>[m.n,metric==='exact'?m.exact:m.token_accuracy] as [number,number])}))} x={{label:tr("Longitud de entrada","Input length")}} y={{label:metric==='exact'?tr("Secuencias exactas","Exact sequences"):tr("Precisión por token","Token accuracy"),domain:[0,1]}} height={250}/>
 </Widget>;
}
