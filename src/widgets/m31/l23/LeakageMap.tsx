import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';
const items=[
 ['L1.1 Sin test','Se evalúa con las mismas muestras del entrenamiento.','Reservar muestras antes de ajustar.'],
 ['L1.2 Preprocesamiento conjunto','La imputación usa estadísticas de entrenamiento y test.','Ajustar la imputación solo en entrenamiento.'],
 ['L1.3 Selección de variables','Se eligen variables con etiquetas del conjunto de test.','Seleccionar dentro de cada partición de entrenamiento.'],
 ['L1.4 Duplicados','La misma imagen aparece en entrenamiento y test.','Comparar hashes y duplicados aproximados antes de dividir.'],
 ['L2 Variable ilegítima','Se usa un tratamiento posterior al diagnóstico para predecirlo.','Comprobar disponibilidad y legitimidad al momento de predecir.'],
 ['L3.1 Temporal','Se predice el pasado con datos de entrenamiento futuros.','Separar cronológicamente según el uso previsto.'],
 ['L3.2 Dependencia','Imágenes del mismo paciente aparecen en ambas particiones para predecir pacientes nuevos.','Separar por paciente o unidad relevante.'],
 ['L3.3 Sesgo de muestreo','Se evalúa solo en casos fáciles y se afirma rendimiento en todos.','Evaluar una muestra representativa de la población objetivo.']
];
export default function LeakageMap({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [index,setIndex]=useState(0);return <Widget locale={locale} layout="bottom" hint={tr("Ejemplos esquemáticos: el tamaño y hasta la dirección del sesgo dependen del estudio; no se puede asignar una inflación universal.")} onReset={()=>setIndex(0)} readouts={<Readout label={tr("Tipo")} value={items[index][0].split(' ')[0]}/> }>
 <label>{""}{tr("Tipo de fuga")}{" "}<select value={index} onChange={e=>setIndex(Number(e.target.value))}>{items.map((x,i)=><option value={i} key={x[0]}>{tr(x[0])}</option>)}</select></label>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:'.6rem',marginTop:'.75rem'}}>{[[0,1,2,3],[4],[5,6,7]].map((group,j)=><section key={j} style={{border:'1px solid var(--line)',padding:'.5rem',borderRadius:'.4rem'}}><strong>{[tr("L1 Separación"),'L2 Variables',tr("L3 Distribución")][j]}</strong>{group.map(i=><button key={i} type="button" aria-pressed={index===i} onClick={()=>setIndex(i)} style={{display:'block',width:'100%',textAlign:'left',marginTop:'.3rem',padding:'.35rem',border:'1px solid var(--line)',background:index===i?'rgba(53,132,215,.3)':'var(--surface)',color:'var(--ink)'}}>{tr(items[i][0])}</button>)}</section>)}</div>
 <p><strong>{""}{tr("Ejemplo:")}{""}</strong> {tr(items[index][1])}</p><p><strong>{""}{tr("Comprobación:")}{""}</strong> {tr(items[index][2])}</p><p>{""}{tr("La estimación suele ser demasiado optimista, pero el efecto concreto requiere medirlo.")}{""}</p>
 </Widget>;}
