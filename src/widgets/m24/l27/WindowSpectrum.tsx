import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import data from './tradeoff-data.json';
type Length='256'|'512'|'1024';type Window='hann'|'rectangular';type Hop='64'|'128'|'256';
export default function WindowSpectrum(){
 const [length,setLength]=useState<Length>('512'),[window,setWindow]=useState<Window>('hann'),[hop,setHop]=useState<Hop>('128');
 const grid=data[`${length}-${window}-${hop}` as keyof typeof data],n=Number(length),seconds=n/8000,df=8000/n;
 return <Widget layout="bottom" hint="Cambia la ventana y el salto. Los espectrogramas proceden de una señal sintética fija y usan la misma escala de color." onReset={()=>{setLength('512');setWindow('hann');setHop('128');}}
 controls={<><Segmented label="Longitud (muestras)" value={length} onChange={setLength} options={[{value:'256',label:'256'},{value:'512',label:'512'},{value:'1024',label:'1024'}]}/><Segmented label="Ventana" value={window} onChange={setWindow} options={[{value:'hann',label:'Hann'},{value:'rectangular',label:'Rectangular'}]}/><Segmented label="Salto" value={hop} onChange={setHop} options={[{value:'64',label:'64'},{value:'128',label:'128'},{value:'256',label:'256'}]}/></>}
 readouts={<><Readout label="Duración" value={`${num(seconds*1000,0)} ms`}/><Readout label="Espaciado FFT" value={`${num(df,2)} Hz`}/><Readout label="Producto" value={num(seconds*df,2)}/><Readout label="Paso temporal" value={`${num(Number(hop)/8,0)} ms`}/></>}>
 <svg viewBox="0 0 72 48" role="img" aria-label="Espectrograma calculado de chirrido, tonos y golpe" style={{width:'100%',height:240,imageRendering:'pixelated'}} preserveAspectRatio="none">{grid.flatMap((row,y)=>row.map((v,x)=>{const u=Math.max(0,Math.min(1,(v+80)/80));return <rect key={`${x}-${y}`} x={x} y={47-y} width="1" height="1" fill={`color-mix(in srgb, var(--seq-700) ${Math.round(u*100)}%, var(--seq-100))`}/>;}))}</svg>
 <p>Señal sintética de 1.5 s a 8 kHz: tonos de 700 y 740 Hz, chirrido y golpe en 0.75 s. Eje vertical 0 a 1500 Hz, horizontal tiempo. El espaciado FFT no es por sí solo la capacidad de separar tonos: la ventana determina también anchura del lóbulo y fugas. El producto duración × espaciado es uno para FFT del mismo tamaño que la ventana; no es una medida universal de incertidumbre.</p>
 </Widget>;
}
