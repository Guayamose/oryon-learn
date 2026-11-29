import AuditBoundEnglish from './AuditBound.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,num,pct} from '@/widgets/kit';
import rows from './audit-data.json';

/** Cotas de Clopper-Pearson calculadas para conteos hipotéticos. */
function AuditBoundSpanish(){
 const [n,setN]=useState('1000');const row=rows.find(x=>x.n===Number(n))??rows[1];
 return <Widget layout="bottom" hint="Los conteos son hipotéticos y el umbral está fijado antes de medir; el cálculo no audita un modelo real." onReset={()=>setN('1000')}
  controls={<Select label="Ensayos por condición" value={n} onChange={setN} options={['100','1000','10000','100000'].map(value=>({value,label:value}))}/>}
  readouts={<><Readout label="TP y FP" value={`${row.tp}/${row.n} · ${row.fp}/${row.n}`}/><Readout label="Límite inferior TPR" value={pct(row.tpr_lower)}/><Readout label="Límite superior FPR" value={pct(row.fpr_upper)}/><Readout label="ε inferior con confianza" value={num(row.epsilon_lower,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>Conteos construidos con TPR observada 20 % y FPR observada 1 %. La referencia ε=ln(20)≈2,996 es el valor exacto de un mecanismo binario hipotético con esas tasas y δ=0, no una garantía de un entrenamiento.</div>
   <div>Se combinan una cota unilateral inferior para TPR y otra superior para FPR de Clopper-Pearson al 97,5 % cada una: por unión, cobertura conjunta al menos 95 % bajo ensayos binomiales independientes y umbral prefijado.</div>
   <div>La cota de ε toma el máximo de cero, ln(TPR inferior/FPR superior) y ln((1−FPR superior)/(1−TPR inferior)). Más ensayos estrechan estos intervalos en esta tabla; un ataque débil no demuestra privacidad.</div></div>
 </Widget>;
}


export default function AuditBound({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <AuditBoundEnglish /> : <AuditBoundSpanish />;
}
