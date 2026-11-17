import {useState} from 'react';
import {Widget,Segmented,Readout,LineChart} from '@/widgets/kit';
import data from './stageData.json';

type Stage='0'|'1'|'2';
/** Compara estados medidos del conector y del ajuste de instrucciones. */
export default function TrainingStages(){
 const [stage,setStage]=useState<Stage>('0'),item=data.stages[Number(stage)];
 const trainable=stage==='0'?'ninguno':stage==='1'?'proyector':'proyector y LoRA';
 const points=item?.losses.map(x=>[x.step,x.loss] as [number,number]) ?? [];
 return <Widget layout="bottom" hint="Elige etapa. Los puntos de pérdida son lotes concretos, no promedios de una curva completa; las respuestas son salidas reales." onReset={()=>setStage('0')}
 controls={<Segmented label="Etapa" value={stage} onChange={setStage} options={[{value:'0',label:'Inicial'},{value:'1',label:'Alineación'},{value:'2',label:'Instrucciones'}]}/>}
 readouts={<><Readout label="Entrenable" value={trainable}/><Readout label="CIFAR: coincidencia exacta" value={item?`${item.evaluation.correct}/${item.evaluation.total}`:'Sin resultado'}/><Readout label="Vector visual nulo" value={item?`${item.evaluation.zero_image_correct}/${item.evaluation.zero_image_total}`:'Sin resultado'}/></>}>
 <div style={{display:'flex',flexWrap:'wrap',gap:'.6rem',padding:'.8rem'}}>{['OpenCLIP congelado','Proyector','Qwen NF4 + LoRA'].map((name,i)=>{const active=i===1&&stage!=='0'||i===2&&stage==='2';return <div key={name} style={{padding:'.65rem',border:'1px solid var(--line)',borderRadius:8,background:active?'var(--accent-soft)':'var(--surface-2)',color:'var(--ink)'}}>{name}<br/><small>{active?'entrenable':'congelado'}</small></div>})}</div>
 <p style={{padding:'0 .8rem'}}>Alineación: 256 subtítulos de Flickr8k, por ejemplo «A black dog is running after a white dog in the snow.» Instrucciones: 500 imágenes CIFAR con la pregunta «What is the main object?». El token visual es global y el preprocesado es el de OpenCLIP.</p>
 {points.length>0&&<LineChart series={[{name:'Pérdida de lotes muestreados',points,color:'var(--viz-1)'}]} x={{label:'paso'}} y={{label:'entropía cruzada'}} height={200}/>}
 {item&&<div style={{padding:'.8rem'}}><p>Ejemplo CIFAR, referencia: <strong>{item.evaluation.examples[0][0]}</strong>. Respuesta generada: <strong>{item.evaluation.examples[0][1]||'(vacía)'}</strong>.</p><p>Forma roja, referencia de color: <strong>{item.evaluation.shapes[0][0]}</strong>. Respuesta generada: <strong>{item.evaluation.shapes[0][1]||'(vacía)'}</strong>.</p><p>La prueba de vector nulo usa 40 imágenes equilibradas; la cifra CIFAR usa 200. Una respuesta con texto adicional falla la coincidencia exacta aunque contenga una palabra correcta.</p></div>}
 </Widget>;
}
