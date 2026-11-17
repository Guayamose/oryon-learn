import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,dft,sigma,N} from './lib';
/** Coeficientes de Fourier, valores singulares y cociente en escala logarítmica. */
export default function PicardPlot(){
 const [noise,setNoise]=useState(.02),[cut,setCut]=useState(5);
 const m=useMemo(()=>model(noise),[noise]),bh=useMemo(()=>dft(m.b),[m]);
 const coeff=Array.from({length:17},(_,k)=>Math.hypot(bh[k].re,bh[k].im));
 return <Widget layout="bottom" hint="Cambia el ruido y observa cuándo deja de caer el coeficiente. El cociente revela los modos que amplifican perturbaciones." onReset={()=>{setNoise(.02);setCut(5);}} controls={<><Slider label="Desviación típica del ruido" value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/><Slider label="Índice de frecuencia" value={cut} min={0} max={16} step={1} onChange={setCut}/></>} readouts={<><Readout label="Valor singular" value={sigma(cut).toExponential(3)}/><Readout label="Coeficiente observado" value={coeff[cut].toExponential(3)}/><Readout label="Cociente" value={(coeff[cut]/sigma(cut)).toExponential(3)}/></>}>
 <LineChart height={300} x={{label:'frecuencia k',domain:[0,16]}} y={{label:'magnitud',log:true}} marker={cut} series={[{name:'Valor singular',points:coeff.map((_,k)=>[k,sigma(k)]),color:'var(--ink-2)'},{name:'Coeficiente |b̂|',points:coeff.map((v,k)=>[k,Math.max(v,1e-12)]),color:'var(--viz-1)'},{name:'Cociente |b̂| / σ',points:coeff.map((v,k)=>[k,Math.max(v/sigma(k),1e-12)]),color:'var(--viz-5)'}]}/>
 </Widget>;
}
