import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const states=[
 {message:'No hay peticiones activas.',tables:[] as [string,string][],blocks:[] as [string,string,number][]},
 {message:'Llega A y escribe tres tokens en un bloque de capacidad cuatro.',tables:[['A','X']] as [string,string][],blocks:[['X','1 2 3',1]] as [string,string,number][]},
 {message:'Se bifurca A en B. Ambas tablas apuntan a X y su contador sube a dos.',tables:[['A','X'],['B','X']] as [string,string][],blocks:[['X','1 2 3',2]] as [string,string,number][]},
 {message:'A quiere escribir en X compartido: copia X a Y y escribe 4 en Y.',tables:[['A','Y'],['B','X']] as [string,string][],blocks:[['X','1 2 3',1],['Y','1 2 3 4',1]] as [string,string,number][]},
 {message:'B escribe 5 en su bloque X, ya privado. No necesita otra copia.',tables:[['A','Y'],['B','X']] as [string,string][],blocks:[['X','1 2 3 5',1],['Y','1 2 3 4',1]] as [string,string,number][]},
 {message:'A termina y libera Y; B sigue leyendo X.',tables:[['B','X']] as [string,string][],blocks:[['X','1 2 3 5',1]] as [string,string,number][]}
];
export default function Allocator({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const messagesEn = ['No active requests.', 'A arrives and writes three tokens into a block of capacity four.', 'A forks into B. Both tables point to X and its reference count rises to two.', 'A needs to write shared X: it copies X to Y and writes 4 in Y.', 'B writes 5 to its now-private block X. No additional copy is needed.', 'A finishes and releases Y; B continues reading X.'];
  const [step,S]=useState(1),s=states[step];return <Widget locale={locale} hint={tr("Ejemplo de bloques de cuatro tokens. Las referencias cuentan tablas activas; los nombres de bloque son físicos.", "Example with four-token blocks. References count active tables; block names are physical.")} onReset={()=>S(1)} controls={<Slider label={tr("Paso del recorrido", "Sequence step")} value={step} min={0} max={5} step={1} onChange={S}/>} readouts={<><Readout label={tr("Peticiones activas", "Active requests")} value={num(s.tables.length,0)}/><Readout label={tr("Bloques ocupados", "Occupied blocks")} value={num(s.blocks.length,0)}/></>}><div style={{padding:'1rem'}}><p>{en ? messagesEn[step] : s.message}</p><strong>{tr("Tablas", "Tables")}</strong>{s.tables.length?s.tables.map(([name,id])=><div key={name} style={{padding:'.3rem 0'}}>{name} → <span style={{padding:'.2rem .5rem',background:'var(--viz-1)',color:'white',borderRadius:3}}>{id}</span></div>):<p>{tr("Vacías", "Empty")}</p>}<strong>{tr("Bloques físicos", "Physical blocks")}</strong><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}>{s.blocks.map(([id,tokens,refs])=><div key={id} style={{padding:'.6rem',background:'var(--surface-2)',borderLeft:'4px solid var(--viz-2)'}}><strong>{id}</strong> · refs {refs}<br/>{tokens}</div>)}</div></div></Widget>}
