import { useRef, useState } from 'react';
import { Widget, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';
import recorded from './date-weights.json';

type Alignment = {input:string[]; output:string[]; text:string; weights:number[][]; steps:number; finished:boolean};
const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
export default function DateAlignment({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [value,setValue]=useState('25 de octubre de 2026'); const [result,setResult]=useState<Alignment|null>(null);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState(tr("Ejecuta las tres celdas de NumPy; después carga los pesos grabados o consulta tu modelo.", "Run the three NumPy cells, then load recorded weights or query your model."));
  const version=useRef(0);
  async function load() {
    const id=++version.current; setBusy(true); setResult(null); setMessage(tr("Cargando pesos medidos en Pyodide...", "Loading measured weights in Pyodide..."));
    try {
      await pythonJson(`load_date_weights(__import__('json').loads(${JSON.stringify(JSON.stringify(recorded))}))`);
      if(id===version.current) setMessage(tr("Pesos de 10 000 pasos cargados. El optimizador se reinicia; consulta una fecha.", "Weights from 10,000 steps loaded. The optimizer resets; query a date."));
    } catch(e) { if(id===version.current) setMessage((locale === 'en' ? `Could not load: ${e instanceof Error?e.message:String(e)}. Run the three cells first.` : `No se pudo cargar: ${e instanceof Error?e.message:String(e)}. Ejecuta primero las tres celdas.`)); }
    finally { if(id===version.current) setBusy(false); }
  }
  async function predict() {
    const match=value.trim().toLowerCase().match(/^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})$/);
    if(!match || !months.includes(match[2])) {setResult(null);setMessage(tr("Usa el formato «25 de octubre de 2026»; otros formatos no se reconocen.", "Use the Spanish format «25 de octubre de 2026»; other formats are not recognized."));return;}
    const id=++version.current; setBusy(true); setResult(null); setMessage(tr("Consultando el modelo del navegador...", "Querying the browser model..."));
    try {
      const data=await pythonJson<Alignment>(`infer_date(${Number(match[1])}, ${months.indexOf(match[2])+1}, ${Number(match[3])})`);
      if(id===version.current) {setResult(data);setMessage((locale === 'en' ? `Real output of the session model after ${data.steps} steps.` : `Salida real del modelo de la sesión, tras ${data.steps} pasos.`));}
    } catch(e) { if(id===version.current) setMessage((locale === 'en' ? `Could not query: ${e instanceof Error?e.message:String(e)}. Check the date and cells.` : `No se pudo consultar: ${e instanceof Error?e.message:String(e)}. Comprueba la fecha y las celdas.`)); }
    finally { if(id===version.current) setBusy(false); }
  }
  return <Widget locale={locale} layout="bottom" hint={tr("La entrada son tres tokens: día, mes y año. El mapa incluye la predicción de parada.", "The input consists of three tokens: day, month and year. The map includes the stop prediction.")}
    onReset={()=>{version.current++;setBusy(false);setValue('25 de octubre de 2026');setResult(null);setMessage(tr("Ejecuta las tres celdas de NumPy y consulta o carga los pesos grabados.", "Run the three NumPy cells and query or load the recorded weights."));}}
    controls={<fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:'.7rem',minWidth:0}}><label>{tr("Fecha española ", "Spanish date ")}<input style={{width:'100%'}} value={value} onChange={e=>{version.current++;setValue(e.target.value);setResult(null);setMessage(tr("Consulta la nueva fecha.", "Query the new date."));}}/></label><Button onClick={load}>{tr("Cargar pesos grabados", "Load recorded weights")}</Button><Button onClick={predict}>{tr("Normalizar en el navegador", "Normalize in browser")}</Button></fieldset>}>
    <div style={{padding:'1rem',overflowX:'auto'}}><p role="status">{message}</p>{result && <><p><strong>{tr("Salida:", "Output:")}</strong> {result.text || tr("(vacía)", "(empty)")} {result.finished ? tr("(terminó con eos)", "(ended with eos)") : tr("(límite alcanzado sin eos)", "(limit reached without eos)")}</p><table style={{borderCollapse:'collapse',width:'100%',textAlign:'center'}}><thead><tr><th>{tr("Salida / fuente", "Output / source")}</th>{result.input.map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{result.weights.map((row,i)=><tr key={i}><th>{result.output[i] ?? '?'}</th>{row.map((w,j)=><td key={j} style={{padding:'.45rem',background:`rgba(35, 120, 210, ${Math.max(.05,.55*w)})`}}>{num(w,3)}</td>)}</tr>)}</tbody></table><p>{tr("Las filas suman uno sobre los tres tokens fuente; un peso no demuestra causalidad.", "Rows sum to one over the three source tokens; a weight does not demonstrate causality.")}</p></>}</div>
  </Widget>;
}
