import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,LineChart,num} from '@/widgets/kit';
import {longData} from './longData';

/** Una pregunta medida con el mismo modelo, sin extrapolar a otros corpus. */
export default function LongContext(){
  const [n,setN]=useState('10'),[price,setPrice]=useState(1);
  const all=longData.filter(x=>x.method==='todo'),rag=longData.filter(x=>x.method==='rag');
  const a=all.find(x=>x.n===Number(n))!,b=rag.find(x=>x.n===Number(n))!;
  return <Widget layout="bottom" hint="El precio es hipotético y solo se aplica a tokens de entrada; no incluye indexado, salida ni infraestructura." onReset={()=>{setN('10');setPrice(1);}}
    controls={<><Segmented label="Documentos" value={n} onChange={setN} options={[{value:'5',label:'5'},{value:'10',label:'10'},{value:'20',label:'20'}]}/><Slider label="Precio hipotético por millón de tokens" value={price} min={0} max={20} step={0.5} onChange={setPrice}/></>}
    readouts={<><Readout label="Leer todo, coste entrada" value={num(a.answer.input_tokens*price/1e6,5)}/><Readout label="RAG, coste entrada" value={num(b.answer.input_tokens*price/1e6,5)}/><Readout label="Coincidencia exacta" value={`${a.exact?'1':'0'} / ${b.exact?'1':'0'}`}/><Readout label="Latencia todo / RAG (s)" value={`${num(a.answer.seconds,2)} / ${num(b.answer.seconds,2)}`}/></>}>
    <LineChart series={[{name:'Leer todo',points:all.map(r=>[r.n,r.answer.input_tokens])},{name:'RAG top 4',points:rag.map(r=>[r.n,r.answer.input_tokens])}]} x={{label:'Documentos del corpus',domain:[5,20]}} y={{label:'Tokens de entrada',domain:[0,2500]}} height={260}/>
    <div style={{padding:'0 1rem 1rem',color:'var(--ink)'}}><p>Pregunta: Were Scott Derrickson and Ed Wood of the same nationality? Referencia: yes.</p><p><strong>Leer todo:</strong> {a.answer.text}</p><p><strong>RAG:</strong> {b.answer.text}</p><p>Las seis respuestas se cortaron al llegar a 24 tokens y empiezan por «No». Una pregunta y un corpus pequeño no establecen una frontera general de coste o exactitud. Los tiempos dependen del entorno compartido.</p></div>
  </Widget>;
}
