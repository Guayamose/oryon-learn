import {useState} from 'react';
import {Widget,Segmented,Readout,LineChart,num} from '@/widgets/kit';
import {positionData} from './positionData';

/** Datos medidos en dos preguntas SQuAD; no se impone ninguna forma de curva. */
export default function Position(){
  const [model,setModel]=useState('1.5b'),[kind,setKind]=useState('aleatorio'),[k,setK]=useState('10');
  const rows=positionData.filter(x=>x.model===model&&x.kind===kind&&x.k===Number(k));
  const places=[1,Math.floor((Number(k)-1)/2)+1,Number(k)];
  const complete=places.every(p=>rows.filter(x=>x.position===p).length===2);
  const points=places.map(p=>{const matches=rows.filter(x=>x.position===p);return [(p-1)/(Number(k)-1),matches.length?matches.filter(x=>x.exact).length/matches.length:0] as [number,number]});
  return <Widget layout="bottom" hint="Dos preguntas, tres posiciones y distractores del mismo corpus. Una respuesta correcta no demuestra que el modelo haya usado el pasaje." onReset={()=>{setModel('1.5b');setKind('aleatorio');setK('10');}}
    controls={<><Segmented label="Modelo" value={model} onChange={setModel} options={[{value:'1.5b',label:'1,5B'},{value:'7b-nf4',label:'7B NF4'}]}/><Segmented label="Distractores" value={kind} onChange={setKind} options={[{value:'aleatorio',label:'Aleatorios'},{value:'recuperado',label:'Recuperados'}]}/><Segmented label="Pasajes" value={k} onChange={setK} options={[{value:'10',label:'10'},{value:'20',label:'20'}]}/></>}
    readouts={<><Readout label="Preguntas" value="2"/><Readout label="Posiciones" value={places.join(', ')}/><Readout label="Exactitud media" value={complete?num(points.reduce((s,p)=>s+p[1],0)/3,3):'sin medición completa'}/></>}>
    {complete?<LineChart series={[{name:'Exactitud observada',points}]} x={{label:'Posición relativa',domain:[0,1]}} y={{label:'Exactitud',domain:[0,1]}} height={260}/>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>Esta configuración aún no tiene todas las ejecuciones registradas.</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Solo dos preguntas elegidas de SQuAD; no hay intervalo fiable con esta muestra. Los resultados no prueban que el modelo use el contexto ni que exista una curva en U.</p>
  </Widget>;
}
