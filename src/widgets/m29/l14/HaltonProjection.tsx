import {useState} from 'react';
import {Widget,Plot,PointMark,Slider,Segmented,Readout} from '@/widgets/kit';
import data from './data.json';
export default function HaltonProjection({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [a,setA]=useState(28),[b,setB]=useState(29),[scramble,setScramble]=useState<'no'|'yes'>('no'),p=(scramble==='no'?data.halton40:data.scrambled40).slice(0,512);
 return <Widget layout="bottom" hint={en?'Change the dimensions of the 512-point projection; scrambling is a fixed realization.':'Cambia las dimensiones de la proyección de 512 puntos; el scrambling es una realización fija.'} onReset={()=>{setA(28);setB(29);setScramble('no')}} controls={<><Slider label={en?'Horizontal dimension':'Dimensión horizontal'} value={a} min={1} max={40} step={1} onChange={setA}/><Slider label={en?'Vertical dimension':'Dimensión vertical'} value={b} min={1} max={40} step={1} onChange={setB}/><Segmented label="Scrambling" value={scramble} onChange={setScramble} options={[{value:'no',label:en?'No scrambling':'Sin scrambling'},{value:'yes',label:en?'Randomized':'Aleatorizado'}]}/></>} readouts={<Readout label={en?'Dimensions':'Dimensiones'} value={a===b?(en?'equal: diagonal expected':'iguales: diagonal esperada'):a+', '+b}/>}>
 <Plot x={[-.03,1.03]} y={[-.03,1.03]} equal height={300} axes={false} grid={false} ariaLabel={en?'Halton projection':'Proyección de Halton'}><>{p.map((q,i)=><PointMark key={i} at={[q[a-1],q[b-1]]} r={2.1} color="var(--viz-1)"/>)}</></Plot>
 <p>{en?'Halton uses different prime bases. Scrambling can improve particular projections, but an image does not prove independence or remove all high-dimensional structure.':'Halton usa bases primas diferentes. El scrambling puede mejorar proyecciones concretas, pero una imagen no demuestra independencia ni elimina toda estructura en dimensión alta.'}</p>
 </Widget>;
}
