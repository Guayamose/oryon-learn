import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Player,useStepper} from '@/widgets/kit';

export default function FlashPrograms(){
  const [blocks,setBlocks]=useState(8),[causal,setCausal]=useState<'causal'|'plena'>('causal');
  const player=useStepper(blocks*blocks,{interval:400});
  const total=blocks*blocks,active=causal==='causal'?blocks*(blocks+1)/2:total;
  const q=Math.floor(Math.min(player.step,total-1)/blocks),k=Math.min(player.step,total-1)%blocks;
  return <Widget layout="bottom" hint="La celda resalta el bloque de claves actual de un programa de consultas." onReset={()=>{setBlocks(8);setCausal('causal');player.reset();}}
    controls={<><Slider label="Bloques por eje" min={2} max={12} step={1} value={blocks} onChange={v=>{setBlocks(v);player.reset();}}/><Segmented label="Máscara" value={causal} onChange={v=>{setCausal(v);player.reset();}} options={[{value:'causal',label:'Causal'},{value:'plena',label:'Completa'}]}/><Player stepper={player} label={s=>`Par de bloques ${s+1}`}/></>}
    readouts={<><Readout label="Bloques ejecutados" value={`${active} / ${total}`} emphasis/><Readout label="Bloques saltados" value={String(total-active)}/><Readout label="Trabajo del programa actual" value={`${causal==='causal'?q+1:blocks} bloques`}/></>}>
    <div style={{display:'grid',gridTemplateColumns:`repeat(${blocks},minmax(0,1fr))`,gap:3}}>{Array.from({length:total},(_,i)=>{const row=Math.floor(i/blocks),col=i%blocks,skip=causal==='causal'&&col>row;return <div key={i} title={`Q ${row}, K ${col}: ${skip?'saltado':col===row&&causal==='causal'?'parcial':'activo'}`} style={{height:22,border:'1px solid var(--line)',background:row===q&&col===k?'var(--viz-1)':skip?'var(--surface-sunken)':col===row&&causal==='causal'?'var(--viz-3)':'var(--accent-soft)'}}/>;})}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Filas: bloques Q; columnas: bloques K. Un bloque diagonal causal es parcial y requiere máscara por elemento. Solo se cuentan saltos de bloques completos; el trabajo real incluye bordes y softmax.</p>
  </Widget>;
}
