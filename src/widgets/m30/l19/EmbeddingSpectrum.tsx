import {useState} from 'react';
import {Widget, Slider, Readout, num, r2} from '@/widgets/kit';
import raw from './training-data.json';
type Row={step:number;spectrum:number[];top:number[];energy_map?:number[][]};
type Run={fraction:number;decay:number;records:Row[]};
const data=raw as unknown as {runs:Run[]};
/** Mapa de energía Fourier de los embeddings medidos a lo largo del entrenamiento. */
export default function EmbeddingSpectrum(){
 const run=data.runs[0],records=run.records.filter(r=>r.energy_map),[index,setIndex]=useState(0),r=records[index],matrix=r.energy_map!;
 const total=r.spectrum.reduce((a,b)=>a+b,0),top=r.top.reduce((a,k)=>a+r.spectrum[k],0);
 return <Widget layout="bottom" hint="Recorre checkpoints; las cinco frecuencias más energéticas se indican en la lectura." onReset={()=>setIndex(0)}
 controls={<Slider label="Checkpoint" value={index} min={0} max={records.length-1} step={1} onChange={setIndex} format={v=>String(records[v].step)}/>}
 readouts={<><Readout label="Cinco frecuencias" value={r.top.join(', ')}/><Readout label="Fracción de energía" value={num(top/total,3)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}><p>Filas: frecuencias 1 a 56. Columnas: 16 grupos consecutivos de ocho dimensiones. La opacidad se normaliza al máximo del propio checkpoint, por lo que muestra distribución y no magnitud absoluta.</p>
 <svg viewBox="0 0 360 560" role="img" aria-label="Energía de Fourier por frecuencia y grupo de dimensiones" style={{width:'100%',maxWidth:'23rem',margin:'0 auto',background:'var(--viz-surface)'}}>{[1,14,28,42,56].map(k=><text key={k} x={30} y={r2((k-1)*10+8)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{k}</text>)}{matrix.slice(1).map((row,i)=>row.map((v,j)=><rect key={`${i}-${j}`} x={r2(40+j*20)} y={r2(i*10)} width={20} height={10} fill="var(--viz-1)" opacity={r2(v)}/>))}</svg>
 <div style={{color:'var(--ink-2)'}}>Configuración: fracción {num(run.fraction,2)}, weight decay {num(run.decay,2)}. La DFT de una señal real agrupa frecuencias conjugadas.</div></div></Widget>;
}
