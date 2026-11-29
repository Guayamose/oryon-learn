import GradientReconstructionEnglish from './GradientReconstruction.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useEffect,useRef,useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
import data from './inversion-data.json';
function Pixels({pixels,label}:{pixels:number[];label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const canvas=ref.current,ctx=canvas?.getContext('2d');if(!ctx)return;const img=ctx.createImageData(16,16);for(let i=0;i<256;i++){img.data[4*i]=pixels[3*i];img.data[4*i+1]=pixels[3*i+1];img.data[4*i+2]=pixels[3*i+2];img.data[4*i+3]=255;}ctx.putImageData(img,0,0);},[pixels]);
 return <div><div>{label}</div><canvas ref={ref} width={16} height={16} role="img" aria-label={label} style={{width:160,height:160,imageRendering:'pixelated',border:'1px solid var(--line)',maxWidth:'100%'}}/></div>;
}
function GradientReconstructionSpanish(){
 const [setting,setSetting]=useState('0'),[step,setStep]=useState('150');const item=data.cases[Number(setting)],snap=item.snapshots.find(x=>x.step===Number(step))??item.snapshots[0];
 return <Widget layout="bottom" hint="La etiqueta, arquitectura y pesos iniciales se conocen; no extrapoles esta reconstrucción a otras amenazas." onReset={()=>{setSetting('0');setStep('150');}}
  controls={<><Select label="Condición" value={setting} onChange={setSetting} options={[{value:'0',label:'Lote 1, un paso, sin ruido'},{value:'1',label:'Lote 4, un paso, sin ruido'},{value:'2',label:'Lote 1, dos pasos, sin ruido'},{value:'3',label:'Lote 1, un paso, ruido 0,01'}]}/><Select label="Iteración" value={step} onChange={setStep} options={['0','25','75','150'].map(value=>({value,label:value}))}/></>}
  readouts={<><Readout label="MSE medio del lote" value={num(snap.mse,8)}/><Readout label="Norma antes del recorte" value={num(item.norm,4)}/></>}>
  <div style={{padding:'1rem',display:'flex',gap:'1rem',flexWrap:'wrap'}}><Pixels pixels={data.originals[0]} label="Imagen pública original, índice 0"/><Pixels pixels={snap.image} label={`Reconstrucción, iteración ${snap.step}`}/></div>
  <div style={{padding:'0 1rem 1rem'}}>Imágenes de test CIFAR-10 reducidas a 16×16; CNN propia y una ejecución por condición. En lote 4 se muestra el primer ejemplo, pero la MSE promedia las cuatro imágenes. Ruido gaussiano añadido a la actualización recortada; σ=0,01 por sí solo no certifica DP.</div>
 </Widget>;
}


export default function GradientReconstruction({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <GradientReconstructionEnglish /> : <GradientReconstructionSpanish />;
}
