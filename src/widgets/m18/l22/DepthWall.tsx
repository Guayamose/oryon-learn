import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Slider,LineChart,Readout,num} from '@/widgets/kit';
import {depthResults} from './measured';

export default function DepthWall({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [task,setTask]=useState<'parity'|'permutation'>('parity'),[depth,setDepth]=useState(1);
 const rows=depthResults.filter(r=>r.task===task && r.depth===depth);
 if(!rows.length)return <p>{tr("El entrenamiento aún no está disponible.","Training is not yet available.")}</p>;
 const random=task==='parity'?.5:1/120;
 const data=rows.map(row=>({name:row.mode==='direct'?tr("Respuesta directa","Direct answer"):tr("Estados intermedios","Intermediate states"),points:row.rows.map(p=>[p.length,p.accuracy] as [number,number])}));
 const points:[number,number][]=[[8,random],[32,random]];
 return <Widget locale={locale} layout="bottom" hint={tr("La precisión mide solo la respuesta final generada y cada punto usa 128 ejemplos. La línea discontinua es azar uniforme entre los estados posibles; datos finitos no son un teorema de imposibilidad.","Accuracy measures only the final generated answer and each point uses 128 examples. The dashed line is uniform chance among possible states; finite data is not an impossibility theorem.")} onReset={()=>{setTask('parity');setDepth(1);}}
 controls={<><Segmented label={tr("Tarea","Task")} value={task} onChange={setTask} options={[{value:'parity',label:tr("Paridad","Parity")},{value:'permutation',label:tr("Permutaciones de S₅","S₅ permutations")}]}/><Slider label={tr("Capas","Layers")} min={1} max={8} step={1} value={depth} onChange={setDepth}/></>}
 readouts={<><Readout label={tr("Longitudes entrenadas","Trained lengths")} value="2–12"/><Readout label={tr("Pasos por modelo","Steps per model")} value={String(rows[0].steps)}/><Readout label={tr("Azar uniforme","Uniform chance")} value={num(random,3)}/></>}>
 <LineChart series={[...data,{name:tr("Azar uniforme","Uniform chance"),points,dashed:true}]} x={{label:tr("Longitud de entrada","Input length")}} y={{label:tr("Exactitud final","Final accuracy"),domain:[0,1]}} height={250}/>
 </Widget>;
}
