import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Readout, useWidth, r2 } from '@/widgets/kit';

// Cinco pares con el mismo external id, extraídos de rank-0.json.gz de HolisticTraceAnalysis,
// commit eb0b6d6ee288641abe06174216db920909a196b3. ts y dur son microsegundos.
const pairs = [
  {id:33771,cpu:100,offset:77569,gpu:14423},
  {id:68488,cpu:119,offset:41071,gpu:10726},
  {id:103205,cpu:101,offset:44845,gpu:11168},
  {id:137922,cpu:100,offset:59,gpu:47},
  {id:172639,cpu:94,offset:2844,gpu:12424},
];

/** Muestra eventos CPU y GPU emparejados de una traza publicada de NCCL. */
export default function TraceEvidence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [choice,setChoice]=useState(5);
  const [ref,w]=useWidth<HTMLDivElement>();
  const e=pairs[choice-1], start=90, right=16, width=Math.max(100,w-start-right), end=e.offset+e.gpu;
  const pos=(t:number)=>r2(start+width*t/end);
  return <Widget
    hint={en ? 'Choose a pair of events. The gap between their start times has several possible causes, including network wait.' : 'Elige un par de eventos. El intervalo entre comienzos no demuestra por sí solo una espera de red.'}
    onReset={() => setChoice(5)}
    controls={<Slider label={en ? 'Event pair' : 'Par de eventos'} value={choice} min={1} max={5} step={1} onChange={setChoice} />}
    readouts={<>
      <Readout label={en ? 'Shared ID' : 'Identificador compartido'} value={String(e.id)} />
      <Readout label={en ? 'CPU duration' : 'CPU, duración'} value={`${e.cpu} µs`} />
      <Readout label={en ? 'GPU duration' : 'GPU, duración'} value={`${e.gpu} µs`} />
      <Readout label={en ? 'GPU start relative to CPU start' : 'Inicio GPU desde inicio CPU'} value={`${e.offset} µs`} />
    </>}>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={w} height={170} role="img" aria-label={en ? 'CPU and GPU intervals in a published all-reduce trace' : 'Intervalos CPU y GPU de un all-reduce publicado'}>
        <text x="8" y="55" fill="var(--ink-2)" fontSize="12">CPU</text>
        <text x="8" y="105" fill="var(--ink-2)" fontSize="12">GPU</text>
        <line x1={start} y1="130" x2={w-right} y2="130" stroke="var(--viz-axis)" />
        <rect x={start} y="39" width={Math.max(2,r2(width*e.cpu/end))} height="22" rx="3" fill="var(--viz-1)" />
        <rect x={pos(e.offset)} y="89" width={Math.max(2,r2(width*e.gpu/end))} height="22" rx="3" fill="var(--viz-2)" />
        <text x={start} y="150" fill="var(--ink-2)" fontSize="11">0</text>
        <text x={w-right} y="150" textAnchor="end" fill="var(--ink-2)" fontSize="11">{(end/1000).toFixed(2)} ms</text>
      </svg>
    </div>
  </Widget>;
}
