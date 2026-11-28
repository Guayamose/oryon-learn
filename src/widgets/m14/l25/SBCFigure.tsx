import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget,BarChart,Segmented,Readout } from '@/widgets/kit';
import hist from './sbc_results.json';
type Mode='correct'|'narrow'|'wide'|'wrong';
export default function SBCFigure({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [mode,setMode]=useState<Mode>('correct'),values=hist[mode];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'2000 simulated datasets and 100 posterior draws per repetition. Correct uses the exact normal posterior; other modes inject explicit errors.':'2000 datos simulados y 100 muestras posteriores por repetición. Correcto usa la posterior normal exacta; los otros modos inyectan errores explícitos.'} onReset={()=>setMode('correct')} controls={<Segmented label={en?'Inference':'Inferencia'} value={mode} onChange={setMode} options={[{value:'correct',label:en?'Correct':'Correcta'},{value:'narrow',label:en?'Too narrow':'Muy estrecha'},{value:'wide',label:en?'Too wide':'Muy ancha'},{value:'wrong',label:en?'Different prior':'Prior distinto'}]}/>} readouts={<><Readout label={en?'Repetitions':'Repeticiones'} value="2000"/><Readout label={en?'Expected per bin':'Esperado por intervalo'} value="≈ 200"/></>}>
 <BarChart data={values.map((value,i)=>({label:String(i+1),value}))} height={260} y={{label:en?'Frequency':'Frecuencia'}} />
 </Widget>;
}
