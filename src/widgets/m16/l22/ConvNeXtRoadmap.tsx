import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';

type Entry={label:string; accuracy:number; gflops:number; uncertainty?:number; description:string};
const steps:Entry[]=[
  {label:'ResNet-50 original',accuracy:76.13,gflops:4.09,description:'Punto de partida con la receta original.'},
  {label:'Receta mejorada',accuracy:78.82,gflops:4.09,uncertainty:.07,description:'Cambian conjuntamente duración, optimización y regularización.'},
  {label:'Proporción de etapas',accuracy:79.36,gflops:4.53,uncertainty:.07,description:'Se redistribuyen bloques entre etapas.'},
  {label:'Tallo de parches',accuracy:79.51,gflops:4.42,uncertainty:.18,description:'Un tallo tipo patchify sustituye al tallo anterior.'},
  {label:'Convolución depthwise',accuracy:78.28,gflops:2.35,uncertainty:.08,description:'La sustitución en el modelo anterior reduce coste y también precisión.'},
  {label:'Más anchura',accuracy:80.50,gflops:5.27,uncertainty:.02,description:'Se amplían canales tras introducir depthwise.'},
  {label:'Bloque invertido',accuracy:80.64,gflops:4.64,uncertainty:.03,description:'La estructura del bloque cambia sobre el estado anterior.'},
  {label:'Depthwise antes del MLP',accuracy:79.92,gflops:4.07,uncertainty:.08,description:'Se cambia el orden de operaciones.'},
  {label:'Núcleo 7 × 7',accuracy:80.57,gflops:4.15,uncertainty:.14,description:'Una de las alternativas de tamaño del núcleo, elegida para continuar.'},
  {label:'GELU',accuracy:80.62,gflops:4.15,uncertainty:.14,description:'Se cambia la activación.'},
  {label:'Menos activaciones',accuracy:81.27,gflops:4.15,uncertainty:.06,description:'Se eliminan activaciones intermedias del bloque.'},
  {label:'Menos normalizaciones',accuracy:81.41,gflops:4.15,uncertainty:.09,description:'Se eliminan normalizaciones intermedias.'},
  {label:'LayerNorm',accuracy:81.47,gflops:4.46,uncertainty:.09,description:'LayerNorm sustituye a BatchNorm en el régimen publicado.'},
  {label:'Downsampling separado',accuracy:81.97,gflops:4.49,uncertainty:.06,description:'La reducción de resolución se separa en su propia capa.'},
];
type Kernel='5'|'7'|'9'|'11';
const kernels:Record<Kernel,Entry>={
  '5':{label:'Núcleo 5 × 5',accuracy:80.35,gflops:4.10,uncertainty:.08,description:'Alternativa medida desde el mismo estado anterior.'},
  '7':steps[8],
  '9':{label:'Núcleo 9 × 9',accuracy:80.57,gflops:4.21,uncertainty:.06,description:'Alternativa medida desde el mismo estado anterior.'},
  '11':{label:'Núcleo 11 × 11',accuracy:80.47,gflops:4.29,uncertainty:.11,description:'Alternativa medida desde el mismo estado anterior.'},
};

export default function ConvNeXtRoadmap({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const enLabels=['Original ResNet-50','Improved recipe','Stage ratio','Patch stem','Depthwise convolution','Greater width','Inverted block','Depthwise before MLP','7 × 7 kernel','GELU','Fewer activations','Fewer normalizations','LayerNorm','Separate downsampling'];
 const enDescriptions=['Starting point with the original recipe.','Duration, optimization and regularization change together.','Blocks are redistributed between stages.','A patchify-like stem replaces the previous stem.','Replacing the previous model reduces both cost and accuracy.','Channels are widened after introducing depthwise.','Block structure changes from the previous state.','The order of operations changes.','One kernel size alternative, chosen to continue.','The activation changes.','Intermediate block activations are removed.','Intermediate normalizations are removed.','LayerNorm replaces BatchNorm in the published setting.','Resolution reduction is separated into its own layer.'];
 const [index,setIndex]=useState(1),[kernel,setKernel]=useState<Kernel>('7');
  const current=index===8?kernels[kernel]:steps[index],previous=steps[Math.max(0,index-1)];
  const x=(value:number)=>85+(value-74)*20;
  const items=index===0?[current]:[previous,current];
  return <Widget layout="bottom" ariaLabel={en?"Published ConvNeXt ablations":"Ablaciones publicadas de ConvNeXt"} onReset={()=>{setIndex(1);setKernel('7');}}
    hint={en?"Move through measured states. At the kernel step compare alternative sizes from the same starting point.":"Avanza por los estados medidos. En el paso de núcleo puedes comparar tamaños alternativos desde el mismo punto de partida."}
    controls={<><Slider label={en?"Published state":"Estado publicado"} min={0} max={steps.length-1} step={1} value={index} onChange={setIndex}/>
      {index===8&&<Segmented<Kernel> label={en?"Kernel size":"Tamaño del núcleo"} value={kernel} onChange={setKernel} options={[{value:'5',label:'5 × 5'},{value:'7',label:'7 × 7'},{value:'9',label:'9 × 9'},{value:'11',label:'11 × 11'}]}/>}</>}
    readouts={<><Readout label={en?"Current top-1":"Top-1 actual"} value={`${num(current.accuracy,2)} %`}/><Readout label={en?"Published GFLOPs":"GFLOPs publicados"} value={num(current.gflops,2)}/>
      <Readout label={en?"Change from previous state":"Cambio respecto al estado anterior"} value={index===0?(en?"Not applicable":"No aplicable"):`${current.accuracy>=previous.accuracy?'+':''}${num(current.accuracy-previous.accuracy,2)} ${en ? "points" : "puntos"}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><strong>{en ? (index === 8 ? `${kernel} × ${kernel} kernel` : enLabels[index]) : current.label}.</strong> {en ? (index === 8 && kernel !== "7" ? "Alternative measured from the same previous state." : enDescriptions[index]) : current.description}</p>
    <svg viewBox="0 0 360 132" role="img" aria-label={en ? `Current state accuracy ${num(current.accuracy,2)} percent` : `Exactitud del estado actual ${num(current.accuracy,2)} por ciento`} style={{display:'block',width:'100%',height:'auto'}}>
      {[74,76,78,80,82,84].map(t=><g key={t}><line x1={x(t)} x2={x(t)} y1="12" y2="101" stroke="var(--line)"/><text x={x(t)} y="120" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{t}</text></g>)}
      {items.map((entry,i)=>{const y=37+43*i,color=items.length===1||i===1?'var(--viz-1)':'var(--viz-2)';return <g key={entry.label}><text x="77" y={y} textAnchor="end" dominantBaseline="middle" fill="var(--ink)" fontSize="11">{items.length===1?(en?"Current":"Actual"):i===0?(en?"Previous":"Anterior"):(en?"Current":"Actual")}</text>
        <circle cx={x(entry.accuracy)} cy={y} r="4" fill={color}/>
        {entry.uncertainty!==undefined&&<><line x1={x(entry.accuracy-entry.uncertainty)} x2={x(entry.accuracy+entry.uncertainty)} y1={y} y2={y} stroke="var(--ink)" strokeWidth="1"/><line x1={x(entry.accuracy-entry.uncertainty)} x2={x(entry.accuracy-entry.uncertainty)} y1={y-5} y2={y+5} stroke="var(--ink)"/><line x1={x(entry.accuracy+entry.uncertainty)} x2={x(entry.accuracy+entry.uncertainty)} y1={y-5} y2={y+5} stroke="var(--ink)"/></>}
        <text x="357" y={y} textAnchor="end" dominantBaseline="middle" fill="var(--ink)" fontSize="10">{num(entry.accuracy,2)}{entry.uncertainty!==undefined?` ± ${num(entry.uncertainty,2)}`:''}</text></g>;})}
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>{index > 0 ? `Previous: ${enLabels[index-1]}. ` : ""} Steps are cumulative and each change is measured from the prior state. Kernel sizes are alternatives, not additive steps; afterward the 7 × 7 trajectory resumes even if another alternative is selected.</> : <>{index>0?`Anterior: ${previous.label}. `:''}Los pasos son acumulativos y cada cambio se mide sobre el estado anterior. Los tamaños de núcleo son alternativas, no pasos que se puedan sumar; después se retoma la trayectoria de 7 × 7 aunque hayas seleccionado otra alternativa.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>ImageNet-1k top-1 and GFLOPs from <a href="https://arxiv.org/html/2201.03545" target="_blank" rel="noreferrer">ConvNeXt table 10</a>. {current.uncertainty !== undefined ? `The table reports mean ± ${num(current.uncertainty,2)} points of standard deviation for this state, over three seeds.` : "The starting point is an external reference for which the table provides no standard deviation."} Horizontal bars show each state’s published standard deviation, not a confidence interval for the difference. Changing the recipe also changes the budget; the difference between states alone does not identify a universal cause. The accuracy axis starts at 74%.</> : <>Top-1 ImageNet-1k y GFLOPs de la <a href="https://arxiv.org/html/2201.03545" target="_blank" rel="noreferrer">tabla 10 de ConvNeXt</a>. {current.uncertainty!==undefined?`La tabla informa media ± ${num(current.uncertainty,2)} puntos de desviación estándar para este estado, con tres semillas.`:'El punto de partida es una referencia externa para la que la tabla no indica desviación estándar.'} Las barras horizontales representan la desviación estándar publicada de cada estado, no un intervalo de confianza de la diferencia. Cambiar la receta también cambia el presupuesto; la diferencia entre estados no identifica por sí sola una causa universal. El eje de precisión empieza en 74 %.</>}</p>
  </Widget>;
}
