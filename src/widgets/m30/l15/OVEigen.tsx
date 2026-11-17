import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Segmented, Slider, num } from '@/widgets/kit';
import data from './circuit-data.json';

/** Espectro OV y promoción de bytes de un modelo de una capa entrenado. */
export default function OVEigen() {
  const [head, setHead] = useState('0');
  const [source, setSource] = useState(101);
  const h = data.heads[Number(head)];
  const span = Math.max(1, ...h.eigen.flat().map(Math.abs)) * 1.1;
  const top = useMemo(() => data.alphabet.map((byte, i) => ({ byte, value: h.ov[i][source - 32] })).sort((a, b) => b.value - a.value).slice(0, 5), [h, source]);
  return <Widget layout="bottom" hint="Cambia de cabeza y de byte origen. Un autovalor positivo no demuestra que cada byte se copie." onReset={() => { setHead('0'); setSource(101); }}
    controls={<><Segmented label="Cabeza" options={data.heads.map((_, i) => ({value: String(i), label: String(i + 1)}))} value={head} onChange={setHead}/><Slider label="Byte origen ASCII" value={source} min={32} max={126} step={1} onChange={setSource} format={v => `${v} (${String.fromCharCode(v)})`}/></>}
    readouts={<div style={{display:'flex',flexWrap:'wrap',gap:'0.45rem 0.8rem',minWidth:0}}><span>Cinco bytes con mayor logit OV:</span>{top.map(x => <span key={x.byte}>{x.byte} ({x.byte === 32 ? '␠' : String.fromCharCode(x.byte)}): {num(x.value, 2)}</span>)}</div>}>
    <div style={{maxWidth:'30rem',margin:'0 auto'}}><Plot x={[-span, span]} y={[-span, span]} height={320} equal ariaLabel="Autovalores complejos del circuito OV completo" xLabel="Parte real" yLabel="Parte imaginaria">
      {h.eigen.map(([re, im], i) => <PointMark key={i} at={[re, im]} color="var(--viz-1)" r={4} />)}
    </Plot></div>
  </Widget>;
}
