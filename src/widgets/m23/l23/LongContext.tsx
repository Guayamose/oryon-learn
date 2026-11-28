import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,LineChart,num} from '@/widgets/kit';
import {longData} from './longData';

/** Una pregunta medida con el mismo modelo, sin extrapolar a otros corpus. */
export default function LongContext({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n,setN]=useState('10'),[price,setPrice]=useState(1);
  const all=longData.filter(x=>x.method==='todo'),rag=longData.filter(x=>x.method==='rag');
  const a=all.find(x=>x.n===Number(n))!,b=rag.find(x=>x.n===Number(n))!;
  return <Widget locale={locale} layout="bottom" hint={en ? "Price is hypothetical and applies only to input tokens; it excludes indexing, output, and infrastructure." : "El precio es hipotético y solo se aplica a tokens de entrada; no incluye indexado, salida ni infraestructura."} onReset={()=>{setN('10');setPrice(1);}}
    controls={<><Segmented label={en ? "Documents" : "Documentos"} value={n} onChange={setN} options={[{value:'5',label:'5'},{value:'10',label:'10'},{value:'20',label:'20'}]}/><Slider label={en ? "Hypothetical price per million tokens" : "Precio hipotético por millón de tokens"} value={price} min={0} max={20} step={0.5} onChange={setPrice}/></>}
    readouts={<><Readout label={en ? "Read all, input cost" : "Leer todo, coste entrada"} value={num(a.answer.input_tokens*price/1e6,5)}/><Readout label={en ? "RAG, input cost" : "RAG, coste entrada"} value={num(b.answer.input_tokens*price/1e6,5)}/><Readout label={en ? "Exact match" : "Coincidencia exacta"} value={`${a.exact?'1':'0'} / ${b.exact?'1':'0'}`}/><Readout label={en ? "Read-all / RAG latency (s)" : "Latencia todo / RAG (s)"} value={`${num(a.answer.seconds,2)} / ${num(b.answer.seconds,2)}`}/></>}>
    <LineChart series={[{name:(en ? 'Read all' : 'Leer todo'),points:all.map(r=>[r.n,r.answer.input_tokens])},{name:'RAG top 4',points:rag.map(r=>[r.n,r.answer.input_tokens])}]} x={{label:(en ? 'Corpus documents' : 'Documentos del corpus'),domain:[5,20]}} y={{label:(en ? 'Input tokens' : 'Tokens de entrada'),domain:[0,2500]}} height={260}/>
    <div style={{padding:'0 1rem 1rem',color:'var(--ink)'}}><p>{en ? "Question" : "Pregunta"}: Were Scott Derrickson and Ed Wood of the same nationality? {en ? "Reference" : "Referencia"}: yes.</p><p><strong>{en ? "Read all:" : "Leer todo:"}</strong> {a.answer.text}</p><p><strong>RAG:</strong> {b.answer.text}</p><p>{en ? "All six responses were cut off at 24 tokens and begin with ‘No’. One question and a small corpus do not establish a general cost or accuracy frontier. Times depend on the shared environment." : "Las seis respuestas se cortaron al llegar a 24 tokens y empiezan por «No». Una pregunta y un corpus pequeño no establecen una frontera general de coste o exactitud. Los tiempos dependen del entorno compartido."}</p></div>
  </Widget>;
}
