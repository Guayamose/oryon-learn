import { useState } from 'react';
import { Player, Segmented, Slider, Widget, fmtBytes, fmtCount, useStepper } from '@/widgets/kit';

type Stage={name:string; channels:number; scale:number; parameters:number; note:string};
const conv=(input:number,output:number,k:number)=>k*k*input*output+output;
const residual=(c:number,w:number)=>18*c*c+8*w*c+6*c;
const attention=(c:number)=>4*c*c+6*c;
function stages(w:number):Stage[]{const r=(name:string,c:number,s:number):Stage=>({name,channels:c,scale:s,parameters:residual(c,w),note:'Bloque residual con AdaGN: embedding temporal inyectado como escala y desplazamiento.'});const at=(name:string,c:number,s:number):Stage=>({name,channels:c,scale:s,parameters:attention(c),note:'GroupNorm y atención espacial con proyecciones Q, K, V y salida.'});return [
  {name:'Embedding temporal',channels:4*w,scale:0,parameters:20*w*w+8*w,note:'Sinusoides de ancho w seguidas por dos capas lineales.'},
  {name:'Entrada',channels:w,scale:1,parameters:conv(3,w,3),note:'Convolución 3 × 3.'},r('Codificador 32a',w,1),r('Codificador 32b',w,1),
  {name:'Bajada a 16',channels:2*w,scale:2,parameters:conv(w,2*w,3),note:'Convolución stride 2; el resultado anterior se conserva como skip.'},
  r('Codificador 16a',2*w,2),r('Codificador 16b',2*w,2),at('Atención de bajada',2*w,2),
  {name:'Bajada a 8',channels:3*w,scale:4,parameters:conv(2*w,3*w,3),note:'Convolución stride 2; se conserva el skip de la atención anterior.'},
  r('Centro a',3*w,4),at('Atención central',3*w,4),r('Centro b',3*w,4),
  {name:'Subida a 16',channels:2*w,scale:2,parameters:conv(3*w,2*w,4),note:'Convolución transpuesta, seguida de concatenación con el skip de 16.'},
  {name:'Fusión del skip 16',channels:2*w,scale:2,parameters:conv(4*w,2*w,1),note:'Concatena 4w canales y reduce a 2w con convolución 1 × 1.'},r('Decodificador 16a',2*w,2),r('Decodificador 16b',2*w,2),at('Atención de subida',2*w,2),
  {name:'Subida a 32',channels:w,scale:1,parameters:conv(2*w,w,4),note:'Convolución transpuesta, seguida de concatenación con el skip de 32.'},
  {name:'Fusión del skip 32',channels:w,scale:1,parameters:conv(2*w,w,1),note:'Concatena 2w canales y reduce a w con convolución 1 × 1.'},r('Decodificador 32a',w,1),r('Decodificador 32b',w,1),
  {name:'Normalización final',channels:w,scale:1,parameters:2*w,note:'GroupNorm afín, seguida de SiLU.'},
  {name:'Salida',channels:3,scale:1,parameters:conv(w,3,3),note:'Predicción de ruido o velocidad por cada píxel y canal.'}
]}
type Width='32'|'64'|'128';type Resolution='32'|'64';
export default function UnetTracer(){
  const [width,setWidth]=useState<Width>('128'),[resolution,setResolution]=useState<Resolution>('32'),[batch,setBatch]=useState(1),[bytes,setBytes]=useState<'2'|'4'>('2');
  const w=Number(width),n=Number(resolution), rows=stages(w),player=useStepper(rows.length,{interval:600}),row=rows[player.step],total=rows.reduce((sum,r)=>sum+r.parameters,0);
  const shape=row.scale===0?`[${batch}, ${row.channels}]`:`[${batch}, ${row.channels}, ${n/row.scale}, ${n/row.scale}]`;
  const outputBytes=batch*row.channels*(row.scale===0?1:(n/row.scale)**2)*Number(bytes);
  const active=(lo:number,hi:number)=>player.step>=lo&&player.step<=hi;
  const card=(title:string,sub:string,on:boolean)=><div style={{border:`2px solid ${on?'var(--viz-1)':'var(--line)'}`,borderRadius:'.5rem',padding:'.5rem .3rem',textAlign:'center',background:on?'var(--surface-2)':'var(--surface)',fontSize:'var(--text-xs)',minWidth:0}}><strong style={{display:'block',color:on?'var(--viz-1)':'var(--ink)'}}>{title}</strong><span style={{color:'var(--ink-2)'}}>{sub}</span></div>;
  return <Widget layout="bottom" hint="Avanza por la red y cambia el ancho, la resolución y el tamaño del lote." onReset={()=>{setWidth('128');setResolution('32');setBatch(1);setBytes('2');player.reset()}}
    controls={<><Segmented label="Ancho base w" value={width} onChange={setWidth} options={[{value:'32',label:'32'},{value:'64',label:'64'},{value:'128',label:'128'}]}/><Segmented label="Resolución de entrada" value={resolution} onChange={setResolution} options={[{value:'32',label:'32 × 32'},{value:'64',label:'64 × 64'}]}/><Segmented label="Almacenamiento del tensor" value={bytes} onChange={setBytes} options={[{value:'2',label:'2 bytes'},{value:'4',label:'4 bytes'}]}/><Slider label="Tamaño del lote" value={batch} min={1} max={32} step={1} onChange={setBatch}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Forma de salida del módulo</span><br/><strong>{shape}</strong></div><div><span style={{color:'var(--ink-2)'}}>Parámetros del módulo</span><br/><strong>{fmtCount(row.parameters)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Parámetros de la red</span><br/><strong>{fmtCount(total)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Tamaño de esta salida</span><br/><strong>{fmtBytes(outputBytes)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>Recorres la arquitectura real del laboratorio: las resoluciones nombradas corresponden a entrada de 32 × 32.</p>
    <div style={{maxWidth:620,margin:'0 auto 1rem'}} aria-label="Esquema del recorrido y las conexiones de salto de la U-Net">
      {card('Embedding temporal',`${w} → ${4*w} · inyección AdaGN`,active(0,0))}
      <div style={{textAlign:'center',fontSize:'var(--text-xs)',color:'var(--ink-2)',padding:'.25rem'}}>↓ condiciona todos los bloques residuales ↓</div>
      <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(55px,.65fr) minmax(0,1fr)',gap:'.35rem',alignItems:'center'}}>
        {card('Entrada y codificador',`${n} × ${n} · ${w} canales`,active(1,3))}<div style={{textAlign:'center',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>skip →</div>{card('Decodificador y salida',`${n} × ${n} · ${w} canales`,active(17,22))}
        <div style={{textAlign:'center',color:'var(--ink-2)'}}>↓</div><div/><div style={{textAlign:'center',color:'var(--ink-2)'}}>↑</div>
        {card('Bajada y codificador',`${n/2} × ${n/2} · ${2*w} canales`,active(4,7))}<div style={{textAlign:'center',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>skip →</div>{card('Subida y decodificador',`${n/2} × ${n/2} · ${2*w} canales`,active(12,16))}
        <div style={{textAlign:'center',color:'var(--ink-2)'}}>↓</div><div/><div style={{textAlign:'center',color:'var(--ink-2)'}}>↑</div>
        <div/>{card('Centro',`${n/4} × ${n/4} · ${3*w} canales`,active(8,11))}<div/>
      </div>
    </div>
    <div style={{padding:'1rem',border:'1px solid var(--line)',borderRadius:'.6rem',background:'var(--surface-2)'}}><strong>{player.step+1}. {row.name}</strong><p style={{margin:'.4rem 0 0',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{row.note}</p></div>
    <div style={{margin:'.8rem 0'}}><Player stepper={player} label={i=>`Módulo ${i+1} / ${rows.length}`}/></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Con w = 128, la clase DiffusionUNet de la celda local contiene 18.477.315 parámetros. La entrada CIFAR real es [B, 3, 32, 32]; el selector de 64 calcula formas hipotéticas con los mismos módulos, no un entrenamiento adicional. Atención en las resoluciones de entrada/2 y entrada/4. Los skips conservan las salidas del segundo bloque de 32 y de la atención de 16.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>El tamaño mostrado es solo B × canales × alto × ancho × bytes para la salida del módulo, o B × canales para el embedding. No suma skips, tensores intermedios, gradientes, parámetros, optimizador, EMA ni buffers de atención; no es el pico real de memoria. La precisión efectiva depende de autocast y del operador.</p>
  </Widget>;
}
