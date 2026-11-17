import {useState} from 'react';
import {Widget,Select,Readout,LineChart,num} from '@/widgets/kit';
import evaluation from './evaluation.json';
import training from './training.json';
export default function EloProgress(){const [axis,setAxis]=useState('partidas'),[order,setOrder]=useState('final');
 const sign=order==='final'?1:-1,end=axis==='partidas'?training.history.reduce((n,x)=>n+x.games,0):training.history.at(-1)!.total_seconds;
 const value=sign*evaluation.elo_difference,interval=evaluation.bootstrap_95,lo=interval?(sign===1?interval[0]:-interval[1]):null,hi=interval?(sign===1?interval[1]:-interval[0]):null;
 const series=[{name:'Diferencia Elo',points:[[0,0],[end,value]] as [number,number][],color:'var(--viz-1)'},...(lo===null||hi===null?[]:[{name:'Bootstrap inferior',points:[[0,0],[end,lo]] as [number,number][],color:'var(--ink-2)'},{name:'Bootstrap superior',points:[[0,0],[end,hi]] as [number,number][],color:'var(--viz-2)'}])];
 return <Widget hint="Solo hay dos checkpoints; las líneas los unen sin medir valores intermedios. El bootstrap final usa dos parejas y es muy inestable."
 onReset={()=>{setAxis('partidas');setOrder('final')}} controls={<><Select label="Eje horizontal" value={axis} onChange={setAxis} options={[{value:'partidas',label:'Partidas de autojuego'},{value:'tiempo',label:'Segundos transcurridos'}]}/><Select label="Comparación" value={order} onChange={setOrder} options={[{value:'final',label:'Final frente a inicial'},{value:'inicial',label:'Inicial frente a final'}]}/></>}
 readouts={<><Readout label="Puntos final / inicial" value="3 / 1"/><Readout label="Diferencia estimada" value={num(value,1)+' Elo'}/><Readout label="Bootstrap por pareja" value={lo===null?'degenerado':num(lo,1)+' a '+num(hi!,1)}/></>}>
 <LineChart series={series} x={{label:axis==='partidas'?'partidas':'segundos'}} y={{label:'diferencia Elo'}} height={280}/></Widget>;
}
