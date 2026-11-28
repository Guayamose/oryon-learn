import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Player,useStepper} from '@/widgets/kit';

export default function FlashPrograms({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [blocks,setBlocks]=useState(8),[causal,setCausal]=useState<'causal'|'plena'>('causal');
  const player=useStepper(blocks*blocks,{interval:400});
  const total=blocks*blocks,active=causal==='causal'?blocks*(blocks+1)/2:total;
  const q=Math.floor(Math.min(player.step,total-1)/blocks),k=Math.min(player.step,total-1)%blocks;
  return <Widget layout="bottom" hint={en ? "The highlighted cell marks the current key block for a query program." : "La celda resalta el bloque de claves actual de un programa de consultas."} onReset={()=>{setBlocks(8);setCausal('causal');player.reset();}}
    controls={<><Slider label={en ? "Blocks per axis" : "Bloques por eje"} min={2} max={12} step={1} value={blocks} onChange={v=>{setBlocks(v);player.reset();}}/><Segmented label={en ? "Mask" : "Máscara"} value={causal} onChange={v=>{setCausal(v);player.reset();}} options={[{value:'causal',label:'Causal'},{value:'plena',label:en ? "Full" : "Completa"}]}/><Player stepper={player} label={s=>`${en ? 'Block pair' : 'Par de bloques'} ${s+1}`}/></>}
    readouts={<><Readout label={en ? "Executed blocks" : "Bloques ejecutados"} value={`${active} / ${total}`} emphasis/><Readout label={en ? "Skipped blocks" : "Bloques saltados"} value={String(total-active)}/><Readout label={en ? "Work in current program" : "Trabajo del programa actual"} value={`${causal==='causal'?q+1:blocks} ${en ? 'blocks' : 'bloques'}`}/></>}>
    <div style={{display:'grid',gridTemplateColumns:`repeat(${blocks},minmax(0,1fr))`,gap:3}}>{Array.from({length:total},(_,i)=>{const row=Math.floor(i/blocks),col=i%blocks,skip=causal==='causal'&&col>row;return <div key={i} title={`Q ${row}, K ${col}: ${skip?(en?'skipped':'saltado'):col===row&&causal==='causal'?(en?'partial':'parcial'):(en?'active':'activo')}`} style={{height:22,border:'1px solid var(--line)',background:row===q&&col===k?'var(--viz-1)':skip?'var(--surface-sunken)':col===row&&causal==='causal'?'var(--viz-3)':'var(--accent-soft)'}}/>;})}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Rows are Q blocks and columns are K blocks. A diagonal causal block is partial and requires an elementwise mask. The count covers whole skipped blocks. Actual work also includes edges and softmax." : "Filas: bloques Q; columnas: bloques K. Un bloque diagonal causal es parcial y requiere máscara por elemento. Solo se cuentan saltos de bloques completos; el trabajo real incluye bordes y softmax."}</p>
  </Widget>;
}
