import {useState} from 'react';
import {Widget,Segmented,Readout,LineChart,num} from '@/widgets/kit';
import {positionData} from './positionData';

/** Datos medidos en dos preguntas SQuAD; no se impone ninguna forma de curva. */
export default function Position({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [model,setModel]=useState('1.5b'),[kind,setKind]=useState('aleatorio'),[k,setK]=useState('10');
  const rows=positionData.filter(x=>x.model===model&&x.kind===kind&&x.k===Number(k));
  const places=[1,Math.floor((Number(k)-1)/2)+1,Number(k)];
  const complete=places.every(p=>rows.filter(x=>x.position===p).length===2);
  const points=places.map(p=>{const matches=rows.filter(x=>x.position===p);return [(p-1)/(Number(k)-1),matches.length?matches.filter(x=>x.exact).length/matches.length:0] as [number,number]});
  return <Widget locale={locale} layout="bottom" hint={en ? "Two questions, three positions, and distractors from the same corpus. A correct answer does not show the model used the passage." : "Dos preguntas, tres posiciones y distractores del mismo corpus. Una respuesta correcta no demuestra que el modelo haya usado el pasaje."} onReset={()=>{setModel('1.5b');setKind('aleatorio');setK('10');}}
    controls={<><Segmented label={en ? "Model" : "Modelo"} value={model} onChange={setModel} options={[{value:'1.5b',label:'1,5B'},{value:'7b-nf4',label:'7B NF4'}]}/><Segmented label={en ? "Distractors" : "Distractores"} value={kind} onChange={setKind} options={[{value:'aleatorio',label:(en ? 'Random' : 'Aleatorios')},{value:'recuperado',label:(en ? 'Retrieved' : 'Recuperados')}]}/><Segmented label={en ? "Passages" : "Pasajes"} value={k} onChange={setK} options={[{value:'10',label:'10'},{value:'20',label:'20'}]}/></>}
    readouts={<><Readout label={en ? "Questions" : "Preguntas"} value="2"/><Readout label={en ? "Positions" : "Posiciones"} value={places.join(', ')}/><Readout label={en ? "Mean accuracy" : "Exactitud media"} value={complete?num(points.reduce((s,p)=>s+p[1],0)/3,3):(en ? 'incomplete measurement' : 'sin medición completa')}/></>}>
    {complete?<LineChart series={[{name:(en ? 'Observed accuracy' : 'Exactitud observada'),points}]} x={{label:(en ? 'Relative position' : 'Posición relativa'),domain:[0,1]}} y={{label:(en ? 'Accuracy' : 'Exactitud'),domain:[0,1]}} height={260}/>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{en ? "Not all runs for this configuration have been recorded yet." : "Esta configuración aún no tiene todas las ejecuciones registradas."}</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Only two selected SQuAD questions; this sample cannot yield a reliable interval. Results do not prove the model uses context or that a U-shaped curve exists." : "Solo dos preguntas elegidas de SQuAD; no hay intervalo fiable con esta muestra. Los resultados no prueban que el modelo use el contexto ni que exista una curva en U."}</p>
  </Widget>;
}
