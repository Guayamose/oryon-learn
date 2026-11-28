import { useState } from 'react';
import { Line } from '@react-three/drei';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';
import data from './pnp-data.json';
type Candidate={points:number[][];error:number};
type Entry={truth:number[][];solutions:Candidate[]};
function Shape({points,color}:{points:number[][];color:string}){
 const p=points.map(v=>[v[0],v[1],v[2]-1.5] as [number,number,number]);
 return <group><Line points={[p[0],p[1],p[2],p[3],p[0]]} color={color} lineWidth={2}/>{p.map((v,i)=><mesh key={i} position={v}><sphereGeometry args={[.014,10,8]}/><meshBasicMaterial color={color}/></mesh>)}</group>;
}
export default function PnPAmbiguity({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [tilt,setTilt]=useState('5'),[noise,setNoise]=useState('0.7'),[relief,setRelief]=useState('0');
 const entry=(data as Record<string,Entry>)[`${tilt}-${noise}-${relief}`];
 return <Widget layout="bottom" hint={english ? "Rotate the scene with the mouse. Green is true pose; blue and orange are the two calculated hypotheses." : "Gira la escena con el ratón. La línea verde es la pose verdadera; azul y naranja son las dos hipótesis calculadas."} onReset={()=>{setTilt('5');setNoise('0.7');setRelief('0');}}
  controls={<><Segmented label={english ? "Tilt" : "Inclinación"} value={tilt} onChange={setTilt} options={[{value:'5',label:'5°'},{value:'20',label:'20°'},{value:'35',label:'35°'}]}/><Segmented label={english ? "Image noise" : "Ruido de imagen"} value={noise} onChange={setNoise} options={[{value:'0',label:'0 px'},{value:'0.7',label:'0.7 px'},{value:'1.5',label:'1.5 px'}]}/><Segmented label={english ? "Point outside plane" : "Punto fuera del plano"} value={relief} onChange={setRelief} options={[{value:'0',label:(english ? 'None' : 'Ninguno')},{value:'0.06',label:'6 cm'},{value:'0.15',label:'15 cm'}]}/></>}
  readouts={<><Readout label={english ? "Coordinate RMS A" : "RMS coordenada A"} value={`${num(entry.solutions[0].error,3)} px`}/><Readout label={english ? "Coordinate RMS B" : "RMS coordenada B"} value={`${num(entry.solutions[1].error,3)} px`}/></>}>
  <Scene3D height={330} camera={[.9,-1.2,.9]} extent={1} ariaLabel={english ? "True pose and two PnP hypotheses for a planar object" : "Pose verdadera y dos hipótesis PnP para un objeto plano"}><Shape points={entry.truth} color="#35b570"/><Shape points={entry.solutions[0].points} color="#3285e0"/><Shape points={entry.solutions[1].points} color="#e49a29"/></Scene3D>
  <p>{english ? "Four corners feed IPPE. Adding a fifth point refines both initial hypotheses using all observations and they may converge to the same pose. RMS averages both coordinates of each point; noise is a fixed scaled realization." : "Cuatro esquinas alimentan IPPE. Si añades un quinto punto, ambas hipótesis iniciales se refinan con todas las observaciones y pueden converger a la misma pose. RMS promedia las dos coordenadas de cada punto; el ruido es una realización fija escalada."}</p>
 </Widget>;
}
