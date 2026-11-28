import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,dft,sigma,N} from './lib';
/** Coeficientes de Fourier, valores singulares y cociente en escala logarítmica. */
export default function PicardPlot({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [noise,setNoise]=useState(.02),[cut,setCut]=useState(5);
 const m=useMemo(()=>model(noise),[noise]),bh=useMemo(()=>dft(m.b),[m]);
 const coeff=Array.from({length:17},(_,k)=>Math.hypot(bh[k].re,bh[k].im));
 return <Widget layout="bottom" hint={en?'Change noise and observe when the coefficient stops falling. The ratio reveals modes that amplify perturbations.':'Cambia el ruido y observa cuándo deja de caer el coeficiente. El cociente revela los modos que amplifican perturbaciones.'} onReset={()=>{setNoise(.02);setCut(5);}} controls={<><Slider label={en?'Noise standard deviation':'Desviación típica del ruido'} value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/><Slider label={en?'Frequency index':'Índice de frecuencia'} value={cut} min={0} max={16} step={1} onChange={setCut}/></>} readouts={<><Readout label={en?'Singular value':'Valor singular'} value={sigma(cut).toExponential(3)}/><Readout label={en?'Observed coefficient':'Coeficiente observado'} value={coeff[cut].toExponential(3)}/><Readout label={en?'Ratio':'Cociente'} value={(coeff[cut]/sigma(cut)).toExponential(3)}/></>}>
 <LineChart height={300} x={{label:en?'frequency k':'frecuencia k',domain:[0,16]}} y={{label:en?'magnitude':'magnitud',log:true}} marker={cut} series={[{name:en?'Singular value':'Valor singular',points:coeff.map((_,k)=>[k,sigma(k)]),color:'var(--ink-2)'},{name:en?'Coefficient |b̂|':'Coeficiente |b̂|',points:coeff.map((v,k)=>[k,Math.max(v,1e-12)]),color:'var(--viz-1)'},{name:en?'Ratio |b̂| / σ':'Cociente |b̂| / σ',points:coeff.map((v,k)=>[k,Math.max(v/sigma(k),1e-12)]),color:'var(--viz-5)'}]}/>
 </Widget>;
}
