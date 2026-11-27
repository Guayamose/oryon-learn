import {useState} from 'react';
import {Widget,Select,Slider,Readout} from '@/widgets/kit';
import imageUrl from './cifar.png?url';
import data from './gradcam-data.json';

/** Grad-CAM propio y verificado frente a Captum sobre el modelo CIFAR real. */
export default function GradCamLayer(){
 const [layer,setLayer]=useState('layer4'),[target,setTarget]=useState(String(data.prediction)),[opacity,setOpacity]=useState(.65);
 const maps=data.maps as Record<string,number[][]>,shapes=data.shapes as Record<string,number[]>;
 const map=maps[layer][Number(target)];
 return <Widget layout="bottom" hint="Cambia capa y clase. Cada mapa se normalizó por separado antes de superponerlo: compara posición, no intensidades entre mapas."
 onReset={()=>{setLayer('layer4');setTarget(String(data.prediction));setOpacity(.65)}}
 controls={<><Select label="Capa" value={layer} onChange={setLayer} options={data.layers.map(x=>({value:x,label:x}))}/>
 <Select label="Clase explicada" value={target} onChange={setTarget} options={data.classes.map((x,i)=>({value:String(i),label:x}))}/>
 <Slider label="Opacidad del mapa" value={opacity} min={0} max={1} step={.05} onChange={setOpacity}/></>}
 readouts={<><Readout label="Etiqueta real" value={data.classes[data.label]}/><Readout label="Predicción" value={data.classes[data.prediction]}/><Readout label="Mapa antes de ampliar" value={shapes[layer].join(' × ')}/></>}>
 <svg viewBox="0 0 32 32" role="img" aria-label={`Grad-CAM de ${data.classes[Number(target)]} en ${layer}`} style={{width:'100%',maxWidth:320,display:'block',margin:'auto',imageRendering:'pixelated'}}>
 <image href={imageUrl} x="0" y="0" width="32" height="32"/>
 {map.map((v,i)=><rect key={i} x={i%32} y={Math.floor(i/32)} width="1" height="1" fill="var(--seq-600)" opacity={v*opacity}/>)}
 </svg></Widget>;
}
