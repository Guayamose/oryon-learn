import FederatedMethodsEnglish from './FederatedMethods.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,pct,r2} from '@/widgets/kit';
import data from './federated-data.json';
type Method='avg'|'prox'|'scaffold'|'dp';
function FederatedMethodsSpanish(){
 const [method,setMethod]=useState<Method>('avg'),[round,setRound]=useState('50');const rows=data.rows[method],selected=rows.find(x=>x.round===Number(round))??rows[0];
 const path=rows.map((x,i)=>`${i?'L':'M'} ${r2(10+280*(x.round-1)/49)} ${r2(130-120*x.mean)}`).join(' ');
 return <Widget layout="bottom" hint="Clientes artificiales y una semilla: las diferencias pequeñas no establecen superioridad general de un método." onReset={()=>{setMethod('avg');setRound('50');}}
  controls={<><Select label="Método" value={method} onChange={v=>setMethod(v as Method)} options={[{value:'avg',label:'FedAvg'},{value:'prox',label:'FedProx'},{value:'scaffold',label:'SCAFFOLD'},{value:'dp',label:'FedAvg con ruido por usuario'}]}/><Select label="Ronda registrada" value={round} onChange={setRound} options={['1','5','10','20','50'].map(value=>({value,label:value}))}/></>}
  readouts={<><Readout label="Exactitud media" value={pct(selected.mean)}/>{selected.per_client.map((v,i)=><Readout key={i} label={`Cliente ${i+1}`} value={pct(v)}/>)}</>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Cuatro clientes con datos sintéticos heterogéneos, 100 ejemplos de entrenamiento y 1000 de test por cliente. Cinco pasos locales y participación completa en cada ronda.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Exactitud media por ronda" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/><path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx={r2(10+280*(selected.round-1)/49)} cy={r2(130-120*selected.mean)} r="4" fill="var(--viz-4)"/></svg>
   <div>Horizontal: rondas de 1 a 50; vertical: exactitud media de 0 a 1. Se muestran también las exactitudes por cliente. En la opción con ruido se recorta cada actualización de usuario a 0,2 y se suma ruido de desviación 0,24 antes de dividir por cuatro.</div></div>
 </Widget>;
}


export default function FederatedMethods({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <FederatedMethodsEnglish /> : <FederatedMethodsSpanish />;
}
