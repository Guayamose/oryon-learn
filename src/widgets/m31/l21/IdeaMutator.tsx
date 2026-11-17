import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';

const papers=[{name:'AdamW',fact:'La penalización L2 y el weight decay no son equivalentes en Adam.',question:'¿Qué cambia al separar el decaimiento en otro optimizador adaptativo?'},{name:'Lottery Ticket',fact:'El trabajo estudia subredes y su inicialización en arquitecturas y tareas concretas.',question:'¿Se mantiene el efecto de la inicialización en otra tarea o régimen?'},{name:'Grokking',fact:'Se observa generalización tardía en tareas algorítmicas pequeñas.',question:'¿Qué cambia al variar el tamaño de datos en una tarea concreta?'}];
const operators=['Quitar un supuesto','Cambiar escala','Invertir objetivo','Combinar métodos','Trasladar de dominio'];
const prompts=['¿Qué supuesto concreto retirarías y con qué control lo compararías?','¿Qué sucede si cambias la escala de datos o modelo manteniendo el protocolo?','¿Qué resultado opuesto buscarías y qué medida lo distinguiría?','¿Qué componente de otro método combinarías y cómo aislarías su contribución?','¿En qué dominio diferente probarías el fenómeno y qué cambia en la distribución?'];
export default function IdeaMutator(){
 const [paper,setPaper]=useState(0);const [op,setOp]=useState(0);const [hyp,setHyp]=useState('');const [test,setTest]=useState('');
 return <Widget layout="bottom" hint="El operador da una pregunta inicial, no una contribución original demostrada; busca antecedentes y formula una predicción refutable." onReset={()=>{setPaper(0);setOp(0);setHyp('');setTest('');}} readouts={<Readout label="Operador elegido" value={operators[op]}/>}>
  <label>Paper <select value={paper} onChange={e=>setPaper(Number(e.target.value))}>{papers.map((p,i)=><option value={i} key={p.name}>{p.name}</option>)}</select></label>{' '}
  <label>Operador <select value={op} onChange={e=>setOp(Number(e.target.value))}>{operators.map((x,i)=><option value={i} key={x}>{x}</option>)}</select></label>
  <p><strong>Punto de partida:</strong> {papers[paper].fact}</p><p><strong>Pregunta inicial:</strong> {papers[paper].question}</p><p><strong>Transformación:</strong> {prompts[op]} Precisa qué se cambia y cuál es el comparador.</p>
  <label style={{display:'block'}}>Hipótesis falsable<textarea value={hyp} onChange={e=>setHyp(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)'}}/></label>
  <label style={{display:'block'}}>Prueba rápida y antecedente más cercano<textarea value={test} onChange={e=>setTest(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)'}}/></label>
  <p>{hyp.trim()&&test.trim()?'Borrador completo: comprueba la predicción, los datos y la búsqueda; la herramienta no los valida.':'Completa ambos campos y especifica una observación que contradiga la hipótesis.'}</p>
 </Widget>;
}
