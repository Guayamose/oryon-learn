import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './film-data.json';
import scene from './film-scene.png?url';
type Phrase='0'|'1'|'2';
function heat(map:number[][],label:string){
 return <svg viewBox="0 0 16 16" role="img" aria-label={label} style={{width:'100%',maxWidth:220,imageRendering:'pixelated'}}>{map.flatMap((row,y)=>row.map((v,x)=>{const t=Math.max(0,Math.min(1,(v-data.min)/(data.max-data.min)));return <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={`rgb(${Math.round(30+220*t)},${Math.round(35+130*t)},${Math.round(90-40*t)})`}/>;}))}</svg>;
}
export default function FiLMMaps(){
 const [phrase,setPhrase]=useState<Phrase>('0'),[channel,setChannel]=useState(0),i=Number(phrase);
 return <Widget layout="bottom" hint="Cambia la instrucción y el canal. Ambas imágenes usan la misma escala de color para comparar activaciones." onReset={()=>{setPhrase('0');setChannel(0);}}
  controls={<><Segmented label="Instrucción CLIP" value={phrase} onChange={setPhrase} options={[{value:'0',label:'Rojo'},{value:'1',label:'Azul'},{value:'2',label:'Izquierda'}]}/><Slider label="Canal de los seis mostrados" value={channel} min={0} max={5} step={1} onChange={setChannel} format={v=>String(data.channels[v])}/></>}
  readouts={<><Readout label="γ aplicado" value={num(data.gamma[i][channel],3)}/><Readout label="β aplicado" value={num(data.beta[i][channel],3)}/><Readout label="Canal real" value={String(data.channels[channel])}/></>}>
  <div style={{display:'flex',gap:12}}><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>Escena MuJoCo</p><img src={scene} alt="Dos bloques y cursor renderizados" style={{width:'100%',maxWidth:220,imageRendering:'pixelated'}}/></div><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>Antes de FiLM</p>{heat(data.base[channel],'Mapa antes de modular')}</div><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>Después de FiLM</p>{heat(data.mod[i][channel],'Mapa después de modular')}</div></div>
  <p>Mapas y parámetros de la política FiLM realmente entrenada sobre la escena retenida 800. Los seis canales se eligieron por varianza de activación; colores comparables. «Izquierda» no apareció en las dos instrucciones de entrenamiento: su respuesta es extrapolación, sin garantía semántica.</p>
 </Widget>;
}
