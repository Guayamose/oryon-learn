import {useEffect,useRef,useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
import data from './inversion-data.json';
function Pixels({pixels,label}:{pixels:number[];label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const canvas=ref.current,ctx=canvas?.getContext('2d');if(!ctx)return;const img=ctx.createImageData(16,16);for(let i=0;i<256;i++){img.data[4*i]=pixels[3*i];img.data[4*i+1]=pixels[3*i+1];img.data[4*i+2]=pixels[3*i+2];img.data[4*i+3]=255;}ctx.putImageData(img,0,0);},[pixels]);
 return <div><div>{label}</div><canvas ref={ref} width={16} height={16} role="img" aria-label={label} style={{width:160,height:160,imageRendering:'pixelated',border:'1px solid var(--line)',maxWidth:'100%'}}/></div>;
}
export default function GradientReconstruction(){
 const [setting,setSetting]=useState('0'),[step,setStep]=useState('150');const item=data.cases[Number(setting)],snap=item.snapshots.find(x=>x.step===Number(step))??item.snapshots[0];
 return <Widget locale="en" layout="bottom" hint="The label, architecture, and initial weights are known; do not extrapolate this reconstruction to other threats." onReset={()=>{setSetting('0');setStep('150');}}
  controls={<><Select label="Condition" value={setting} onChange={setSetting} options={[{value:'0',label:"Batch 1, one step, no noise"},{value:'1',label:"Batch 4, one step, no noise"},{value:'2',label:"Batch 1, two steps, no noise"},{value:'3',label:"Batch 1, one step, noise 0.01"}]}/><Select label="Iteration" value={step} onChange={setStep} options={['0','25','75','150'].map(value=>({value,label:value}))}/></>}
  readouts={<><Readout label="batch mean squared error" value={num(snap.mse,8)}/><Readout label="Norm before clipping" value={num(item.norm,4)}/></>}>
  <div style={{padding:'1rem',display:'flex',gap:'1rem',flexWrap:'wrap'}}><Pixels pixels={data.originals[0]} label="Public original image, index 0"/><Pixels pixels={snap.image} label={`Reconstruction, iteration ${snap.step}`}/></div>
  <div style={{padding:'0 1rem 1rem'}}>CIFAR-10 test images reduced to 16×16; a CNN built from scratch and one run per condition. Batch 4 shows the first example, but MSE averages the four images. Gaussian noise added to the clipped update; σ=0.01 alone does not certify DP.</div>
 </Widget>;
}
