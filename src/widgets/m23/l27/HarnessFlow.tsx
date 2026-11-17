import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';
const steps={directa:[{action:'Reinicio',state:'input.json = [3, -1, 3, 0]; output.json = []'},{action:'Leer entrada',state:'El estado no cambia.'},{action:'Escribir lista ordenada',state:'output.json = [-1, 0, 3, 3]'},{action:'Comprobar estado',state:'Salida correcta y entrada conservada.'}],alternativa:[{action:'Reinicio',state:'input.json = [3, -1, 3, 0]; output.json = []'},{action:'Escribir lista descendente',state:'output.json = [3, 3, 0, -1]'},{action:'Corregir lista',state:'output.json = [-1, 0, 3, 3]'},{action:'Comprobar estado',state:'Salida correcta y entrada conservada.'}]};
export default function HarnessFlow(){
 const [route,setRoute]=useState<'directa'|'alternativa'>('directa'),[step,setStep]=useState('0');const i=Number(step),s=steps[route][i];
 return <Widget layout="bottom" hint="Traza de referencia programada del banco propio; no es una ejecución de un modelo." onReset={()=>{setRoute('directa');setStep('0');}}
 controls={<><Segmented label="Trayectoria" value={route} onChange={v=>setRoute(v as 'directa'|'alternativa')} options={[{value:'directa',label:'Directa'},{value:'alternativa',label:'Alternativa'}]}/><Segmented label="Paso" value={step} onChange={setStep} options={['0','1','2','3'].map(v=>({value:v,label:String(Number(v)+1)}))}/></>}
 readouts={<><Readout label="Paso" value={s.action}/><Readout label="Estado final" value={i===3?'aceptado':'pendiente'}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{s.action}</strong></p><p>{s.state}</p><p>La trayectoria alternativa realiza una escritura adicional. El comprobador de la tarea acepta ambas al verificar el estado final y que el archivo original se conserve; una comparación literal de acciones podría rechazar la alternativa.</p></div>
 </Widget>;
}
