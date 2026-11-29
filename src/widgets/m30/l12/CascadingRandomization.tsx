import CascadingRandomizationEnglish from './CascadingRandomization.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Select,Readout,num} from '@/widgets/kit';
import data from './sanity.json';
import imageUrl from './cifar.png?url';

type Metric={spearman:number|null;ssim:number};
type Stage={stage:string;maps:Record<string,number[]>;metrics:Record<string,Metric>};
const stages=data.maps as Stage[];
const labels:Record<string,string>={grad:'Gradiente',grad_x_input:'Gradiente × entrada',ig:'IG',gradcam:'Grad-CAM',guided:'Guided Backprop'};
function Map({map,title}:{map:number[];title:string}){
 return <div style={{flex:'1 1 170px'}}><div>{title}</div><svg viewBox="0 0 32 32" role="img" aria-label={title} style={{width:'100%',maxWidth:250,imageRendering:'pixelated'}}>
 <image href={imageUrl} width="32" height="32"/>{map.map((v,i)=><rect key={i} x={i%32} y={Math.floor(i/32)} width="1" height="1" fill="var(--seq-600)" opacity={v*.7}/>)}
 </svg></div>;
}
/** Mapas reales de un control en cascada; mismo objetivo en todas las etapas. */
function CascadingRandomizationSpanish(){
 const [stage,setStage]=useState(0),[method,setMethod]=useState('grad');const item=stages[stage],metric=item.metrics[method];
 return <Widget layout="bottom" hint="Selecciona un método y acumula capas aleatorizadas. Las similitudes comparan con el mapa original de la misma clase objetivo."
 onReset={()=>{setStage(0);setMethod('grad')}}
 controls={<><Select label="Método" value={method} onChange={setMethod} options={data.methods.map(x=>({value:x,label:labels[x]}))}/><Slider label="Etapas aleatorizadas" value={stage} min={0} max={stages.length-1} step={1} onChange={setStage}/></>}
 readouts={<><Readout label="Última etapa" value={item.stage}/><Readout label="Spearman" value={metric.spearman===null?'No definida':num(metric.spearman,3)}/><Readout label="SSIM" value={num(metric.ssim,3)}/></>}>
 <div style={{display:'flex',gap:16,flexWrap:'wrap'}}><Map title="Modelo original" map={stages[0].maps[method]}/><Map title="Modelo después de la aleatorización" map={item.maps[method]}/></div>
 </Widget>;
}


export default function CascadingRandomization({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <CascadingRandomizationEnglish /> : <CascadingRandomizationSpanish />;
}
