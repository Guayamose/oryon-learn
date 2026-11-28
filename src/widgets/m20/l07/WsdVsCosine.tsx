import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, Slider, Widget, num, useNarrow} from '@/widgets/kit';
import data from './wsd-published.json';

type Point = number[];
const runs = ['Cosine (baseline)', 'WSD, decay 10%', 'WSD, decay 20%'] as const;
const names = ['Coseno', 'WSD, descenso 10 %', 'WSD, descenso 20 %'];
const loss = data.loss as Record<string, Point[]>;
const nearest = (points:Point[], token:number) => points.reduce((a,b)=>Math.abs(b[0]-token)<Math.abs(a[0]-token)?b:a);
const X = (t:number)=>58+490*(t-1)/46.2;
const Y = (v:number)=>220-180*(v-2)/3;
const scheduleX = (t:number)=>58+490*t;
const scheduleY = (v:number)=>438-120*v;
const source = 'https://huggingface.co/spaces/HuggingFaceTB/smol-training-playbook/blob/32a5444eda2a18d4f3e3ab63f49128ad54d35528/app/src/content/article.mdx';

export default function WsdVsCosine({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [query,setQuery]=useState(30),[finish,setFinish]=useState(80),[which,setWhich]=useState<'10'|'20'>('20');
 const narrow=useNarrow();
 const selected=which==='10'?1:2;
 const lines=[0,selected];
 const points=lines.map(i=>nearest(loss[runs[i]].filter(p=>p[0]>=1e9),query*1e9));
 const stable=finish/100;
 const cosine=(t:number)=>t<.05?t/.05:.1+.9*(1+Math.cos(Math.PI*(t-.05)/.95))/2;
 const wsd=(t:number)=>t<.05?t/.05:t<=stable?1:.1+.9*(1-(t-stable)/(1-stable));
 const path=(fn:(t:number)=>number)=>Array.from({length:101},(_,i)=>`${scheduleX(i/100)},${scheduleY(fn(i/100))}`).join(' ');
 return <Widget locale={locale} layout="bottom" hint={tr("Compara pérdidas publicadas y después explora cómo cambiaría un calendario explícito.")} onReset={()=>{setQuery(30);setFinish(80);setWhich('20');}} controls={<>
  <Segmented label={tr("Experimento publicado")} value={which} onChange={setWhich} options={[{value:'10',label:'WSD 10 %'},{value:'20',label:'WSD 20 %'}]}/>
  <Slider label={tr("Consulta de pérdida")} value={query} min={1} max={47} step={.5} onChange={setQuery} format={x=>`${num(x,1)} G tokens`}/>
  <Slider label={tr("Fin de meseta")} value={finish} min={40} max={90} step={5} onChange={setFinish} format={x=>`${x} %`}/>
 </>} readouts={<>{points.map((p,i)=><div key={i}><span>{names[lines[i]]}</span><br/><strong>{num(p[1],3)}</strong><br/><span>{num(p[0]/1e9,3)} {" "}{tr("mil millones de tokens")}{""}</span></div>)}</>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Pérdidas publicadas para modelos de 1.000 millones de parámetros. Cada lectura usa el punto medido más próximo al token elegido y muestra su posición real. La curva representa muestras originales sin suavizar; el primer millardo queda fuera del gráfico para mostrar la zona posterior con detalle.")}{""}</p>
  <svg viewBox="0 0 580 465" role="img" aria-label={tr("Pérdidas publicadas para coseno y WSD, seguidas de un ejemplo matemático de sus calendarios")} style={{display:'block',width:'100%',height:'auto'}}>
   {[2,3,4,5].map(v=><g key={v}><line x1="58" x2="548" y1={Y(v)} y2={Y(v)} stroke="var(--line)"/><text x="50" y={Y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{v}</text></g>)}
   {[1,10,20,30,40,47].map(v=><text key={v} x={X(v)} y="241" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{v}</text>)}
   <defs><clipPath id="wsd-loss-window"><rect x="58" y="40" width="490" height="180"/></clipPath></defs>
   <g clipPath="url(#wsd-loss-window)">{lines.map((i,k)=><polyline key={i} points={loss[runs[i]].filter(p=>p[0]>=1e9).map(p=>`${X(p[0]/1e9)},${Y(p[1])}`).join(' ')} fill="none" stroke={`var(--viz-${k+1})`} strokeWidth="2"/>)}</g>
   {points.map((p,k)=><circle key={k} cx={X(p[0]/1e9)} cy={Y(p[1])} r="5" fill={`var(--viz-${k+1})`}><title>{`${names[lines[k]]}: ${num(p[1],3)} a ${num(p[0]/1e9,3)}${en ? " billion tokens" : " mil millones de tokens"}`}</title></circle>)}
   <text x="303" y="265" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{""}{tr("Tokens procesados, en miles de millones")}{""}</text>
   <text x="58" y="302" fill="var(--ink)" fontSize={narrow?17:14}>{""}{tr("Ejemplo matemático de tasas relativas")}{""}</text>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="548" y1={scheduleY(v)} y2={scheduleY(v)} stroke="var(--line)"/><text x="50" y={scheduleY(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{v}</text></g>)}
   <polyline points={path(cosine)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   <polyline points={path(wsd)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>
   <line x1={scheduleX(stable)} x2={scheduleX(stable)} y1="318" y2="438" stroke="var(--ink-2)" strokeDasharray="4 4"/>
   <text x="58" y="458" fill="var(--ink-2)" fontSize={narrow?16:12}>0 %</text><text x="548" y="458" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{""}{tr("100 % del presupuesto")}{""}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> {" "}{tr("Coseno ·")}{" "}<span style={{color:'var(--viz-2)'}}>●</span> {" "}{tr("WSD. La línea entre puntos solo facilita la lectura. Los experimentos publicados tienen presupuestos parecidos, pero sus registros no demuestran que partan del mismo checkpoint. El control de la meseta modifica solo el ejemplo inferior, no las mediciones superiores.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En el ejemplo, ambos calendarios calientan linealmente durante el 5 %, alcanzan tasa relativa 1 y terminan en 0,1; WSD mantiene la tasa máxima hasta el porcentaje elegido y desciende linealmente. Es una definición ilustrativa, no el calendario reconstruido de los experimentos ni una predicción de pérdida.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Datos:")}{" "}<a href={source}>{""}{tr("The Smol Training Playbook, Hugging Face y Thibaud Frere")}{""}</a>{""}{tr(", revisión fija")}{" "}{data.revision.slice(0,8)}{""}{tr(", licencia")}{" "}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>{""}{tr(". CSV convertido a JSON sin suavizado; el código de preparación conserva hashes y procedencia. El presupuesto descrito es nominalmente 45 mil millones de tokens y los puntos finales registrados se sitúan cerca de 47 mil millones.")}{""}</p>
 </Widget>;
}
