import {useMemo,useState} from 'react';
import {Widget,Select,Slider,Readout,LineChart,num} from '@/widgets/kit';
import {chunkData} from './chunkData';

function splitFixed(text:string,size:number,overlap:number){
  const words=text.trim().split(/\s+/),step=Math.max(1,size-Math.min(overlap,size-1)),out:string[]=[];
  for(let i=0;i<words.length;i+=step){const chunk=words.slice(i,i+size);if(chunk.length)out.push(chunk.join(' '));}
  return out;
}
function splitSentences(text:string,size:number){
  const sentences=text.split(/(?<=[.!?])\s+/),out:string[]=[];let current:string[]=[];
  for(const sentence of sentences){
    const words=sentence.trim().split(/\s+/);
    if(words.length>size){if(current.length){out.push(current.join(' '));current=[];}for(let i=0;i<words.length;i+=size)out.push(words.slice(i,i+size).join(' '));}
    else if(current.length+words.length>size){out.push(current.join(' '));current=words;}
    else current.push(...words);
  }
  if(current.length)out.push(current.join(' '));return out;
}
/** Corte de un contexto real y curvas de una evaluación local registrada. */
export default function Chunks(){
  const [strategy,setStrategy]=useState('fija'),[size,setSize]=useState('80'),[overlap,setOverlap]=useState(20);
  const n=Number(size),pieces=useMemo(()=>{
    const bodies=strategy==='fija'?splitFixed(chunkData.doc.text,n,overlap):splitSentences(chunkData.doc.text,n);
    const prefix=strategy==='contextual'?chunkData.doc.title+' | '+chunkData.summary+'\n':strategy==='encabezado'?chunkData.doc.title+'\n':'';
    return bodies.map(x=>prefix+x);
  },[strategy,size,overlap]);
  const sizes=[40,80,160],records=sizes.map(x=>chunkData.stats[`${strategy}-${x}`]),complete=records.every(Boolean);
  return <Widget layout="bottom" hint="El tamaño de esta demostración se cuenta en palabras del cuerpo; el modelo puede tokenizar de otra forma." onReset={()=>{setStrategy('fija');setSize('80');setOverlap(20);}}
    controls={<><Select label="Estrategia" value={strategy} onChange={setStrategy} options={[{value:'fija',label:'Ventana fija'},{value:'frases',label:'Frases del párrafo'},{value:'encabezado',label:'Con título'},{value:'contextual',label:'Con contexto generado'}]}/><Select label="Tamaño del cuerpo (palabras)" value={size} onChange={setSize} options={[{value:'40',label:'40'},{value:'80',label:'80'},{value:'160',label:'160'}]}/><Slider label="Solape de la ventana fija" value={overlap} min={0} max={30} step={5} onChange={setOverlap}/></>}
    readouts={<><Readout label="Fragmentos de este párrafo" value={String(pieces.length)}/>{complete&&<><Readout label="Recall@5 medido" value={num(chunkData.stats[`${strategy}-${n}`].recall,3)}/><Readout label="Exactitud medida" value={num(chunkData.stats[`${strategy}-${n}`].exact,3)}/></>}</>}>
    {complete?<LineChart series={[{name:'Recall de evidencia@5',points:sizes.map((s,i)=>[s,records[i].recall])},{name:'Respuesta exacta',points:sizes.map((s,i)=>[s,records[i].exact])}]} x={{label:'Palabras del cuerpo',domain:[40,160]}} y={{label:'Fracción de ocho preguntas',domain:[0,1]}} height={250}/>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>Las curvas se incorporarán al terminar la ejecución local.</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Las curvas corresponden a un solape fijo del 25 % solo para ventanas fijas; mover el control cambia el ejemplo de abajo, no recalcula esas mediciones. Las cabeceras añaden palabras al cuerpo y el resumen generado puede contener errores.</p>
    <div style={{padding:'0 1rem 1rem',color:'var(--ink)'}}>{pieces.map((p,i)=><details key={i} open={i===0}><summary>Fragmento {i+1}</summary><p style={{whiteSpace:'pre-wrap'}}>{p}</p></details>)}</div>
  </Widget>;
}
