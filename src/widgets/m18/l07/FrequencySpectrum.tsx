import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Espectro RoPE y correlación de vectores idénticos de igual energía en cada par. */
export default function FrequencySpectrum({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [base, setBase] = useState(4);
  const [d, setD] = useState(32);
  const [context, setContext] = useState(128);
  const theta = 10**base;
  const data = useMemo(() => {
    const f=Array.from({length:d/2},(_,j)=>theta**(-2*j/d));
    const points=Array.from({length:201},(_,i): [number, number]=>{const x=i*context*4/200;return [x,f.reduce((s,w)=>s+Math.cos(w*x),0)/f.length];});
    const bound=Array.from({length:201},(_,i): [number, number]=>{const x=i*context*4/200;const real=f.reduce((s,w)=>s+Math.cos(w*x),0),imag=f.reduce((s,w)=>s+Math.sin(w*x),0);return [x,Math.hypot(real,imag)/f.length];});
    const slow=f.filter(w=>2*Math.PI/w>context).length;
    const wavelengths=f.map((w,j): [number,number]=>[j,2*Math.PI/w]);
    return {points,bound,wavelengths,slow,last:2*Math.PI/f[f.length-1]};
  },[theta,d,context]);
  return <Widget layout="bottom" hint={en ? "Change the base and context. The curve shows the correlation for this particular example." : "Cambia la base y el contexto; la curva es un ejemplo concreto, no una cota universal de atención."} onReset={()=>{setBase(4);setD(32);setContext(128);}}
    controls={<><Slider label={en ? "log10 of base θ" : "log10 de la base θ"} min={2} max={6} step={0.1} value={base} onChange={setBase}/><Slider label={en ? "Dimension d" : "Dimensión d"} min={8} max={128} step={8} value={d} onChange={setD}/><Slider label={en ? "Training context" : "Contexto de entrenamiento"} min={32} max={512} step={32} value={context} onChange={setContext}/></>}
    readouts={<><Readout label={en ? "Pairs with wavelength longer than the context" : "Pares con longitud de onda mayor que el contexto"} value={`${data.slow} / ${d/2}`}/><Readout label={en ? "Longest wavelength" : "Longitud de onda más lenta"} value={num(data.last,1)}/></>}>
    <LineChart series={[{name:en ? "Correlation in this example" : "Correlación del ejemplo",points:data.points,color:'var(--viz-1)'},{name:en ? "Bound on its absolute value" : "Cota de su valor absoluto",points:data.bound,color:'var(--viz-2)',dashed:true}]} x={{label:en ? "Distance" : "Distancia"}} y={{label:en ? "Normalized value" : "Valor normalizado",domain:[-1,1]}} height={260}/>
    <LineChart series={[{name:en ? "Wavelength by pair" : "Longitud de onda por par",points:data.wavelengths,color:'var(--viz-2)'}]} x={{label:en ? "Pair index" : "Índice de par"}} y={{label:en ? "Tokens per revolution" : "Tokens por vuelta",log:true}} height={220}/>
  </Widget>;
}
