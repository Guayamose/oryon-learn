import { useState } from 'react';
import { Widget, Segmented, Readout, Toggle } from '@/widgets/kit';

/** Compara los mensajes estructurados y su serialización Qwen, obtenida con el tokenizador. */
export default function ChatXray({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [view, setView] = useState('messages');
  const [format, setFormat] = useState('qwen');
  const [tool, setTool] = useState(false);
  const qwen = '<|im_start|>system\nBe concise.<|im_end|>\n<|im_start|>user\nWhat is 2 + 2?<|im_end|>\n<|im_start|>assistant\n';
  const qwenTool = '<|im_start|>system\nBe concise.<|im_end|>\n<|im_start|>user\nWhat is 2 + 2?<|im_end|>\n<|im_start|>assistant\nI will check.<|im_end|>\n<|im_start|>user\n<tool_response>\n4\n</tool_response><|im_end|>\n<|im_start|>assistant\n';
  const zephyr = '<|system|>\nBe concise.</s>\n<|user|>\nWhat is 2 + 2?</s>\n<|assistant|>\n';
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the view and format. In Qwen you can add a tool response; the final prefix shows where the answer begins." : "Cambia la vista y el formato. En Qwen puedes añadir una respuesta de herramienta; el prefijo final indica dónde comienza la respuesta."} onReset={() => {setView('messages'); setFormat('qwen'); setTool(false);}}
    controls={<><Segmented label={en ? "View" : "Vista"} value={view} onChange={setView} options={[{value:'messages',label:en ? 'Messages' : 'Mensajes'}, {value:'serialized',label:en ? 'Serialization' : 'Serialización'}]} /><Segmented label={en ? "Format family" : "Familia de formato"} value={format} onChange={setFormat} options={[{value:'qwen',label:'Qwen'}, {value:'zephyr',label:'Zephyr'}]} />{format === 'qwen' && <Toggle label={en ? "Add tool response" : "Añadir respuesta de herramienta"} checked={tool} onChange={setTool} />}</>}
    readouts={<Readout label={en ? "Generation prefix" : "Prefijo de generación"} value={format === 'qwen' ? '<|im_start|>assistant' : '<|assistant|>'} />}>
    <div style={{padding:'1rem', background:'var(--surface-2)', borderRadius:'var(--r-md)', overflowX:'auto'}}>
      {view === 'messages' ? <div><p><strong>system</strong>: Be concise.</p><p><strong>user</strong>: What is 2 + 2?</p>{format === 'qwen' && tool && <><p><strong>assistant</strong>: I will check.</p><p><strong>tool</strong>: 4</p></>}<p><strong>assistant</strong>: {en ? "starts generating" : "comienza a generar"}</p></div> : <pre style={{whiteSpace:'pre-wrap', overflowWrap:'anywhere', margin:0}}>{format === 'qwen' ? (tool ? qwenTool : qwen) : zephyr}</pre>}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{format === 'qwen' ? (en ? 'In this example, the Qwen im_start and im_end delimiters have special IDs 151644 and 151645. The final prefix remains open.' : 'En este ejemplo, los delimitadores Qwen im_start e im_end son IDs especiales 151644 y 151645. El prefijo final queda abierto.') : (en ? 'This shows the Zephyr convention documented by Transformers; these characters are not assigned the Qwen IDs.' : 'Se muestra la convención Zephyr documentada por Transformers; no se asignan a estos caracteres los IDs de Qwen.')}</p>
  </Widget>;
}
