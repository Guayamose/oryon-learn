import {useState} from 'react';
import {Widget, Segmented, Select, LineChart, Readout, num} from '@/widgets/kit';
import data from './power.json';
type Mode = keyof typeof data;
type N = '32'|'64'|'128';
const names=['KS sobre PCA','BBSD','MMD','C2ST'];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-7)'];
/** Potencias empíricas calculadas sobre dígitos con particiones separadas. */
export default function Power({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('noise');const [n,setN]=useState<N>('64');
 const points=data[mode][n];
 const series=names.map((name,i)=>({name: en && name === "KS sobre PCA" ? "KS on PCA" : name,color:colors[i],points:points.map(p=>[p.magnitude,p.power[i]] as [number,number])}));
 return <Widget locale={locale} layout="bottom" hint={en ? "Change shift type and window size. Each point summarizes 20 windows: Monte Carlo uncertainty appears in 0.05 increments." : "Cambia el tipo de cambio y el tamaño de ventana. Cada punto resume 20 ventanas: la incertidumbre Monte Carlo es visible en saltos de 0.05."} onReset={()=>{setMode('noise');setN('64');}} controls={<><Select label={en ? "Shift" : "Cambio"} value={mode} onChange={setMode} options={[{value:'noise',label:(en ? 'Noise' : 'Ruido')},{value:'rotation',label:(en ? 'Rotation' : 'Rotación')},{value:'label',label:(en ? 'Class proportion' : 'Proporción de clases')},{value:'subpopulation',label:(en ? 'Rotated subpopulation' : 'Subpoblación rotada')}]}/><Segmented label={en ? "Examples per window" : "Ejemplos por ventana"} value={n} onChange={setN} options={[{value:'32',label:'32'},{value:'64',label:'64'},{value:'128',label:'128'}]}/></>} readouts={<Readout label={en ? "Windows per point" : "Ventanas por punto"} value="20"/>}>
 <LineChart series={series} x={{label:(en ? 'Relative magnitude' : 'Magnitud relativa'),domain:[0,1]}} y={{label:(en ? 'Fraction of alarms' : 'Fracción de alarmas'),domain:[0,1],format:v=>num(v,1)}} height={270} />
 <p>{en ? "Magnitude 1: noise with standard deviation 0.35, 30° rotation, tenfold class-0 weighting, or 24° rotation of the entire subpopulation. The zero point measures false alarms." : "Magnitud 1: ruido de desviación 0.35, rotación de 30°, ponderación de la clase 0 por diez, o rotación de 24° en toda la subpoblación. El punto cero mide falsas alarmas."}</p>
 </Widget>;
}
