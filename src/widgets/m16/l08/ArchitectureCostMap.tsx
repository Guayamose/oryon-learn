import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, fmtCount, r2 } from '@/widgets/kit';

type Architecture = 'alexnet' | 'vgg16';
type Metric = 'params' | 'mac';
type Head = 'dense' | 'gap';
type Layer = {name:string;params:number;mac:number;size:string};
type Spec = {out:number;k:number;s:number;p:number}| 'pool';
const alex:Spec[]=[{out:64,k:11,s:4,p:2},'pool',{out:192,k:5,s:1,p:2},'pool',{out:384,k:3,s:1,p:1},{out:256,k:3,s:1,p:1},{out:256,k:3,s:1,p:1},'pool'];
const vgg:Spec[]=[{out:64,k:3,s:1,p:1},{out:64,k:3,s:1,p:1},'pool',...([128,128] as number[]).map(out=>({out,k:3,s:1,p:1})),'pool',...([256,256,256] as number[]).map(out=>({out,k:3,s:1,p:1})),'pool',...([512,512,512] as number[]).map(out=>({out,k:3,s:1,p:1})),'pool',...([512,512,512] as number[]).map(out=>({out,k:3,s:1,p:1})),'pool'];

function calculate(model:Architecture,input:number,head:Head){
  let spatial=input,channels=3,conv=0; const layers:Layer[]=[];
  for(const layer of model==='alexnet'?alex:vgg){
    if(layer==='pool') {const kernel=model==='alexnet'?3:2;spatial=Math.floor((spatial-kernel)/2)+1;continue;}
    spatial=Math.floor((spatial+2*layer.p-layer.k)/layer.s)+1;
    const weights=layer.out*channels*layer.k*layer.k;
    layers.push({name:`conv${++conv}`,params:weights+layer.out,mac:weights*spatial*spatial,size:`${layer.out}×${spatial}×${spatial}`});channels=layer.out;
  }
  const flattened=channels*(model==='alexnet'?6*6:7*7);
  const dims=head==='dense'?[flattened,4096,4096,1000]:[channels,1000];
  for(let i=0;i<dims.length-1;i++)layers.push({name:head==='dense'?`fc${i+1}`:'GAP + fc',params:(dims[i]+1)*dims[i+1],mac:dims[i]*dims[i+1],size:String(dims[i+1])});
  return layers;
}

export default function ArchitectureCostMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [model,setModel]=useState<Architecture>('vgg16'),[metric,setMetric]=useState<Metric>('params'),[head,setHead]=useState<Head>('dense'),[input,setInput]=useState(224);
  const layers=useMemo(()=>calculate(model,input,head),[model,input,head]);
  const total=layers.reduce((s,v)=>s+v[metric],0),max=Math.max(...layers.map(v=>v[metric]),1);
  const conv=layers.filter(l=>l.name.startsWith('conv')).reduce((s,v)=>s+v[metric],0);
  return <Widget locale={locale} layout="bottom" hint={tr("Compara parámetros con MAC y cambia la cabeza o la resolución.", "Compare parameters with MACs and change the head or resolution.")} onReset={()=>{setModel('vgg16');setMetric('params');setHead('dense');setInput(224);}}
    controls={<><Segmented<Architecture> label={tr("Arquitectura", "Architecture")} value={model} onChange={setModel} options={[{value:'alexnet',label:'AlexNet'}, {value:'vgg16',label:'VGG-16'}]}/><Segmented<Metric> label={tr("Qué contar", "What to count")} value={metric} onChange={setMetric} options={[{value:'params',label:tr("Parámetros", "Parameters")}, {value:'mac',label:'MAC'}]}/><Segmented<Head> label={tr("Cabeza", "Head")} value={head} onChange={setHead} options={[{value:'dense',label:tr("Densa", "Dense")}, {value:'gap',label:tr("GAP + lineal", "GAP + linear")}]}/><Slider label={tr("Lado de entrada", "Input side length")} min={160} max={256} step={32} value={input} onChange={setInput}/></>}
    readouts={<><Readout label={metric==='params'?tr("Total de parámetros", "Total parameters"):tr("MAC por imagen", "MACs per image")} value={fmtCount(total)} emphasis/><Readout label={tr("Fracción en convoluciones", "Fraction in convolutions")} value={`${r2(100*conv/total)} %`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Recuento de las configuraciones de torchvision para una imagen cuadrada, con sesgos. El MAC cuenta una multiplicación acumulada; excluye activaciones, pooling, sesgos y backward. Al cambiar la cabeza se define otra arquitectura, no se conservan automáticamente las predicciones.", "Counts for torchvision configurations with a square image and biases. One MAC counts a multiply-accumulate; activations, pooling, biases and backward are excluded from MACs. Changing the head defines a different architecture and does not automatically preserve predictions.")}</p>
    <div role="table" aria-label={(locale === 'en' ? `Per-layer cost for ${model}` : `Coste por capa de ${model}`)} style={{display:'grid',gridTemplateColumns:'minmax(54px,auto) minmax(0,1fr) minmax(72px,auto)',gap:'4px 8px',alignItems:'center',fontSize:'var(--text-xs)'}}>
      {layers.map(layer=><div key={layer.name} role="row" style={{display:'contents'}}><span>{layer.name}</span><span style={{height:12,background:'var(--viz-surface)',border:'1px solid var(--line)'}}><span style={{display:'block',height:'100%',width:`${r2(100*layer[metric]/max)}%`,background:layer.name.startsWith('conv')?'var(--viz-1)':'var(--viz-2)'}}/></span><span style={{textAlign:'right',whiteSpace:'nowrap'}} title={(locale === 'en' ? `Output ${layer.size}` : `Salida ${layer.size}`)}>{fmtCount(layer[metric])}</span></div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("La cabeza densa usa pooling adaptativo a 6×6 en AlexNet y 7×7 en VGG, incluso al variar el tamaño de entrada. GAP promedia cada mapa y aprende un clasificador nuevo. Las barras comparten una escala dentro del estado actual; dos FLOP por MAC es una convención posible, no una medida de latencia.", "The dense head uses adaptive pooling to 6×6 in AlexNet and 7×7 in VGG, even when input size changes. GAP averages each map and learns a new classifier. Bars share a scale within the current state; two FLOPs per MAC is one convention, not a latency measurement.")}</p>
  </Widget>;
}
