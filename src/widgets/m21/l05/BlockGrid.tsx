import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Player, useStepper, useNarrow } from '@/widgets/kit';

/** Reparto por programas y sectores hipotéticos de un acceso vectorial. */
export default function BlockGrid({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n,setN]=useState(100);
  const [block,setBlock]=useState<'32'|'64'|'128'>('32');
  const [stride,setStride]=useState<'1'|'4'>('1');
  const [shape,setShape]=useState<'vector'|'matriz'>('vector');
  const b=Number(block), s=Number(stride), tileRows=b===128?8:4, tileCols=b===32?8:16;
  const rows=Math.ceil(n/16), rowTiles=Math.ceil(rows/tileRows), colTiles=16/tileCols;
  const programs=shape==='vector'?Math.ceil(n/b):rowTiles*colTiles, lanes=programs*b;
  const stepper=useStepper(programs,{interval:550});
  const narrow=useNarrow();
  const sectors=useMemo(() => {
    let total=0;
    for(let p=0;p<programs;p++) for(let w=0;w<b;w+=32) {
      const set=new Set<number>();
      for(let t=0;t<32;t++) {
        const lane=w+t;
        const r=Math.floor(p/colTiles)*tileRows+Math.floor(lane/tileCols);
        const c=(p%colTiles)*tileCols+(lane%tileCols);
        const i=shape==='vector'?p*b+lane:r*16+c;
        if(i<n) set.add(Math.floor(i*s*4/32));
      }
      total+=set.size;
    }
    return total;
  },[n,b,s,programs,shape,colTiles,tileRows,tileCols]);
  return <Widget layout="bottom" hint={en ? "Change the block size, move through the timeline, and inspect the empty lanes." : "Cambia el tamaño del bloque, mueve la línea de tiempo y examina los carriles vacíos."} onReset={() => {setN(100);setBlock('32');setStride('1');setShape('vector');stepper.reset();}}
    controls={<><Slider label={en ? "Elements N" : "Elementos N"} value={n} min={1} max={256} step={1} onChange={setN} /><Segmented label={en ? "Shape" : "Forma"} value={shape} onChange={setShape} options={[{value:'vector',label:'Vector'},{value:'matriz',label:en ? "16-column matrix" : "Matriz de 16 columnas"}]} /><Segmented label="BLOCK_SIZE" value={block} onChange={setBlock} options={['32','64','128'].map(value=>({value:value as '32'|'64'|'128',label:value}))} /><Segmented label={en ? "Stride in elements" : "Stride en elementos"} value={stride} onChange={setStride} options={[{value:'1',label:'1'},{value:'4',label:'4'}]} /><Player stepper={stepper} label={i => `${en ? 'Program' : 'Programa'} ${i}`} /></>}
    readouts={<><Readout label={en ? "Programs" : "Programas"} value={String(programs)} emphasis /><Readout label={en ? "Masked lanes" : "Carriles enmascarados"} value={String(lanes-n)} /><Readout label={en ? "Modelled read sectors" : "Sectores modelo de lectura"} value={String(sectors)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:`repeat(${shape==='matriz'?16:narrow?16:32}, minmax(0,1fr))`,gap:'2px'}}>
      {Array.from({length:lanes},(_,i) => { const r=Math.floor(i/16),c=i%16; const p=shape==='vector'?Math.floor(i/b):Math.floor(r/tileRows)*colTiles+Math.floor(c/tileCols); const valid=i<n, active=p===stepper.step; return <span key={i} title={`${en ? 'Index' : 'Índice'} ${i}, ${en ? 'program' : 'programa'} ${p}${valid ? '' : (en ? ' masked' : ' enmascarado')}`} style={{height:narrow?10:12,background:valid ? (active?'var(--viz-1)':'color-mix(in srgb, var(--viz-1) 25%, var(--surface))'):'var(--surface-sunken)',border:'1px solid var(--line)',borderRadius:'2px'}} />;})}
    </div>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',marginTop:'0.6rem'}}>{en ? "Dark blue marks the selected program. Gaps mark indices outside N. The matrix uses tiles of " : "Azul intenso: programa seleccionado. Huecos: índices fuera de N. En matriz se usan teselas de "}{tileRows} × {tileCols}{en ? ". The sector count assumes groups of 32 indices, 4-byte elements, aligned 32-byte segments, and no cache. Triton leaves assignment of indices to individual threads unspecified." : ". Los sectores suponen grupos de 32 índices, elementos de 4 bytes y segmentos alineados de 32 bytes, sin caché; Triton no promete asignar cada índice a un hilo concreto."}</div>
  </Widget>;
}
