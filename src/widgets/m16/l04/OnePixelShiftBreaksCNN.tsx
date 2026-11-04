import { useEffect, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Slider, Widget, num, pct, type Series } from '@/widgets/kit';
import experiment from './imagenet-resnet-short.json';

type Model='baseline'|'antialias_bin5'|'antialias_todos_sin_reajuste';
const keys:Model[]=['baseline','antialias_bin5','antialias_todos_sin_reajuste'];
const names:Record<Model,string>={baseline:'ResNet18 estándar',antialias_bin5:'Antialias preentrenada',antialias_todos_sin_reajuste:'Antialias + primer stride sin reajuste'};
export default function OnePixelShiftBreaksCNN(){
 const [record,setRecord]=useState('2'),[offset,setOffset]=useState(4),[model,setModel]=useState<Model>('baseline'),[ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const row=experiment.records[Number(record)],shift=experiment.offsets[offset][1],chosen=row.models[model],p=chosen.offset_true_prob[offset],mean=chosen.offset_true_prob.reduce((a,b)=>a+b,0)/chosen.offset_true_prob.length,std=Math.sqrt(chosen.offset_true_prob.reduce((a,b)=>a+(b-mean)**2,0)/chosen.offset_true_prob.length);
 const series:Series[]=keys.map((m,i)=>({name:names[m],color:`var(--viz-${i+1})`,points:experiment.offsets.map((v,j)=>[v[1],row.models[m].offset_true_prob[j]])}));
 const all=keys.flatMap(k=>row.models[k].offset_true_prob),lo=Math.max(0,Math.min(...all)-.03),hi=Math.min(1,Math.max(...all)+.03);
 return <Widget layout="bottom" hint="Elige una imagen, desplaza el recorte y compara los tres modelos medidos." onReset={()=>{setRecord('2');setOffset(4);setModel('baseline');}}
 controls={<><Select label="Imagen de validación" value={record} onChange={setRecord} options={experiment.records.map((r,i)=>({value:String(i),label:`${r.label} · ${r.index}`}))}/><Slider label="Desplazamiento horizontal" min={0} max={8} step={1} value={offset} onChange={setOffset} format={v=>String(experiment.offsets[v][1])}/><Segmented<Model> label="Modelo para lecturas" value={model} onChange={setModel} options={keys.map(v=>({value:v,label:names[v]}))}/></>}
 readouts={<><Readout label="Probabilidad de etiqueta real" value={pct(p,2)} emphasis/><Readout label="Índice top-1" value={String(chosen.offset_top1[offset])}/><Readout label="¿Top-1 coincide con etiqueta?" value={chosen.offset_top1[offset]===row.imagenet_class?'Sí':'No'}/><Readout label="Desviación en 9 recortes" value={num(std,4)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Imagen real de validación ImageNet: {row.label}, clase {row.imagenet_class}, registro {row.index}. El navegador muestra datos pregrabados; no ejecuta la red. El recorte 224×224 se desplaza horizontalmente sobre la imagen de 256×256.</p>
 <svg viewBox={`${16+shift} 16 224 224`} role="img" aria-label={`Recorte de ${row.label}, desplazamiento horizontal ${shift}`} style={{display:'block',width:'100%',maxWidth:224,height:'auto',aspectRatio:'1 / 1',overflow:'hidden',border:'1px solid var(--line)',marginBottom:16}}><image href={`data:${row.image_mime};base64,${row.image_base64}`} width="256" height="256"/></svg>
 {ready?<LineChart series={series} x={{label:'Desplazamiento horizontal (píxeles)',domain:[-4,4]}} y={{label:'Probabilidad de la etiqueta',domain:[lo,hi]}} marker={shift} endDots={false} height={250}/>:<div role="status" style={{height:250}}>Preparando las curvas…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>La escala vertical se ajusta a las tres curvas de la imagen. Son checkpoints preentrenados de forma independiente: torchvision ResNet18 estándar y ResNet18 antialias del repositorio de Zhang. El tercer brazo añade filtro al primer stride del checkpoint antialias sin reajuste; no es un modelo entrenado de nuevo.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Ejecución corta: 10 imágenes y 80 pares de recortes; los mismos ocho pares de desplazamientos se reutilizan para cada imagen, por lo que no son 80 observaciones independientes. Consistencia top-1 de pares en el mismo orden de la leyenda: {keys.map(k=>pct(experiment.summary[k].pair_consistency,2)).join(', ')}. Desviación media de probabilidad de etiqueta real: {keys.map(k=>num(experiment.summary[k].true_probability_shift_std_mean,4)).join(', ')}. Son métricas distintas; estas muestras no garantizan suavizado ni mejora universal.</p>
 </Widget>;
}
