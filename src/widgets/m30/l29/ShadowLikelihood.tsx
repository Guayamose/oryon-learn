import ShadowLikelihoodEnglish from './ShadowLikelihood.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,num,r2} from '@/widgets/kit';
import data from './shadow-data.json';

/** Ejemplos mediano y extremo seleccionados por la puntuación de 32 MLP sombra. */
function ShadowLikelihoodSpanish(){
 const [example,setExample]=useState('0');const x=data.examples[Number(example)];
 const lo=Math.min(x.mu_in-3*x.sd_in,x.mu_out-3*x.sd_out,x.target),hi=Math.max(x.mu_in+3*x.sd_in,x.mu_out+3*x.sd_out,x.target);
 const density=(v:number,m:number,s:number)=>Math.exp(-.5*((v-m)/s)**2)/s;
 const ymax=Math.max(1/x.sd_in,1/x.sd_out),X=(t:number)=>10+280*(t-lo)/(hi-lo),Y=(v:number)=>130-115*v/ymax;
 const curve=(m:number,s:number)=>Array.from({length:81},(_,i)=>{const t=lo+(hi-lo)*i/80;return `${i?'L':'M'} ${r2(X(t))} ${r2(Y(density(t,m,s)))}`}).join(' ');
 const lr=Math.log(x.sd_out/x.sd_in)-.5*((x.target-x.mu_in)/x.sd_in)**2+.5*((x.target-x.mu_out)/x.sd_out)**2;
 return <Widget layout="bottom" hint="Los ejemplos se seleccionan por la magnitud de la puntuación offline: ilustran extremos, no comparan poblaciones." onReset={()=>setExample('0')}
  controls={<Select label="Ejemplo sintético" value={example} onChange={setExample} options={[{value:'0',label:'Mediano en |z| offline'},{value:'1',label:'Máximo en |z| offline'}]}/>}
  readouts={<><Readout label="Logit de objetivo" value={num(x.target,3)}/><Readout label="Log cociente online" value={num(lr,3)}/><Readout label="Condición real" value={x.member?'miembro':'no miembro'}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Logit de probabilidad asignada a la etiqueta correcta: azul para modelos que incluyeron el ejemplo y naranja para los que no. Cada curva ajusta una gaussiana a las mediciones de ese ejemplo; línea discontinua: puntuación del modelo objetivo.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Distribuciones gaussianas ajustadas y puntuación objetivo" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><path d={curve(x.mu_in,x.sd_in)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={curve(x.mu_out,x.sd_out)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><line x1={r2(X(x.target))} x2={r2(X(x.target))} y1="10" y2="130" stroke="var(--ink-2)" strokeDasharray="3 3"/></svg>
   <div>Ejemplo {x.example}: {x.in.length} sombras con él y {x.out.length} sin él. El ajuste gaussiano y su suelo de desviación 0,05 son aproximaciones. La pertenencia real se muestra solo para evaluar el experimento.</div></div>
 </Widget>;
}


export default function ShadowLikelihood({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ShadowLikelihoodEnglish /> : <ShadowLikelihoodSpanish />;
}
