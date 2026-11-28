import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, num} from '@/widgets/kit';

// DataComp-LM, tabla 5: OH-2.5 + ELI5, tres porcentajes retenidos, modelo 7B-1x.
const data=[
 {key:'10',core:41.0,mmlu:29.2,extended:21.4},
 {key:'15',core:39.8,mmlu:27.2,extended:21.5},
 {key:'20',core:38.7,mmlu:24.2,extended:20.3},
];
const metrics=[['core','Core'],['mmlu','MMLU'],['extended','Extended']] as const;
export default function DclmAblation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [selected,setSelected]=useState('10'),row=data.find(x=>x.key===selected)!;
 return <div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.8rem',marginTop:'1rem'}}>
  <h4 style={{margin:'0 0 .4rem'}}>{""}{tr("Ablación publicada, independiente de la muestra local")}{""}</h4>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("DataComp-LM entrenó modelos 7B-1x con documentos seleccionados por fastText OH-2.5 + ELI5. Elige uno de los tres porcentajes de documentos mejor puntuados que sí se evaluaron; no hay resultados interpolados.")}{""}</p>
  <Segmented label={tr("Porcentaje de documentos retenidos en DataComp-LM")} value={selected} onChange={setSelected} options={data.map(x=>({value:x.key,label:`Top ${x.key} %`}))}/>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:'.5rem',marginTop:'.8rem'}}>{metrics.map(([key,label],i)=><div key={key}><strong>{label}: {num(row[key],1)}</strong><div role="img" aria-label={`${label}${en ? ", top " : ", top "}${selected} %: ${num(row[key],1)}${en ? " points" : " puntos"}`} style={{height:'.8rem',background:'var(--surface-2)',marginTop:'.3rem'}}><div style={{height:'100%',width:`${row[key]}%`,background:`var(--viz-${i+1})`}}/></div><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Escala 0 a 100 puntos")}{""}</span></div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Core y Extended son medias de exactitud centrada en 22 y 53 tareas respectivamente; MMLU es exactitud con 5 ejemplos. Estos percentiles son fracciones de documentos del corpus del artículo, no umbrales numéricos del clasificador local ni fracciones de tokens. La tabla no informa aquí de pérdida: no se representa. Tres puntos de un protocolo no prueban una tendencia general ni una ventaja en otra muestra.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Fuente:")}{" "}<a href="https://arxiv.org/html/2406.11794">{""}{tr("Li y colaboradores, DataComp-LM, tablas 5 y sección 4.4")}{""}</a>.</p>
 </div>;
}
