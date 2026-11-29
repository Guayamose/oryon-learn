import TelevisionNetworksEnglish from './TelevisionNetworks.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Select, Readout, num } from '@/widgets/kit';
import raw from './tv-trained.json';

type Method='pixels'|'icm'|'rnd';
type Row={seed:number;step:number;pixels:{tv:number;normal:number};icm:{tv:number;normal:number};rnd:{tv:number;normal:number}};
const data=raw as {rows:Row[];paths:number[][][]};
const index:Record<Method,number>={pixels:0,icm:1,rnd:2};

/** Datos de redes realmente entrenadas; el recorrido usa las redes congeladas. */
function TelevisionNetworksSpanish(){
  const [method,setMethod]=useState<Method>('pixels'),[seed,setSeed]=useState('0'),[step,setStep]=useState('1000');
  const row=data.rows.find(r=>r.seed===Number(seed)&&r.step===Number(step))!;
  const counts=data.paths[Number(seed)][index[method]],errors=row[method];
  return <Widget hint="Compara errores de redes entrenadas y recorridos con el modelo final congelado. Las escalas de error difieren entre métodos." onReset={()=>{setMethod('pixels');setSeed('0');setStep('1000');}}
    controls={<><Segmented label="Modelo" value={method} onChange={setMethod} options={[{value:'pixels',label:'Píxeles'},{value:'icm',label:'ICM'},{value:'rnd',label:'RND'}]} /><Select label="Semilla" value={seed} onChange={setSeed} options={['0','1','2'].map(value=>({value,label:`Semilla ${value}`}))} /><Select label="Actualizaciones para el error" value={step} onChange={setStep} options={['0','100','300','1000'].map(value=>({value,label:value}))} /></>}
    readouts={<><Readout label="Error medio en TV" value={num(errors.tv,6)} /><Readout label="Error medio fuera de TV" value={num(errors.normal,6)} /><Readout label="Pasos en TV con modelo final" value={`${counts[12]} / 300`} /><Readout label="Casillas visitadas" value={`${counts.filter(x=>x>0).length} / 25`} /></>}>
    <div aria-label="Visitas del planificador con red congelada" style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:3,maxWidth:300,margin:'.7rem auto'}}>{counts.map((count,i)=><div key={i} style={{textAlign:'center',padding:'.5rem .1rem',borderRadius:'var(--r-sm)',background:i===12?'var(--brand-soft)':count?'var(--surface-3)':'var(--surface)',border:'1px solid var(--line)',color:'var(--ink)',fontSize:'var(--text-xs)'}}>{i===12?'TV ':''}{count}</div>)}</div>
    <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El mapa siempre corresponde a la red tras 1000 actualizaciones; el selector de actualizaciones cambia únicamente los errores medidos.</p>
  </Widget>;
}


export default function TelevisionNetworks({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <TelevisionNetworksEnglish /> : <TelevisionNetworksSpanish />;
}
