import { useState } from 'react';
import { Widget,BarChart,Segmented,Readout } from '@/widgets/kit';
import hist from './sbc_results.json';
type Mode='correct'|'narrow'|'wide'|'wrong';
export default function SBCFigure(){
 const [mode,setMode]=useState<Mode>('correct'),values=hist[mode];
 return <Widget layout="bottom" hint="2000 datos simulados y 100 muestras posteriores por repetición. Correcto usa la posterior normal exacta; los otros modos inyectan errores explícitos." onReset={()=>setMode('correct')} controls={<Segmented label="Inferencia" value={mode} onChange={setMode} options={[{value:'correct',label:'Correcta'},{value:'narrow',label:'Muy estrecha'},{value:'wide',label:'Muy ancha'},{value:'wrong',label:'Prior distinto'}]}/>} readouts={<><Readout label="Repeticiones" value="2000"/><Readout label="Esperado por intervalo" value="≈ 200"/></>}>
 <BarChart data={values.map((value,i)=>({label:String(i+1),value}))} height={260} y={{label:'Frecuencia'}} />
 </Widget>;
}
