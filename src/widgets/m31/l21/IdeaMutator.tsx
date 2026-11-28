import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';

const papers=[{name:'AdamW',fact:'La penalización L2 y el weight decay no son equivalentes en Adam.',question:'¿Qué cambia al separar el decaimiento en otro optimizador adaptativo?'},{name:'Lottery Ticket',fact:'El trabajo estudia subredes y su inicialización en arquitecturas y tareas concretas.',question:'¿Se mantiene el efecto de la inicialización en otra tarea o régimen?'},{name:'Grokking',fact:'Se observa generalización tardía en tareas algorítmicas pequeñas.',question:'¿Qué cambia al variar el tamaño de datos en una tarea concreta?'}];
const operators=['Quitar un supuesto','Cambiar escala','Invertir objetivo','Combinar métodos','Trasladar de dominio'];
const prompts=['¿Qué supuesto concreto retirarías y con qué control lo compararías?','¿Qué sucede si cambias la escala de datos o modelo manteniendo el protocolo?','¿Qué resultado opuesto buscarías y qué medida lo distinguiría?','¿Qué componente de otro método combinarías y cómo aislarías su contribución?','¿En qué dominio diferente probarías el fenómeno y qué cambia en la distribución?'];
export default function IdeaMutator({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [paper,setPaper]=useState(0);const [op,setOp]=useState(0);const [hyp,setHyp]=useState('');const [test,setTest]=useState('');
 return <Widget locale={locale} layout="bottom" hint={tr("El operador da una pregunta inicial, no una contribución original demostrada; busca antecedentes y formula una predicción refutable.")} onReset={()=>{setPaper(0);setOp(0);setHyp('');setTest('');}} readouts={<Readout label={tr("Operador elegido")} value={tr(operators[op])}/>}>
  <label>Paper <select value={paper} onChange={e=>setPaper(Number(e.target.value))}>{papers.map((p,i)=><option value={i} key={p.name}>{p.name}</option>)}</select></label>{' '}
  <label>{""}{tr("Operador")}{" "}<select value={op} onChange={e=>setOp(Number(e.target.value))}>{operators.map((x,i)=><option value={i} key={x}>{tr(x)}</option>)}</select></label>
  <p><strong>{""}{tr("Punto de partida:")}{""}</strong> {tr(papers[paper].fact)}</p><p><strong>{""}{tr("Pregunta inicial:")}{""}</strong> {tr(papers[paper].question)}</p><p><strong>{""}{tr("Transformación:")}{""}</strong> {tr(prompts[op])} {" "}{tr("Precisa qué se cambia y cuál es el comparador.")}{""}</p>
  <label style={{display:'block'}}>{""}{tr("Hipótesis falsable")}{""}<textarea value={hyp} onChange={e=>setHyp(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)'}}/></label>
  <label style={{display:'block'}}>{""}{tr("Prueba rápida y antecedente más cercano")}{""}<textarea value={test} onChange={e=>setTest(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)'}}/></label>
  <p>{hyp.trim()&&test.trim()?tr("Borrador completo: comprueba la predicción, los datos y la búsqueda; la herramienta no los valida."):tr("Completa ambos campos y especifica una observación que contradiga la hipótesis.")}</p>
 </Widget>;
}
