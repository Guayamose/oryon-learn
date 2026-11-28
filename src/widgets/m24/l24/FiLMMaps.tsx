import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './film-data.json';
import scene from './film-scene.png?url';
type Phrase='0'|'1'|'2';
function heat(map:number[][],label:string){
 return <svg viewBox="0 0 16 16" role="img" aria-label={label} style={{width:'100%',maxWidth:220,imageRendering:'pixelated'}}>{map.flatMap((row,y)=>row.map((v,x)=>{const t=Math.max(0,Math.min(1,(v-data.min)/(data.max-data.min)));return <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={`rgb(${Math.round(30+220*t)},${Math.round(35+130*t)},${Math.round(90-40*t)})`}/>;}))}</svg>;
}
export default function FiLMMaps({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [phrase,setPhrase]=useState<Phrase>('0'),[channel,setChannel]=useState(0),i=Number(phrase);
 return <Widget layout="bottom" hint={english ? "Change instruction and channel. Both images use the same color scale to compare activations." : "Cambia la instrucción y el canal. Ambas imágenes usan la misma escala de color para comparar activaciones."} onReset={()=>{setPhrase('0');setChannel(0);}}
  controls={<><Segmented label={english ? "CLIP instruction" : "Instrucción CLIP"} value={phrase} onChange={setPhrase} options={[{value:'0',label:(english ? 'Red' : 'Rojo')},{value:'1',label:(english ? 'Blue' : 'Azul')},{value:'2',label:(english ? 'Left' : 'Izquierda')}]}/><Slider label={english ? "Channel among six shown" : "Canal de los seis mostrados"} value={channel} min={0} max={5} step={1} onChange={setChannel} format={v=>String(data.channels[v])}/></>}
  readouts={<><Readout label={english ? "Applied γ" : "γ aplicado"} value={num(data.gamma[i][channel],3)}/><Readout label={english ? "Applied β" : "β aplicado"} value={num(data.beta[i][channel],3)}/><Readout label={english ? "Actual channel" : "Canal real"} value={String(data.channels[channel])}/></>}>
  <div style={{display:'flex',gap:12}}><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>{english ? "MuJoCo scene" : "Escena MuJoCo"}</p><img src={scene} alt={english ? "Two rendered blocks and cursor" : "Dos bloques y cursor renderizados"} style={{width:'100%',maxWidth:220,imageRendering:'pixelated'}}/></div><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>{english ? "Before FiLM" : "Antes de FiLM"}</p>{heat(data.base[channel],english ? 'Map before modulation' : 'Mapa antes de modular')}</div><div style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>{english ? "After FiLM" : "Después de FiLM"}</p>{heat(data.mod[i][channel],english ? 'Map after modulation' : 'Mapa después de modular')}</div></div>
  <p>{english ? "Maps and parameters from the actually trained FiLM policy on held-out scene 800. Six channels were chosen by activation variance; colors are comparable. ‘Left’ did not appear in the two training instructions: its response is extrapolation without a semantic guarantee." : "Mapas y parámetros de la política FiLM realmente entrenada sobre la escena retenida 800. Los seis canales se eligieron por varianza de activación; colores comparables. «Izquierda» no apareció en las dos instrucciones de entrenamiento: su respuesta es extrapolación, sin garantía semántica."}</p>
 </Widget>;
}
