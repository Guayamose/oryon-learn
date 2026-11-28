import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,r2} from '@/widgets/kit';
import data16 from './audio-data.json';
import data8 from './audio-8k.json';
type View='linear'|'mel'|'log';type Rate='8000'|'16000';

/** Recalcula filtros sobre dos STFT de la misma frase remuestreada. */
export default function AudioMelBank({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [count,setCount]=useState(24),[rate,setRate]=useState<Rate>('16000'),[fmin,setFmin]=useState(0),[fmax,setFmax]=useState(8000),[view,setView]=useState<View>('log');
 const sr=Number(rate),nyquist=sr/2,data=rate==='8000'?data8:data16;
 const mel=(hz:number)=>2595*Math.log10(1+hz/700),hz=(m:number)=>700*(10**(m/2595)-1);
 const points=Array.from({length:count+2},(_,i)=>hz(mel(fmin)+(mel(fmax)-mel(fmin))*i/(count+1)));
 const filters=Array.from({length:count},(_,i)=>Array.from({length:257},(_,j)=>Math.max(0,Math.min((j*sr/512-points[i])/(points[i+1]-points[i]),(points[i+2]-j*sr/512)/(points[i+2]-points[i+1])))));
 const frameCount=data.linear[0].length,nframes=Math.min(frameCount,72),frames=Array.from({length:nframes},(_,i)=>Math.floor(i*(frameCount-1)/Math.max(1,nframes-1)));
 const rows=view==='linear'?Array.from({length:40},(_,i)=>frames.map(t=>data.linear[Math.floor(i*256/39)][t])):filters.map(f=>frames.map(t=>{let v=0;for(let j=0;j<257;j++)v+=f[j]*10**(data.linear[j][t]/10);return view==='log'?10*Math.log10(Math.max(v,1e-10)):v;}));
 const vals=rows.flat(),lo=Math.min(...vals),hi=Math.max(...vals),color=(v:number)=>{const u=Math.max(0,Math.min(1,(v-lo)/Math.max(hi-lo,1e-9)));return `color-mix(in srgb, var(--seq-700) ${Math.round(u*100)}%, var(--seq-100))`;};
 return <Widget layout="bottom" hint={english ? "Change sample rate, range, filters and representation. Both STFTs come from the same resampled phrase." : "Cambia muestreo, rango, filtros y representación. Las dos STFT proceden de la misma frase remuestreada."} onReset={()=>{setCount(24);setRate('16000');setFmin(0);setFmax(8000);setView('log');}}
 controls={<><Segmented label={english ? "Sample rate" : "Muestreo"} value={rate} onChange={v=>{setRate(v);setFmax(Number(v)/2);setFmin(0);}} options={[{value:'8000',label:'8 kHz'},{value:'16000',label:'16 kHz'}]}/><Slider label={english ? "Mel filters" : "Filtros mel"} value={count} min={8} max={64} step={8} onChange={setCount}/><Slider label={english ? "Minimum frequency (Hz)" : "Frecuencia mínima (Hz)"} value={fmin} min={0} max={Math.min(2000,fmax-500)} step={500} onChange={setFmin}/><Slider label={english ? "Maximum frequency (Hz)" : "Frecuencia máxima (Hz)"} value={fmax} min={1000} max={nyquist} step={500} onChange={v=>{setFmax(v);setFmin(Math.min(fmin,v-500));}}/><Segmented label={english ? "Spectrogram" : "Espectrograma"} value={view} onChange={setView} options={[{value:'linear',label:(english ? 'Linear (dB)' : 'Lineal (dB)')},{value:'mel',label:'Mel'},{value:'log',label:'Log-mel'}]}/></>}
 readouts={<><Readout label="Nyquist" value={`${nyquist} Hz`}/><Readout label={english ? "Filters" : "Filtros"} value={String(count)}/><Readout label={english ? "Last center" : "Último centro"} value={`${num(points[count],0)} Hz`}/></>}>
 <svg viewBox="0 0 560 165" role="img" aria-label={english ? "Triangular filterbank on a linear axis" : "Banco de filtros triangulares sobre el eje lineal"} style={{width:'100%',maxWidth:700}}>{filters.map((_,i)=><path key={i} d={`M${r2(30+points[i]/nyquist*500)} 130 L${r2(30+points[i+1]/nyquist*500)} 20 L${r2(30+points[i+2]/nyquist*500)} 130`} fill="none" stroke={i%2?'var(--viz-1)':'var(--viz-2)'} strokeWidth="1.3"/>)}<text x="30" y="155" fill="var(--ink-2)" fontSize="14">0 Hz</text><text x="530" y="155" textAnchor="end" fill="var(--ink-2)" fontSize="14">{nyquist} Hz</text></svg>
 <svg viewBox={`0 0 ${frames.length} ${rows.length}`} role="img" aria-label={english ? "Calculated spectrogram of synthesized phrase" : "Espectrograma calculado de la frase sintetizada"} style={{width:'100%',height:170,imageRendering:'pixelated'}} preserveAspectRatio="none">{rows.flatMap((row,y)=>row.map((v,x)=><rect key={`${x}-${y}`} x={x} y={rows.length-1-y} width="1" height="1" fill={color(v)}/>))}</svg>
 <p>{english ? "The synthesized phrase was resampled to " : "La frase sintetizada se remuestreó a "}{sr/1000}{english ? " kHz with an antialias filter; both cases use 25 ms windows, 10 ms hop and 512-point FFT. The linear image shows dB; mel sums power with triangles and log-mel applies 10 log₁₀. Each view has its own color scale; do not compare colors as absolute amplitudes." : " kHz con filtro antialias; en ambos casos se usan ventanas de 25 ms, salto de 10 ms y FFT de 512. La imagen lineal muestra dB; mel suma potencia con los triángulos y log-mel aplica 10 log₁₀. Cada vista usa su propia escala de color; no compares colores como amplitudes absolutas."}</p>
 </Widget>;
}
