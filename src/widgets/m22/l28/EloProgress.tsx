import {useState} from 'react';
import {Widget,Select,Readout,LineChart,num} from '@/widgets/kit';
import evaluation from './evaluation.json';
import training from './training.json';
export default function EloProgress({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [axis,setAxis]=useState('partidas'),[order,setOrder]=useState('final');
 const sign=order==='final'?1:-1,end=axis==='partidas'?training.history.reduce((n,x)=>n+x.games,0):training.history.at(-1)!.total_seconds;
 const value=sign*evaluation.elo_difference,interval=evaluation.bootstrap_95,lo=interval?(sign===1?interval[0]:-interval[1]):null,hi=interval?(sign===1?interval[1]:-interval[0]):null;
 const series=[{name:en?"Elo difference":"Diferencia Elo",points:[[0,0],[end,value]] as [number,number][],color:'var(--viz-1)'},...(lo===null||hi===null?[]:[{name:en?"Lower bootstrap":"Bootstrap inferior",points:[[0,0],[end,lo]] as [number,number][],color:'var(--ink-2)'},{name:en?"Upper bootstrap":"Bootstrap superior",points:[[0,0],[end,hi]] as [number,number][],color:'var(--viz-2)'}])];
 return <Widget locale={locale} hint={en?"Only two checkpoints exist; lines connect them without measuring intermediate values. The final bootstrap uses two pairs and is very unstable.":"Solo hay dos checkpoints; las líneas los unen sin medir valores intermedios. El bootstrap final usa dos parejas y es muy inestable."}
 onReset={()=>{setAxis('partidas');setOrder('final')}} controls={<><Select label={en?"Horizontal axis":"Eje horizontal"} value={axis} onChange={setAxis} options={[{value:'partidas',label:en?"Self-play games":"Partidas de autojuego"},{value:'tiempo',label:en?"Elapsed seconds":"Segundos transcurridos"}]}/><Select label={en?"Comparison":"Comparación"} value={order} onChange={setOrder} options={[{value:'final',label:en?"Final versus initial":"Final frente a inicial"},{value:'inicial',label:en?"Initial versus final":"Inicial frente a final"}]}/></>}
 readouts={<><Readout label={en?"Points final / initial":"Puntos final / inicial"} value="3 / 1"/><Readout label={en?"Estimated difference":"Diferencia estimada"} value={num(value,1)+' Elo'}/><Readout label={en?"Bootstrap by pair":"Bootstrap por pareja"} value={lo===null?(en?'degenerate':'degenerado'):num(lo,1)+(en?' to ':' a ')+num(hi!,1)}/></>}>
 <LineChart series={series} x={{label:axis==='partidas'?(en?'games':'partidas'):(en?'seconds':'segundos')}} y={{label:en?'Elo difference':'diferencia Elo'}} height={280}/></Widget>;
}
