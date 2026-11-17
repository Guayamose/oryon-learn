import { useRef, useState } from 'react';
import { Widget, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';
import recorded from './date-weights.json';

type Alignment = {input:string[]; output:string[]; text:string; weights:number[][]; steps:number; finished:boolean};
const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
export default function DateAlignment() {
  const [value,setValue]=useState('25 de octubre de 2026'); const [result,setResult]=useState<Alignment|null>(null);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState('Ejecuta las tres celdas de NumPy; después carga los pesos grabados o consulta tu modelo.');
  const version=useRef(0);
  async function load() {
    const id=++version.current; setBusy(true); setResult(null); setMessage('Cargando pesos medidos en Pyodide...');
    try {
      await pythonJson(`load_date_weights(__import__('json').loads(${JSON.stringify(JSON.stringify(recorded))}))`);
      if(id===version.current) setMessage('Pesos de 10 000 pasos cargados. El optimizador se reinicia; consulta una fecha.');
    } catch(e) { if(id===version.current) setMessage(`No se pudo cargar: ${e instanceof Error?e.message:String(e)}. Ejecuta primero las tres celdas.`); }
    finally { if(id===version.current) setBusy(false); }
  }
  async function predict() {
    const match=value.trim().toLowerCase().match(/^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})$/);
    if(!match || !months.includes(match[2])) {setResult(null);setMessage('Usa el formato «25 de octubre de 2026»; otros formatos no se reconocen.');return;}
    const id=++version.current; setBusy(true); setResult(null); setMessage('Consultando el modelo del navegador...');
    try {
      const data=await pythonJson<Alignment>(`infer_date(${Number(match[1])}, ${months.indexOf(match[2])+1}, ${Number(match[3])})`);
      if(id===version.current) {setResult(data);setMessage(`Salida real del modelo de la sesión, tras ${data.steps} pasos.`);}
    } catch(e) { if(id===version.current) setMessage(`No se pudo consultar: ${e instanceof Error?e.message:String(e)}. Comprueba la fecha y las celdas.`); }
    finally { if(id===version.current) setBusy(false); }
  }
  return <Widget layout="bottom" hint="La entrada son tres tokens: día, mes y año. El mapa incluye la predicción de parada."
    onReset={()=>{version.current++;setBusy(false);setValue('25 de octubre de 2026');setResult(null);setMessage('Ejecuta las tres celdas de NumPy y consulta o carga los pesos grabados.');}}
    controls={<fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:'.7rem',minWidth:0}}><label>Fecha española <input style={{width:'100%'}} value={value} onChange={e=>{version.current++;setValue(e.target.value);setResult(null);setMessage('Consulta la nueva fecha.');}}/></label><Button onClick={load}>Cargar pesos grabados</Button><Button onClick={predict}>Normalizar en el navegador</Button></fieldset>}>
    <div style={{padding:'1rem',overflowX:'auto'}}><p role="status">{message}</p>{result && <><p><strong>Salida:</strong> {result.text || '(vacía)'} {result.finished ? '(terminó con eos)' : '(límite alcanzado sin eos)'}</p><table style={{borderCollapse:'collapse',width:'100%',textAlign:'center'}}><thead><tr><th>Salida / fuente</th>{result.input.map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{result.weights.map((row,i)=><tr key={i}><th>{result.output[i] ?? '?'}</th>{row.map((w,j)=><td key={j} style={{padding:'.45rem',background:`rgba(35, 120, 210, ${Math.max(.05,.55*w)})`}}>{num(w,3)}</td>)}</tr>)}</tbody></table><p>Las filas suman uno sobre los tres tokens fuente; un peso no demuestra causalidad.</p></>}</div>
  </Widget>;
}
