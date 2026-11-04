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

export default function DataRegimeCrossover() {
  const [panel,setPanel]=useState<Panel>('pretraining'),[dataset,setDataset]=useState<Dataset>('in1k');
  const [recipe,setRecipe]=useState<Recipe>('distillation');
  const narrow=useNarrow(),width=narrow?360:640,left=narrow?128:165,right=width-48;
  const pos=(value:number)=>left+(value-70)*(right-left)/20;
  if (panel==='curves') return <CrossoverCurves onBack={()=>setPanel('pretraining')}/>;
  const points:Point[]=panel==='pretraining'?
    [{name:'ViT-B/16',accuracy:pretraining[dataset].B,color:B,detail:'Ajuste a 384'},
     {name:'ViT-L/16',accuracy:pretraining[dataset].L,color:L,detail:'Ajuste a 384'}]
    :panel==='families'?
    [{name:'ResNet-50×2',accuracy:82.12,color:A,detail:'199 exaFLOP de preentrenamiento'},
     {name:'ViT-B/16',accuracy:84.15,color:B,detail:'224 exaFLOP de preentrenamiento'}]
    :recipe==='distillation'?
    [{name:'Sin destilar',accuracy:81.8,color:B,detail:'Clasificador de clase'},
     {name:'Destilado',accuracy:83.4,color:L,detail:'Fusión de las dos cabezas'}]
    :[{name:'Receta completa',accuracy:81.8,color:B,detail:'RandAugment y Mixup'},
      {name:'Sin RandAugment',accuracy:79.6,color:L,detail:'Resto de la receta fijo'},
      {name:'Sin Mixup',accuracy:78.7,color:A,detail:'Resto de la receta fijo'}];
  const height=63+points.length*42;
  const reset=()=>{setPanel('pretraining');setDataset('in1k');setRecipe('distillation');};
  return <Widget layout="bottom" ariaLabel="Resultados publicados de ViT, ResNet y DeiT" onReset={reset}
    hint="Elige el experimento y, cuando corresponda, el conjunto o la receta; cada punto conserva su protocolo."
    controls={<>
      <Select<Panel> label="Experimento publicado" value={panel} onChange={setPanel} options={[{value:'pretraining',label:'ViT y datos'},{value:'families',label:'CNN y ViT'},{value:'recipe',label:'Receta DeiT'},{value:'curves',label:'Cruce de CNN y ViT en JFT'}]}/>
      {panel==='pretraining'&&<Select<Dataset> label="Datos de preentrenamiento" value={dataset} onChange={setDataset} options={[{value:'in1k',label:'ImageNet-1k'},{value:'in21k',label:'ImageNet-21k'},{value:'jft',label:'JFT'}]}/>}
      {panel==='recipe'&&<Segmented<Recipe> label="Comparación de la receta" value={recipe} onChange={setRecipe} options={[{value:'distillation',label:'Destilación'},{value:'augmentation',label:'Aumentación'}]}/>}
    </>}
    readouts={<>{points.map(p=><Readout key={p.name} label={p.name} value={`${num(p.accuracy,2)} %`}/>)}</>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Los puntos son exactitudes top-1 publicadas en ImageNet. Cada vista procede de un experimento definido; el eje empieza en 70 % y no se trazan curvas entre experimentos.</p>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Exactitud publicada: ${points.map(p=>`${p.name} ${num(p.accuracy,2)} por ciento`).join('; ')}`} style={{display:'block',width:'100%',height:'auto'}}>
      {[70,75,80,85,90].map(t=><g key={t}><line x1={pos(t)} x2={pos(t)} y1="16" y2={height-35} stroke="var(--line)" strokeWidth="1"/><text x={pos(t)} y={height-14} fill="var(--ink-2)" textAnchor="middle" fontSize={narrow?13:11}>{t}</text></g>)}
      {points.map((point,i)=><g key={point.name}>
        <text x={left-8} y={32+i*42} textAnchor="end" dominantBaseline="middle" fill="var(--ink)" fontSize={narrow?13:11}>{point.name}</text>
        <circle cx={pos(point.accuracy)} cy={32+i*42} r="5" fill={point.color}/>
        <text x={pos(point.accuracy)+9} y={32+i*42} dominantBaseline="middle" fill="var(--ink)" fontSize={narrow?13:11}>{num(point.accuracy,2)}</text>
      </g>)}
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{points.map(p=>`${p.name}: ${p.detail}`).join(' · ')}.</p>
    {panel==='pretraining'&&<>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><strong>Preentrenamiento:</strong> {pretraining[dataset].title}. La tabla 5 de ViT informa la exactitud tras ajustar cada modelo a ImageNet con resolución 384. Cambian la procedencia y la composición de los datos y también detalles del entrenamiento; los puntos no aíslan el efecto causal de añadir imágenes.{dataset==='jft'?' En JFT, la tabla 6 identifica 7 épocas para B/16 y 14 para el L/16 mostrado.':''}</p>
      <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>En la opción «Cruce de CNN y ViT en JFT» puedes explorar los cuatro tamaños del estudio mediante valores aproximados digitalizados de la figura publicada.</p>
    </>}
    {panel==='families'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Tabla 6 de ViT: ambos modelos se preentrenan en JFT durante 7 épocas y se evalúan tras transferencia a ImageNet. La ResNet usa Group Normalization y convoluciones estandarizadas; los presupuestos indicados son estimaciones publicadas de cómputo de preentrenamiento y no son idénticos. Dos puntos no determinan qué familia ganaría con otro presupuesto o conjunto.</p>}
    {panel==='recipe'&&recipe==='distillation'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Tabla 3 de DeiT: entrenamiento en ImageNet durante 300 épocas a resolución 224. La variante destilada usa un profesor y combina las cabezas de clase y destilación. Esta comparación no es la misma que el ajuste a 384 de la tabla 5 de ViT.</p>}
    {panel==='recipe'&&recipe==='augmentation'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Tabla 8 de DeiT: DeiT-B sin destilación a 224. Se omite cada técnica por separado sin reajustar los demás hiperparámetros; esto no demuestra que una aumentación mayor mejore cualquier receta. La tabla publica 81,8 ± 0,2 para la receta completa; aquí se marca el valor central, sin asignar incertidumbres no informadas a las demás filas.</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Fuentes: <a href="https://arxiv.org/html/2010.11929" target="_blank" rel="noreferrer">ViT, tablas 5 y 6</a>; <a href="https://arxiv.org/html/2012.12877" target="_blank" rel="noreferrer">DeiT, tablas 3 y 8</a>. Los resultados son específicos de sus modelos y protocolos; no son mediciones realizadas en esta lección.</p>
  </Widget>;
}
