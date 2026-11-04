import { useState } from 'react';
import { Slider, Widget, num, r2, rng } from '@/widgets/kit';
import data from './digit-scales.json';

type Pixel=number|null;
type Frame={pixels:Pixel[];nfe:number;detail:string};
const original=data.image.flat();
const blank=()=>Array<Pixel>(64).fill(null);

function rasterFrames():Frame[]{
  const result:Frame[]=[{pixels:blank(),nfe:0,detail:'0 de 64 píxeles'}];
  const pixels=blank();
  const oracle=(i:number)=>original[i];
  for(let i=0;i<64;i++){
    // Oráculo didáctico: devuelve el siguiente píxel del dígito conocido.
    pixels[i]=oracle(i);
    result.push({pixels:pixels.slice(),nfe:i+1,detail:`${i+1} de 64 píxeles`});
  }
  return result;
}

function maskFrames():Frame[]{
  const result:Frame[]=[{pixels:blank(),nfe:0,detail:'64 posiciones ocultas'}];
  const pixels=blank();
  // Prioridad heurística fijada por el píxel real, no confianza de una red.
  const oracle=()=>original.map((v,i)=>({i,value:v,priority:Math.abs(v-.5)}));
  for(let step=1;step<=4;step++){
    const order=oracle().filter(item=>pixels[item.i]===null).sort((a,b)=>b.priority-a.priority||a.i-b.i);
    for(const item of order.slice(0,16))pixels[item.i]=item.value;
    result.push({pixels:pixels.slice(),nfe:step,detail:`${64-16*step} posiciones ocultas`});
  }
  return result;
}

function scaleFrames():Frame[]{
  const tokenCounts=[0,1,5,21,85];
  const oracle=(i:number)=>data.reconstructions[i].flat();
  return [{pixels:blank(),nfe:0,detail:'0 tokens'},...data.sides.map((_,i)=>({
    pixels:oracle(i),nfe:i+1,detail:`${tokenCounts[i+1]} tokens acumulados`
  }))];
}

function diffusionFrames():Frame[]{
  const random=rng(2801),noise=original.map(()=>random.normal());
  const oracle=()=>noise;
  let pixels=original.map((value,i)=>value+noise[i]);
  const frames:Frame[]=[{pixels:pixels.slice(),nfe:0,detail:'σ = 1.000'}];
  for(let step=1;step<=8;step++){
    const estimate=oracle(),sigma=(8-step)/8;
    pixels=pixels.map((value,i)=>value-estimate[i]/8);
    frames.push({pixels:pixels.slice(),nfe:step,detail:`σ = ${num(sigma,3)}`});
  }
  return frames;
}

const methods=[
  {name:'Raster',frames:rasterFrames(),explain:'Un píxel por llamada al oráculo, de izquierda a derecha.'},
  {name:'Enmascarado',frames:maskFrames(),explain:'16 píxeles por pasada, ordenados por una prioridad heurística.'},
  {name:'Por escalas',frames:scaleFrames(),explain:'Reconstrucciones del cuantizador residual de la celda, una escala por pasada.'},
  {name:'Difusión',frames:diffusionFrames(),explain:'Ocho pasos VE con un oráculo que conoce el ruido añadido.'},
];

function ImageGrid({pixels,label}:{pixels:Pixel[];label:string}){
  return <svg viewBox="0 0 80 80" role="img" aria-label={label} style={{width:'100%',maxWidth:150,height:'auto',display:'block',margin:'0 auto'}}>
    {pixels.map((value,i)=><g key={i}>
      <rect x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10" fill={value===null?'var(--surface-3)':'var(--surface)'} stroke="var(--line)" strokeWidth=".35"/>
      {value!==null&&<rect x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10" fill="var(--ink)" fillOpacity={r2(Math.max(0,Math.min(1,value)))} />}
    </g>)}
  </svg>;
}

export default function GenerationOrderGallery(){
  const [progress,setProgress]=useState(50);
  return <Widget layout="bottom" hint="Mueve el progreso y compara qué información revela cada recorrido." onReset={()=>setProgress(50)}
    controls={<Slider label="Progreso común (%)" value={progress} min={0} max={100} step={1} onChange={setProgress}/>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Progreso normalizado</span><br/><strong>{progress}%</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Dato de referencia</span><br/><strong>dígito 8×8</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .7rem'}}>Cuatro algoritmos con oráculos recorren el mismo dígito real. La comparación ilustra el orden, no son cuatro modelos entrenados generando la imagen.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:'.8rem'}}>
      {methods.map(method=>{
        const index=Math.floor(progress*(method.frames.length-1)/100),frame=method.frames[index];
        return <div key={method.name} style={{border:'1px solid var(--line)',borderRadius:8,padding:'.6rem',minWidth:0}}>
          <strong>{method.name}</strong><div style={{margin:'.5rem 0'}}><ImageGrid pixels={frame.pixels} label={`${method.name}, ${frame.detail}`}/></div>
          <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{frame.nfe} llamadas al oráculo<br/>{frame.detail}</div>
          <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{method.explain}</p>
        </div>;
      })}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.8rem 0 0'}}>El dígito es la imagen 0 de <code>load_digits()</code>; la secuencia por escalas viene de <code>var_digits.py</code>. El enmascarado usa una prioridad calculada con el dato conocido y difusión usa ruido de semilla 2801. Se recorta el rango solo para mostrarlo. Las llamadas cuentan únicamente estas simulaciones: no incluyen tokenización, entrenamiento ni latencias y no son NFE de modelos publicados. En el método por escalas, la reconstrucción final tiene cuantización y no coincide exactamente con el dato.</p>
  </Widget>;
}
