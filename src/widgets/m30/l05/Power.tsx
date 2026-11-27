import {useState} from 'react';
import {Widget, Segmented, Select, LineChart, Readout, num} from '@/widgets/kit';
import data from './power.json';
type Mode = keyof typeof data;
type N = '32'|'64'|'128';
const names=['KS sobre PCA','BBSD','MMD','C2ST'];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-7)'];
/** Potencias empíricas calculadas sobre dígitos con particiones separadas. */
export default function Power(){
 const [mode,setMode]=useState<Mode>('noise');const [n,setN]=useState<N>('64');
 const points=data[mode][n];
 const series=names.map((name,i)=>({name,color:colors[i],points:points.map(p=>[p.magnitude,p.power[i]] as [number,number])}));
 return <Widget layout="bottom" hint="Cambia el tipo de cambio y el tamaño de ventana. Cada punto resume 20 ventanas: la incertidumbre Monte Carlo es visible en saltos de 0.05." onReset={()=>{setMode('noise');setN('64');}} controls={<><Select label="Cambio" value={mode} onChange={setMode} options={[{value:'noise',label:'Ruido'},{value:'rotation',label:'Rotación'},{value:'label',label:'Proporción de clases'},{value:'subpopulation',label:'Subpoblación rotada'}]}/><Segmented label="Ejemplos por ventana" value={n} onChange={setN} options={[{value:'32',label:'32'},{value:'64',label:'64'},{value:'128',label:'128'}]}/></>} readouts={<Readout label="Ventanas por punto" value="20"/>}>
 <LineChart series={series} x={{label:'Magnitud relativa',domain:[0,1]}} y={{label:'Fracción de alarmas',domain:[0,1],format:v=>num(v,1)}} height={270} />
 <p>Magnitud 1: ruido de desviación 0.35, rotación de 30°, ponderación de la clase 0 por diez, o rotación de 24° en toda la subpoblación. El punto cero mide falsas alarmas.</p>
 </Widget>;
}
