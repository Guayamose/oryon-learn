import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
import data from './visual-data.json';
type Mode='full'|'reduced';
export default function SchurStructure(){
 const [mode,setMode]=useState<Mode>('full');const s=data.schur;const matrix=s[mode];const n=matrix.length;const cell=300/n;
 return <Widget layout="bottom" hint="El sistema usa dos cámaras de seis parámetros y cinco puntos de tres; los puntos no comparten factores entre sí." onReset={()=>setMode('full')}
  controls={<Segmented label="Sistema" value={mode} onChange={setMode} options={[{value:'full',label:'Completo'},{value:'reduced',label:'Cámaras tras Schur'}]}/>}
  readouts={<><Readout label="Dimensión" value={`${n} × ${n}`}/><Readout label="Diferencia de soluciones" value={s.difference.toExponential(1)}/></>}>
  <svg viewBox="0 0 320 320" role="img" aria-label="Patrón del sistema normal o del complemento de Schur" style={{width:'100%',maxHeight:350}}>
   {matrix.flatMap((row,i)=>row.map((v,j)=><rect key={`${i}-${j}`} x={10+j*cell} y={10+i*cell} width={cell-.5} height={cell-.5} fill={v?'var(--viz-1)':'var(--surface-2)'}/>))}
   {mode==='full'&&<><line x1={10+12*cell} y1="10" x2={10+12*cell} y2="310" stroke="var(--viz-5)" strokeWidth="2"/><line x1="10" y1={10+12*cell} x2="310" y2={10+12*cell} stroke="var(--viz-5)" strokeWidth="2"/></>}
  </svg>
  <p>El bloque de cámaras ocupa las primeras 12 filas y columnas. La reducción elimina los 15 parámetros de puntos; ambos resultados se cotejaron con resolución densa.</p>
 </Widget>;
}
