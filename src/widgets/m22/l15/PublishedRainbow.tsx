import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Segmented,Slider,Widget,num,useNarrow} from '@/widgets/kit';
import published from './rainbow-published-digitized.json';

type Point=[number,number];
const data=published.series as unknown as Record<string,Point[]>;
const labels:Record<string,string>={sin_double:'Sin Double Q',sin_per:'Sin replay priorizado',sin_dueling:'Sin dueling',un_paso:'Sin retorno multietapa',sin_distribucion:'Sin distribución',sin_noisy:'Sin ruido aprendido'};
function nearest(points:Point[],x:number){return points.reduce((best,p)=>Math.abs(p[0]-x)<Math.abs(best[0]-x)?p:best)}
export default function PublishedRainbow({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en'; const shownLabels:Record<string,string>=en?{sin_double:"Without Double Q",sin_per:"Without prioritized replay",sin_dueling:"Without dueling",un_paso:"Without multi-step return",sin_distribucion:"Without distribution",sin_noisy:"Without learned noise"}:labels;
 const narrow=useNarrow();
 const [ablation,setAblation]=useState('sin_per'),[frame,setFrame]=useState(100);
 const keys=['rainbow',ablation,'dqn'],x=(v:number)=>55+455*v/200,y=(v:number)=>220-165*v/240;
 const rows=keys.map(key=>({key,points:data[key],point:nearest(data[key],frame)}));
 return <Widget locale={localeOverride} layout="bottom" hint={en?"Change the ablation and compare the published median at a point in training.":"Cambia la ablación y compara la mediana publicada en un momento del entrenamiento."}
  onReset={()=>{setAblation('sin_per');setFrame(100)}}
  controls={<><Segmented label={en?"Removed component":"Componente retirado"} value={ablation} onChange={setAblation} options={Object.entries(shownLabels).map(([value,label])=>({value,label}))}/><Slider label={en?"Millions of frames":"Millones de fotogramas"} value={frame} min={1} max={200} step={1} onChange={setFrame}/></>}
  readouts={rows.map(row=><div key={row.key}>{row.key==='rainbow'?'Rainbow':row.key==='dqn'?'DQN':shownLabels[row.key]}<br/><strong>≈ {num(row.point[1],0)} %</strong><br/><span>{en?"at":"en"} {num(row.point[0],0)} M</span></div>)}>
  <svg viewBox="0 0 555 265" role="img" aria-label={en?"Normalized median of Rainbow, DQN and a variant without one component":"Mediana normalizada de Rainbow, DQN y una variante sin un componente"} style={{width:'100%',height:'auto'}}>
   {[0,100,200].map(v=><g key={v}><line x1="55" x2="510" y1={y(v)} y2={y(v)} stroke="var(--viz-grid)"/><text x="48" y={y(v)+4} textAnchor="end" fontSize={narrow?20:13} fill="var(--ink-2)">{v} %</text></g>)}
   {rows.map((row,i)=><polyline key={row.key} points={row.points.map(p=>x(p[0])+','+y(p[1])).join(' ')} fill="none" stroke={'var(--viz-'+(i+1)+')'} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 4':undefined}/>)}
   <line x1={x(frame)} x2={x(frame)} y1="55" y2="220" stroke="var(--ink-2)" strokeDasharray="3 4"/>
   <text x="55" y="245" fontSize={narrow?20:13} fill="var(--ink-2)">0</text><text x="510" y="245" textAnchor="end" fontSize={narrow?20:13} fill="var(--ink-2)">{en?"200 million frames":"200 millones de fotogramas"}</text>
  </svg>
  <div style={{display:'flex',gap:16,flexWrap:'wrap',color:'var(--ink)',fontSize:'var(--text-sm)'}}>{rows.map((row,i)=><span key={row.key}><span aria-hidden="true" style={{display:'inline-block',width:12,height:12,marginRight:5,background:'var(--viz-'+(i+1)+')'}}/>{row.key==='rainbow'?'Rainbow':row.key==='dqn'?'DQN':shownLabels[row.key]}</span>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?"Median human-normalized score across 57 games. Curves digitized from the vector traces in figure 3 of ":"Mediana de puntuación normalizada por humanos en 57 juegos. Curvas digitalizadas desde los trazos vectoriales de la figura 3 de "}<a href="https://arxiv.org/pdf/1710.02298">{en?"Hessel et al.":"Hessel y colaboradores"}</a>{en?", page 6: these approximate the graph, not the original records. The paper smooths each curve with a five-point moving average. Digitization calibrates coordinates using axes from 0 to 200 million frames and 0%, 100% and 200% marks; do not interpret small differences as exact measurements or statistical uncertainty.":", página 6: son aproximaciones al gráfico, no los registros originales. El artículo suaviza cada curva con una media móvil de cinco puntos. La digitalización calibra las coordenadas usando los ejes de 0 a 200 millones de fotogramas y las marcas 0 %, 100 % y 200 %; no interpretes diferencias pequeñas como medidas exactas ni como incertidumbre estadística."}</p>
 </Widget>
}
