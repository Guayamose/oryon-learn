import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num, useNarrow } from '@/widgets/kit';
import CrossoverCurves from './CrossoverCurves';

type Panel='pretraining'|'families'|'recipe'|'curves';
type Dataset='in1k'|'in21k'|'jft';
type Recipe='distillation'|'augmentation';
type Point={name:string;accuracy:number;color:string;detail:string};

// ViT, tabla 5: top-1 en ImageNet tras el ajuste a 384.
const pretraining:Record<Dataset,{title:string;B:number;L:number}>={
  in1k:{title:'ImageNet-1k, aproximadamente 1,3 millones',B:77.91,L:76.53},
  in21k:{title:'ImageNet-21k, aproximadamente 14 millones',B:83.97,L:85.15},
  jft:{title:'JFT, aproximadamente 303 millones',B:84.15,L:87.12},
};
const B='var(--viz-1)',L='var(--viz-2)',A='var(--viz-3)';

export default function DataRegimeCrossover({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [panel,setPanel]=useState<Panel>('pretraining'),[dataset,setDataset]=useState<Dataset>('in1k');
  const [recipe,setRecipe]=useState<Recipe>('distillation');
  const narrow=useNarrow(),width=narrow?360:640,left=narrow?128:165,right=width-48;
  const pos=(value:number)=>left+(value-70)*(right-left)/20;
  if (panel==='curves') return <CrossoverCurves locale={locale} onBack={()=>setPanel('pretraining')}/>;
  const points:Point[]=panel==='pretraining'?
    [{name:'ViT-B/16',accuracy:pretraining[dataset].B,color:B,detail:(en?"Fine-tuning at 384":"Ajuste a 384")},
     {name:'ViT-L/16',accuracy:pretraining[dataset].L,color:L,detail:(en?"Fine-tuning at 384":"Ajuste a 384")}]
    :panel==='families'?
    [{name:'ResNet-50×2',accuracy:82.12,color:A,detail:(en?"199 exaFLOP pretraining":"199 exaFLOP de preentrenamiento")},
     {name:'ViT-B/16',accuracy:84.15,color:B,detail:(en?"224 exaFLOP pretraining":"224 exaFLOP de preentrenamiento")}]
    :recipe==='distillation'?
    [{name:(en?"Undistilled":"Sin destilar"),accuracy:81.8,color:B,detail:(en?"Class classifier":"Clasificador de clase")},
     {name:(en?"Distilled":"Destilado"),accuracy:83.4,color:L,detail:(en?"Combination of both heads":"Fusión de las dos cabezas")}]
    :[{name:(en?"Full recipe":"Receta completa"),accuracy:81.8,color:B,detail:'RandAugment y Mixup'},
      {name:(en?"Without RandAugment":"Sin RandAugment"),accuracy:79.6,color:L,detail:(en?"Rest of recipe fixed":"Resto de la receta fijo")},
      {name:(en?"Without Mixup":"Sin Mixup"),accuracy:78.7,color:A,detail:(en?"Rest of recipe fixed":"Resto de la receta fijo")}];
  const height=63+points.length*42;
  const reset=()=>{setPanel('pretraining');setDataset('in1k');setRecipe('distillation');};
  return <Widget layout="bottom" ariaLabel={en?"Published ViT, ResNet and DeiT results":"Resultados publicados de ViT, ResNet y DeiT"} onReset={reset}
    hint={en?"Choose the experiment and, where applicable, the dataset or recipe; each point retains its protocol.":"Elige el experimento y, cuando corresponda, el conjunto o la receta; cada punto conserva su protocolo."}
    controls={<>
      <Select<Panel> label={en?"Published experiment":"Experimento publicado"} value={panel} onChange={setPanel} options={[{value:'pretraining',label:(en?"ViT and data":"ViT y datos")},{value:'families',label:(en?"CNN and ViT":"CNN y ViT")},{value:'recipe',label:(en?"DeiT recipe":"Receta DeiT")},{value:'curves',label:(en?"CNN and ViT crossover on JFT":"Cruce de CNN y ViT en JFT")}]}/>
      {panel==='pretraining'&&<Select<Dataset> label={en?"Pretraining data":"Datos de preentrenamiento"} value={dataset} onChange={setDataset} options={[{value:'in1k',label:'ImageNet-1k'},{value:'in21k',label:'ImageNet-21k'},{value:'jft',label:'JFT'}]}/>}
      {panel==='recipe'&&<Segmented<Recipe> label={en?"Recipe comparison":"Comparación de la receta"} value={recipe} onChange={setRecipe} options={[{value:'distillation',label:(en?"Distillation":"Destilación")},{value:'augmentation',label:(en?"Augmentation":"Aumentación")}]}/>}
    </>}
    readouts={<>{points.map(p=><Readout key={p.name} label={p.name} value={`${num(p.accuracy,2)} %`}/>)}</>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Points are published ImageNet top-1 accuracies. Each view comes from a defined experiment; the axis starts at 70% and curves are not drawn between experiments.</> : <>Los puntos son exactitudes top-1 publicadas en ImageNet. Cada vista procede de un experimento definido; el eje empieza en 70 % y no se trazan curvas entre experimentos.</>}</p>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={en ? `Published accuracy: ${points.map(p=>`${p.name} ${num(p.accuracy,2)} percent`).join("; ")}` : `Exactitud publicada: ${points.map(p=>`${p.name} ${num(p.accuracy,2)} por ciento`).join('; ')}`} style={{display:'block',width:'100%',height:'auto'}}>
      {[70,75,80,85,90].map(t=><g key={t}><line x1={pos(t)} x2={pos(t)} y1="16" y2={height-35} stroke="var(--line)" strokeWidth="1"/><text x={pos(t)} y={height-14} fill="var(--ink-2)" textAnchor="middle" fontSize={narrow?13:11}>{t}</text></g>)}
      {points.map((point,i)=><g key={point.name}>
        <text x={left-8} y={32+i*42} textAnchor="end" dominantBaseline="middle" fill="var(--ink)" fontSize={narrow?13:11}>{point.name}</text>
        <circle cx={pos(point.accuracy)} cy={32+i*42} r="5" fill={point.color}/>
        <text x={pos(point.accuracy)+9} y={32+i*42} dominantBaseline="middle" fill="var(--ink)" fontSize={narrow?13:11}>{num(point.accuracy,2)}</text>
      </g>)}
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{points.map(p=>`${p.name}: ${p.detail}`).join(' · ')}.</p>
    {panel==='pretraining'&&<>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <><strong>Pretraining:</strong> {dataset === "in1k" ? "ImageNet-1k, approximately 1.3 million" : dataset === "in21k" ? "ImageNet-21k, approximately 14 million" : "JFT, approximately 303 million"}. ViT table 5 reports accuracy after fine-tuning each model on ImageNet at resolution 384. Data origin and composition and training details also change; the points do not isolate the causal effect of adding images. {dataset === "jft" ? "For JFT, table 6 identifies 7 epochs for B/16 and 14 for the L/16 shown." : ""}</> : <><strong>Preentrenamiento:</strong> {pretraining[dataset].title}. La tabla 5 de ViT informa la exactitud tras ajustar cada modelo a ImageNet con resolución 384. Cambian la procedencia y la composición de los datos y también detalles del entrenamiento; los puntos no aíslan el efecto causal de añadir imágenes.{dataset==='jft'?' En JFT, la tabla 6 identifica 7 épocas para B/16 y 14 para el L/16 mostrado.':''}</>}</p>
      <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The “CNN and ViT crossover on JFT” option explores four study sizes using approximate values digitized from the published figure.</> : <>En la opción «Cruce de CNN y ViT en JFT» puedes explorar los cuatro tamaños del estudio mediante valores aproximados digitalizados de la figura publicada.</>}</p>
    </>}
    {panel==='families'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>ViT table 6: both models are pretrained on JFT for 7 epochs and evaluated after ImageNet transfer. ResNet uses Group Normalization and standardized convolutions; the stated budgets are published pretraining compute estimates and are not identical. Two points do not determine which family would win with another budget or dataset.</> : <>Tabla 6 de ViT: ambos modelos se preentrenan en JFT durante 7 épocas y se evalúan tras transferencia a ImageNet. La ResNet usa Group Normalization y convoluciones estandarizadas; los presupuestos indicados son estimaciones publicadas de cómputo de preentrenamiento y no son idénticos. Dos puntos no determinan qué familia ganaría con otro presupuesto o conjunto.</>}</p>}
    {panel==='recipe'&&recipe==='distillation'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>DeiT table 3: ImageNet training for 300 epochs at resolution 224. The distilled variant uses a teacher and combines class and distillation heads. This is not the same comparison as ViT table 5 fine-tuning at 384.</> : <>Tabla 3 de DeiT: entrenamiento en ImageNet durante 300 épocas a resolución 224. La variante destilada usa un profesor y combina las cabezas de clase y destilación. Esta comparación no es la misma que el ajuste a 384 de la tabla 5 de ViT.</>}</p>}
    {panel==='recipe'&&recipe==='augmentation'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>DeiT table 8: DeiT-B without distillation at 224. Each technique is omitted separately without retuning other hyperparameters; this does not show that more augmentation improves every recipe. The table publishes 81.8 ± 0.2 for the full recipe; the central value is marked here without assigning unreported uncertainty to other rows.</> : <>Tabla 8 de DeiT: DeiT-B sin destilación a 224. Se omite cada técnica por separado sin reajustar los demás hiperparámetros; esto no demuestra que una aumentación mayor mejore cualquier receta. La tabla publica 81,8 ± 0,2 para la receta completa; aquí se marca el valor central, sin asignar incertidumbres no informadas a las demás filas.</>}</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Sources: <a href="https://arxiv.org/html/2010.11929" target="_blank" rel="noreferrer">ViT, tables 5 and 6</a>; <a href="https://arxiv.org/html/2012.12877" target="_blank" rel="noreferrer">DeiT, tables 3 and 8</a>. Results are specific to their models and protocols; they are not measurements made in this lesson.</> : <>Fuentes: <a href="https://arxiv.org/html/2010.11929" target="_blank" rel="noreferrer">ViT, tablas 5 y 6</a>; <a href="https://arxiv.org/html/2012.12877" target="_blank" rel="noreferrer">DeiT, tablas 3 y 8</a>. Los resultados son específicos de sus modelos y protocolos; no son mediciones realizadas en esta lección.</>}</p>
  </Widget>;
}
