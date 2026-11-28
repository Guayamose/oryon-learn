import { useRef, useState } from 'react';
import { Widget, Button, Readout, num } from '@/widgets/kit';
import { getSession } from '@/lib/runtime/sessions';
import data from './prompt-data.json';
const labels=['avión','auto','ave','gato','ciervo','perro','rana','caballo','barco','camión'];
function unit(a:number[]){const n=Math.hypot(...a);return a.map(x=>x/n);}
export default function PromptLaboratory({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const classLabels = english ? ['airplane','automobile','bird','cat','deer','dog','frog','horse','ship','truck'] : labels;
 const [active,setActive]=useState([true,false,false,false,false]),[template,setTemplate]=useState('a photo of a {}'),[custom,setCustom]=useState<number[][]|null>(null),[includeCustom,setIncludeCustom]=useState(false),[message,setMessage]=useState((english ? "Precomputed templates available. For a new one, connect the lab and run the OpenCLIP cell." : "Plantillas precalculadas disponibles. Para una nueva, conecta el laboratorio y ejecuta la celda de OpenCLIP.")),[busy,setBusy]=useState(false);
 const request=useRef(0);const selected=data.prototypes.filter((_,i)=>active[i]);if(custom&&includeCustom)selected.push(custom);
 const protos=selected.length?data.classes.map((_,c)=>unit(data.features[0].map((__,d)=>selected.reduce((s,p)=>s+p[c][d],0)/selected.length))):null;
 const confusion=Array.from({length:10},()=>Array(10).fill(0));let correct=0;
 if(protos)data.features.forEach((x,i)=>{const scores=protos.map(p=>p.reduce((s,v,k)=>s+v*x[k],0)),pred=scores.indexOf(Math.max(...scores));confusion[data.labels[i]][pred]++;if(pred===data.labels[i])correct++;});
 async function add(){
  if(template.length>100||template.split('{}').length!==2){setMessage((english ? "Enter a template of up to 100 characters with exactly one {} placeholder." : "Escribe una plantilla de hasta 100 caracteres con una sola marca {}."));return;}
  const id=++request.current;setBusy(true);setMessage((english ? "Computing text with OpenCLIP in the local lab..." : "Calculando texto con OpenCLIP en el laboratorio local..."));
  try{
   const chars=JSON.stringify(Array.from(template).map(c=>c.codePointAt(0)));
   const code=`import json as _j23\nimport torch as _t23\n_template23=''.join(map(chr, ${chars}))\nif '_clip_prompt_model' not in globals() or '_clip_prompt_tokenizer' not in globals(): raise RuntimeError('Ejecuta la celda OpenCLIP de la lección')\n_names23=['airplane','automobile','bird','cat','deer','dog','frog','horse','ship','truck']\n_with23=[_template23.replace('{}',name) for name in _names23]\nwith _t23.no_grad():\n    _tokens23=_clip_prompt_tokenizer(_with23).to(_clip_prompt_device)\n    _vec23=_clip_prompt_model.encode_text(_tokens23, normalize=True).cpu().tolist()\nprint('CLIP_PROMPTS:' + _j23.dumps(_vec23, allow_nan=False))`;
   let output='',error='';const result=await getSession('local').run({code,onEvent:e=>{if(e.type==='stream'&&e.name==='stdout')output+=e.text;if(e.type==='error')error=`${e.ename}: ${e.evalue}`;}});
   if(!result.ok)throw new Error(error||(english ? "Lab error" : "Error del laboratorio"));const line=output.split('\n').find(s=>s.startsWith('CLIP_PROMPTS:'));if(!line)throw new Error((english ? "No embeddings received" : "No se recibieron embeddings"));
   const vectors=JSON.parse(line.slice('CLIP_PROMPTS:'.length)) as number[][];if(vectors.length!==10||vectors.some(v=>v.length!==512||v.some(n=>!Number.isFinite(n))))throw new Error((english ? "Unexpected embedding dimensions" : "Dimensiones de embeddings inesperadas"));
   if(id===request.current){setCustom(vectors);setIncludeCustom(true);setMessage((english ? "Template computed with the local model and added to the set." : "Plantilla calculada con el modelo local y añadida al conjunto."));}
  }catch(e){if(id===request.current)setMessage(`${english ? 'Could not calculate' : 'No se pudo calcular'}: ${e instanceof Error?e.message:String(e)}.`);}finally{setBusy(false);}
 }
 return <Widget layout="bottom" hint={english ? "Select one or more templates; the mean embedding per class is normalized. Rows: true label; columns: prediction." : "Marca una o varias plantillas; se normaliza el promedio de embeddings por clase. Filas: etiqueta real; columnas: predicción."} onReset={()=>{request.current++;setActive([true,false,false,false,false]);setTemplate('a photo of a {}');setCustom(null);setIncludeCustom(false);setMessage((english ? "Precomputed templates available. For a new one, connect the lab and run the OpenCLIP cell." : "Plantillas precalculadas disponibles. Para una nueva, conecta el laboratorio y ejecuta la celda de OpenCLIP."));}}
  controls={<><fieldset style={{border:0,padding:0,margin:0,minWidth:0}}><legend>{english ? "Precomputed templates" : "Plantillas precalculadas"}</legend>{data.templates.map((t,i)=><label key={t} style={{display:'block',marginTop:6}}><input type="checkbox" checked={active[i]} onChange={e=>setActive(old=>old.map((v,k)=>k===i?e.target.checked:v))}/> {t}</label>)}{custom&&<label style={{display:'block',marginTop:6}}><input type="checkbox" checked={includeCustom} onChange={e=>setIncludeCustom(e.target.checked)}/> {english ? "computed local template" : "plantilla local calculada"}</label>}</fieldset><label style={{display:'grid',gap:4,alignContent:'start'}}>{english ? "New template" : "Nueva plantilla"} <input value={template} maxLength={100} onChange={e=>setTemplate(e.target.value)} style={{minWidth:0,width:'100%',height:36}}/></label><Button onClick={add} disabled={busy}>{busy?(english ? "Computing..." : "Calculando..."):(english ? "Add with local lab" : "Añadir con laboratorio local")}</Button></>}
  readouts={<><Readout label={english ? "Accuracy on 100 images" : "Precisión en 100 imágenes"} value={protos?`${num(100*correct/data.labels.length,1)} %`:(english ? "Select a template" : "Selecciona una plantilla")}/><Readout label={english ? "Active templates" : "Plantillas activas"} value={String(selected.length)}/></>}>
  <p>{english ? "OpenCLIP ViT-B/32 LAION2B; 10 CIFAR-10 test images per class. Embeddings for displayed templates are precomputed; a new template requires the model in the local lab." : "OpenCLIP ViT-B/32 LAION2B; 10 imágenes de prueba de CIFAR-10 por clase. Los embeddings de las plantillas mostradas están precalculados; una plantilla nueva necesita el modelo en el laboratorio local."}</p>
  <svg viewBox="0 0 450 410" role="img" aria-label={english ? "Confusion matrix: true rows, predicted columns" : "Matriz de confusión: filas reales, columnas predichas"} style={{width:'100%',maxWidth:520}}>
   <text x="150" y="15" fill="var(--ink)" fontSize="14">{english ? "Prediction" : "Predicción"}</text>{confusion.flatMap((row,i)=>row.map((v,j)=>{const x=82+j*31,y=40+i*31;return <g key={`${i}-${j}`}><rect x={x} y={y} width="29" height="29" fill={`rgb(${35},${40+Math.round(v*17)},${65+Math.round(v*15)})`}/><text x={x+14} y={y+20} textAnchor="middle" fill="white" fontSize="14">{v}</text></g>}))}
   {classLabels.map((s,i)=><g key={s}><text x="77" y={60+i*31} textAnchor="end" fill="var(--ink)" fontSize="13">{s}</text><text x={96+i*31} y="37" textAnchor="middle" fill="var(--ink)" fontSize="12">{i+1}</text></g>)}
   <text x="82" y="374" fill="var(--ink-2)" fontSize="12">{english ? "Columns 1 to 10 follow row order." : "Columnas 1 a 10 siguen el orden de las filas."}</text>
  </svg>
  <p role="status">{message}</p><p>{english ? "Per class: " : "Por clase: "}{classLabels.map((s,i)=>`${s} ${protos?confusion[i][i]+'/10':'-'}`).join(' · ')}.</p>
 </Widget>;
}
