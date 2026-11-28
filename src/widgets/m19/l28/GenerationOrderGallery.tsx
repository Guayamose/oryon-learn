import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Slider, Widget, num, r2, rng } from '@/widgets/kit';
import data from './digit-scales.json';

type Pixel=number|null;
type Frame={pixels:Pixel[];nfe:number;detail:readonly [string, string]};
const original=data.image.flat();
const blank=()=>Array<Pixel>(64).fill(null);

function rasterFrames():Frame[]{
  const result:Frame[]=[{pixels:blank(),nfe:0,detail:['0 de 64 píxeles', '0 of 64 pixels']}];
  const pixels=blank();
  const oracle=(i:number)=>original[i];
  for(let i=0;i<64;i++){
    // Oráculo didáctico: devuelve el siguiente píxel del dígito conocido.
    pixels[i]=oracle(i);
    result.push({pixels:pixels.slice(),nfe:i+1,detail:[`${i+1} de 64 píxeles`, `${i+1} of 64 pixels`]});
  }
  return result;
}

function maskFrames():Frame[]{
  const result:Frame[]=[{pixels:blank(),nfe:0,detail:['64 posiciones ocultas', '64 hidden positions']}];
  const pixels=blank();
  // Prioridad heurística fijada por el píxel real, no confianza de una red.
  const oracle=()=>original.map((v,i)=>({i,value:v,priority:Math.abs(v-.5)}));
  for(let step=1;step<=4;step++){
    const order=oracle().filter(item=>pixels[item.i]===null).sort((a,b)=>b.priority-a.priority||a.i-b.i);
    for(const item of order.slice(0,16))pixels[item.i]=item.value;
    result.push({pixels:pixels.slice(),nfe:step,detail:[`${64-16*step} posiciones ocultas`, `${64-16*step} hidden positions`]});
  }
  return result;
}

function scaleFrames():Frame[]{
  const tokenCounts=[0,1,5,21,85];
  const oracle=(i:number)=>data.reconstructions[i].flat();
  return [{pixels:blank(),nfe:0,detail:['0 tokens', '0 tokens']},...data.sides.map((_, i): Frame => ({
    pixels:oracle(i),nfe:i+1,detail:[`${tokenCounts[i+1]} tokens acumulados`, `${tokenCounts[i+1]} total tokens`]
  }))];
}

function diffusionFrames():Frame[]{
  const random=rng(2801),noise=original.map(()=>random.normal());
  const oracle=()=>noise;
  let pixels=original.map((value,i)=>value+noise[i]);
  const frames:Frame[]=[{pixels:pixels.slice(),nfe:0,detail:['σ = 1.000', 'σ = 1.000']}];
  for(let step=1;step<=8;step++){
    const estimate=oracle(),sigma=(8-step)/8;
    pixels=pixels.map((value,i)=>value-estimate[i]/8);
    frames.push({pixels:pixels.slice(),nfe:step,detail:[`σ = ${num(sigma,3)}`, `σ = ${num(sigma,3)}`]});
  }
  return frames;
}

const methods=[
  {name:['Raster','Raster'],frames:rasterFrames(),explain:['Un píxel por llamada al oráculo, de izquierda a derecha.', 'One pixel per oracle call, from left to right.']},
  {name:['Enmascarado','Masked'],frames:maskFrames(),explain:['16 píxeles por pasada, ordenados por una prioridad heurística.', 'Sixteen pixels per pass, ordered by a heuristic priority.']},
  {name:['Por escalas','By scale'],frames:scaleFrames(),explain:['Reconstrucciones del cuantizador residual de la celda, una escala por pasada.', 'Reconstructions from the code cell’s residual quantizer, one scale per pass.']},
  {name:['Difusión','Diffusion'],frames:diffusionFrames(),explain:['Ocho pasos VE con un oráculo que conoce el ruido añadido.', 'Eight VE steps with an oracle that knows the added noise.']},
];

function ImageGrid({pixels,label}:{pixels:Pixel[];label:string}){
  return <svg viewBox="0 0 80 80" role="img" aria-label={label} style={{width:'100%',maxWidth:150,height:'auto',display:'block',margin:'0 auto'}}>
    {pixels.map((value,i)=><g key={i}>
      <rect x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10" fill={value===null?'var(--surface-3)':'var(--surface)'} stroke="var(--line)" strokeWidth=".35"/>
      {value!==null&&<rect x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10" fill="var(--ink)" fillOpacity={r2(Math.max(0,Math.min(1,value)))} />}
    </g>)}
  </svg>;
}

export default function GenerationOrderGallery({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [progress,setProgress]=useState(50);
  return <Widget locale={locale} layout="bottom" hint={en ? "Move the progress slider and compare which information each order reveals." : "Mueve el progreso y compara qué información revela cada recorrido."} onReset={()=>setProgress(50)}
    controls={<Slider label={en ? "Shared progress (%)" : "Progreso común (%)"} value={progress} min={0} max={100} step={1} onChange={setProgress}/>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? <>Normalized progress</> : <>Progreso normalizado</>}</span><br/><strong>{progress}%</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? <>Reference data</> : <>Dato de referencia</>}</span><br/><strong>{en ? <>8×8 digit</> : <>dígito 8×8</>}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .7rem'}}>{en ? <>Four oracle-based algorithms traverse the same real digit to illustrate different generation orders.</> : <>Cuatro algoritmos con oráculos recorren el mismo dígito real. La comparación ilustra el orden, no son cuatro modelos entrenados generando la imagen.</>}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:'.8rem'}}>
      {methods.map(method=>{
        const index=Math.floor(progress*(method.frames.length-1)/100),frame=method.frames[index];
        return <div key={method.name[en ? 1 : 0]} style={{border:'1px solid var(--line)',borderRadius:8,padding:'.6rem',minWidth:0}}>
          <strong>{method.name[en ? 1 : 0]}</strong><div style={{margin:'.5rem 0'}}><ImageGrid pixels={frame.pixels} label={`${method.name[en ? 1 : 0]}, ${frame.detail[en ? 1 : 0]}`}/></div>
          <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{frame.nfe} {en ? 'oracle calls' : 'llamadas al oráculo'}<br/>{frame.detail[en ? 1 : 0]}</div>
          <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{method.explain[en ? 1 : 0]}</p>
        </div>;
      })}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.8rem 0 0'}}>{en ? <>The digit is image 0 from <code>load_digits()</code>. The scale sequence comes from <code>var_digits.py</code>. Masking uses priorities computed from the known example, and diffusion uses noise with seed 2801. Values are clipped for display. Call counts cover these simulations, excluding tokenization, training and latency. The final multiscale reconstruction has quantization error.</> : <>El dígito es la imagen 0 de <code>load_digits()</code>; la secuencia por escalas viene de <code>var_digits.py</code>. El enmascarado usa una prioridad calculada con el dato conocido y difusión usa ruido de semilla 2801. Se recorta el rango solo para mostrarlo. Las llamadas cuentan únicamente estas simulaciones: no incluyen tokenización, entrenamiento ni latencias y no son NFE de modelos publicados. En el método por escalas, la reconstrucción final tiene cuantización y no coincide exactamente con el dato.</>}</p>
  </Widget>;
}
