import { useState } from 'react';
import { Widget, Segmented, Player, useStepper, Readout, num } from '@/widgets/kit';
import data from './fourier-data.json';
type Mode='0'|'2'|'5'|'8';
function pixels(image:number[][][],label:string){
 return <svg viewBox="0 0 28 28" role="img" aria-label={label} style={{width:'100%',maxWidth:280,imageRendering:'pixelated'}}>
  {image.flatMap((row,y)=>row.map((c,x)=><rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={`rgb(${c.join(' ')})`}/>))}
 </svg>;
}
export default function FourierImageFit({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [mode,setMode]=useState<Mode>('0');const stepper=useStepper(4,{interval:650});const frame=data.runs[mode][stepper.step];
 return <Widget layout="bottom" hint={english ? "Four MLPs were trained on the same 220 noisy pixels. MSE evaluates the remaining 564 pixels against the clean image." : "Se entrenaron cuatro MLP sobre los mismos 220 píxeles ruidosos. MSE evalúa los 564 píxeles restantes frente a la imagen limpia."} onReset={()=>{setMode('0');stepper.reset();}}
  controls={<><Segmented label={english ? "Frequencies per coordinate" : "Frecuencias por coordenada"} value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'0',label:(english ? 'No Fourier' : 'Sin Fourier')},{value:'2',label:'2'},{value:'5',label:'5'},{value:'8',label:'8'}]}/><Player stepper={stepper} label={i=>`${[0,100,400,800][i]} ${english ? "steps" : "pasos"}`}/></>}
  readouts={<><Readout label={english ? "Held-out MSE" : "MSE retenido"} value={num(frame.heldMse,4)}/><Readout label={english ? "Clean training MSE" : "MSE entrenamiento limpio"} value={num(frame.trainMse,4)}/></>}>
  <div style={{display:'flex',flexWrap:'wrap',gap:16}}><div style={{flex:'1 1 200px'}}><p>{english ? "Synthetic image" : "Imagen sintética"}</p>{pixels(data.target,english ? 'Reference synthetic image' : 'Imagen sintética de referencia')}</div><div style={{flex:'1 1 200px'}}><p>{english ? "MLP prediction" : "Predicción del MLP"}</p>{pixels(frame.image,english ? 'Prediction learned from coordinates' : 'Predicción aprendida a partir de coordenadas')}</div></div>
  <p>{english ? "Network-generated RGB without visual smoothing. More frequencies increase capacity and can worsen interpolation or fit noise." : "RGB generado por las redes, sin suavizado visual. Más frecuencias aumentan la capacidad y pueden empeorar interpolación o ajustarse al ruido."}</p>
 </Widget>;
}
