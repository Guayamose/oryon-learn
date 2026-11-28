import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import data from './groundData.json';
import scene800 from './scene-800.png?url';
import scene801 from './scene-801.png?url';
import scene802 from './scene-802.png?url';
import scene803 from './scene-803.png?url';
type Phase='before'|'after';type Color='red'|'blue';type Scene='800'|'801'|'802'|'803';
type RecordRow={index:number;color:string;answer:string;target:number[];prediction:number[]|null;error_px:number|null};
const images:Record<Scene,string>={'800':scene800,'801':scene801,'802':scene802,'803':scene803};

/** Muestra puntos generados de escenas retenidas y sus centros de máscara. */
export default function GroundingPoints({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [phase,setPhase]=useState<Phase>('after'),[color,setColor]=useState<Color>('red'),[scene,setScene]=useState<Scene>('800');
 const summary=phase==='before'?data.ground_before:data.ground_after;
 const row=(summary.records as RecordRow[]).find(r=>r.index===Number(scene)&&r.color===color);
 return <Widget hint={english ? "Compare before and after coordinate tuning. If output does not match the format, no prediction is drawn." : "Compara antes y después del ajuste de coordenadas. Si la salida no respeta el formato, no se dibuja una predicción."} onReset={()=>{setPhase('after');setColor('red');setScene('800')}}
 controls={<><Segmented label={english ? "Model state" : "Estado del modelo"} value={phase} onChange={setPhase} options={[{value:'before',label:(english ? 'Before tuning' : 'Antes de ajustar')},{value:'after',label:(english ? 'After' : 'Después')}]}/><Segmented label={english ? "Block" : "Bloque"} value={color} onChange={setColor} options={[{value:'red',label:(english ? 'Red' : 'Rojo')},{value:'blue',label:(english ? 'Blue' : 'Azul')}]}/><Segmented label={english ? "Held-out scene" : "Escena retenida"} value={scene} onChange={setScene} options={(['800','801','802','803'] as Scene[]).map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label={english ? "Generated output" : "Salida generada"} value={row?.answer||(english ? '(empty)' : '(vacía)')}/><Readout label={english ? "Error for this point" : "Error de este punto"} value={row?.error_px==null?(english ? 'Invalid format' : 'Formato inválido'):`${num(row.error_px,1)} px`}/><Readout label={english ? "Within 8 px" : "A 8 px o menos"} value={`${summary.within_8px}/${summary.n}`}/><Readout label={english ? "Valid format" : "Formato válido"} value={`${summary.valid}/${summary.n}`}/></>}>
 <div style={{padding:'1rem',maxWidth:360}}><svg viewBox="0 0 64 64" role="img" aria-label={english ? "Scene with reference point and prediction" : "Escena con punto de referencia y predicción"} style={{width:'100%',imageRendering:'pixelated'}}><image href={images[scene]} x="0" y="0" width="64" height="64"/>{row&&<circle cx={row.target[0]} cy={row.target[1]} r="2.5" fill="none" stroke="var(--viz-3)" strokeWidth="1.3"/>}{row?.prediction&&<path d={`M${row.prediction[0]-2} ${row.prediction[1]} h4 M${row.prediction[0]} ${row.prediction[1]-2} v4`} stroke="var(--viz-5)" strokeWidth="1.3"/>}</svg><p>{english ? "The aqua circle is the color-mask center and magenta cross the generated point. Origin is top left; each number from 0 to 7 represents the center of an 8-pixel cell. Invalid format counts as failure, not zero error." : "El círculo aguamarina es el centro de la máscara de color y la cruz magenta, el punto generado. Origen arriba a la izquierda; cada número de 0 a 7 representa el centro de una celda de 8 píxeles. El formato inválido cuenta como fallo, no como error cero."}</p></div>
 </Widget>;
}
