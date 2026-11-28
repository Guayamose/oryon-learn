import {useState} from 'react';
import {Widget,Segmented,Select,Readout,ScatterPlot,num} from '@/widgets/kit';
import {benchData} from './benchData';

/** Mediciones reales; las fronteras se calculan entre puntos de la misma selección de hilos. */
export default function Pareto({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [threads,setThreads]=useState('1'),[selected,setSelected]=useState('0');
  const data=benchData.filter(p=>p.threads===Number(threads)||p.threads===0);
  const frontier=data.filter(p=>!data.some(q=>q!==p&&q.recall>=p.recall&&q.qps>=p.qps&&(q.recall>p.recall||q.qps>p.qps)));
  const i=Math.min(Number(selected),data.length-1),item=data[i];
  const group=(name:string)=>name.startsWith('Flat')?0:name.startsWith('IVF')?2:1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Hover over a point or select a configuration. The frontier uses only points from this run." : "Pasa el ratón por un punto o selecciona una configuración. La frontera usa solo los puntos de esta ejecución."} onReset={()=>{setThreads('1');setSelected('0');}}
    controls={<><Segmented label={en ? "CPU threads" : "Hilos CPU"} value={threads} onChange={v=>{setThreads(v);setSelected('0');}} options={[{value:'1',label:'1'},{value:'20',label:'20'}]}/><Select label={en ? "Configuration" : "Configuración"} value={String(i)} onChange={setSelected} options={data.map((p,j)=>({value:String(j),label:p.name}))}/></>}
    readouts={<><Readout label="Recall@10" value={num(item.recall,3)}/><Readout label={en ? "Queries/s" : "Consultas/s"} value={num(item.qps,1)}/><Readout label={en ? "File or vectors (MB)" : "Archivo o vectores (MB)"} value={num(item.bytes/1e6,2)}/><Readout label={en ? "Build (s)" : "Construcción (s)"} value={item.name.startsWith('Flat')?(en ? 'not measured' : 'no medida'):num(item.build,2)}/><Readout label={en ? "Observed frontier" : "Frontera observada"} value={frontier.includes(item)?(en ? 'yes' : 'sí'):(en ? 'no' : 'no')}/></>}>
    <ScatterPlot points={data.map(p=>({x:p.qps,y:p.recall,group:group(p.name),label:p.name+' · '+num(p.bytes/1e6,2)+' MB · '+(en ? 'build' : 'construcción')+' '+(p.name.startsWith('Flat')?(en ? 'not measured' : 'no medida'):num(p.build,2)+' s')}))} groups={en ? ['Exact','Graphs','IVF-PQ'] : ['Exacta','Grafos','IVF-PQ']} x={{label:(en ? 'Queries/s (log scale)' : 'Consultas/s (escala log)'),domain:[10,100000],log:true}} y={{label:'Recall@10',domain:[0,1]}} height={300}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "10,000 precomputed vectors, 16 queries; one timed run on a shared machine. GPU uses one batch and appears in both views. The frontier compares speed and recall only, not memory or build time." : "10000 vectores precomputados, 16 consultas; una pasada cronometrada, máquina compartida. GPU usa un lote y se incluye en ambas vistas. La frontera compara solo velocidad y recall, no memoria ni construcción."}</p>
  </Widget>;
}
