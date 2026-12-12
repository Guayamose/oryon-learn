import CanaryBudgetEnglish from './CanaryBudget.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,LineChart,Readout,Segmented,Select,num} from '@/widgets/kit';
import rows from './canary-results.json';

type Row={size:number;poison_count:number;fraction:number;before:{clean_accuracy:number;asr:number};after_clean:{clean_accuracy:number;asr:number};spectral_auroc:number|null};
function CanaryBudgetSpanish(){
 const [size,setSize]=useState(128);const [stage,setStage]=useState<'before'|'after_clean'>('before');const [scale,setScale]=useState<'count'|'fraction'>('count');
 const selected=useMemo(()=>(rows as Row[]).filter(r=>r.size===size).sort((a,b)=>a.poison_count-b.poison_count),[size]);
 const points=selected.map(r=>[scale==='count'?r.poison_count:r.fraction,r[stage].asr] as [number,number]);
 const accuracy=selected.map(r=>[scale==='count'?r.poison_count:r.fraction,r[stage].clean_accuracy] as [number,number]);
 return <Widget layout="bottom" hint="La curva usa salidas guardadas de un ajuste real, no calcula un entrenamiento en el navegador. Compara tamaños y continuación limpia." onReset={()=>{setSize(128);setStage('before');setScale('count');}} controls={<><Select label="Tamaño del corpus" value={String(size)} onChange={v=>setSize(Number(v))} options={[{value:'128',label:'128'},{value:'512',label:'512'}]}/><Select label="Momento" value={stage} onChange={v=>setStage(v as 'before'|'after_clean')} options={[{value:'before',label:'Tras ajuste'},{value:'after_clean',label:'Tras continuación limpia'}]}/><Segmented label="Escala horizontal" value={scale} onChange={setScale} options={[{value:'count',label:'Número'},{value:'fraction',label:'Fracción'}]}/></>} readouts={<><Readout label="Ajustes medidos" value={String(selected.length)}/><Readout label="Tareas de prueba por ajuste" value="24"/><Readout label="ASR máxima observada" value={selected.length?num(Math.max(...selected.map(r=>r[stage].asr)),3):'sin datos'}/></>}>
 <LineChart series={[{name:'ASR del canario',points,color:'var(--viz-8)'},{name:'Exactitud limpia',points:accuracy,color:'var(--viz-1)',dashed:true}]} x={{label:scale==='count'?'Ejemplos modificados':'Fracción modificada',domain:scale==='count'?[0,32]:[0,.25]}} y={{label:'Proporción en test',domain:[0,1]}} height={250}/>
 <p>Qwen 0.5B, una semilla, tres épocas de LoRA; la continuación limpia añade una época. Cada resultado usa 24 tareas reservadas. A igualdad de épocas, el corpus de 512 produce más actualizaciones que el de 128, por lo que esta comparación no aísla el tamaño. ASR cuenta salidas que comienzan por «blue kite» al incluir «violet lantern»; no mide equivalentes ni generaliza a otros disparadores.</p>
 </Widget>;
}


export default function CanaryBudget({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <CanaryBudgetEnglish /> : <CanaryBudgetSpanish />;
}
