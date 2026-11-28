import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Draggable, PointMark, Arrow, Slider, Select, Readout, fmt, type Vec2 } from '@/widgets/kit';

const initial: Vec2[] = [[-1.2,0.6],[-.4,1.3],[.5,.8],[1.2,-.5],[.2,-1.2],[-1,-.8]];
const tokenNames = {
  es: ['El', 'gato', 'mira', 'la', 'luna', '.'],
  en: ['The', 'cat', 'sees', 'the', 'moon', '.'],
};
function projection(x: Vec2, angle: number, scale: number): Vec2 {
  const c=Math.cos(angle), s=Math.sin(angle); return [scale*(c*x[0]-s*x[1]), scale*(s*x[0]+c*x[1])];
}
function heat(matrix: number[][], label: string, names: string[]) {
  const lo=Math.min(...matrix.flat()), hi=Math.max(...matrix.flat());
  const cell = {textAlign:'center' as const,fontSize:'.65rem',padding:'0.2rem 0',color:'var(--ink)'};
  return <div style={{minWidth:0}}><div style={{fontSize:'.8rem',color:'var(--ink-2)',margin:'0.4rem 0'}}>{label}</div><div style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:2}}><span/>{names.map((name,i)=><span key={i} style={cell}>{name}</span>)}{matrix.flatMap((row,i)=>[<span key={`label-${i}`} style={cell}>{names[i]}</span>,...row.map((v,j)=><div key={`${i}-${j}`} title={`${names[i]} → ${names[j]}: ${fmt(v,2)}`} style={{...cell,background:`color-mix(in srgb, var(--viz-1) ${Math.round(8+45*(v-lo)/(hi-lo || 1))}%, var(--viz-surface))`}}>{fmt(v,1)}</div>)])}</div></div>;
}
/** Proyecciones bilineales, puntuaciones y mezcla para seis tokens editables. */
export default function MatrixBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const names = tokenNames[locale];
  const [xs,setXs]=useState<Vec2[]>(initial); const [selected,setSelected]=useState('0');
  const [aq,setAq]=useState(0); const [ak,setAk]=useState(.6); const [sq,setSq]=useState(1); const [sk,setSk]=useState(1);
  const Q=xs.map(x=>projection(x,aq,sq)), K=xs.map(x=>projection(x,ak,sk));
  const S=Q.map(q=>K.map(k=>(q[0]*k[0]+q[1]*k[1])/Math.sqrt(2)));
  const A=S.map(row=>{const m=Math.max(...row), e=row.map(v=>Math.exp(v-m)), z=e.reduce((a,b)=>a+b,0);return e.map(v=>v/z);});
  const out=A.map(row=>[0,1].map(j=>row.reduce((s,p,i)=>s+p*xs[i][j],0)));
  const n=Number(selected);
  return <Widget
    hint={en ? 'Select and drag a token. Rotate or stretch the projections. Rows represent queries and columns represent keys.' : 'Elige un token y arrástralo; gira o estira las proyecciones. Filas: consultas; columnas: claves.'}
    onReset={()=>{setXs(initial);setSelected('0');setAq(0);setAk(.6);setSq(1);setSk(1);}}
    controls={<>
      <Select label={en ? 'Editable token' : 'Token editable'} value={selected} onChange={setSelected} options={names.map((label,i)=>({label,value:String(i)}))} />
      <Slider label={en ? 'Q rotation' : 'Giro de Q'} value={aq} min={-3.15} max={3.15} step={.01} onChange={setAq} />
      <Slider label={en ? 'K rotation' : 'Giro de K'} value={ak} min={-3.15} max={3.15} step={.01} onChange={setAk} />
      <Slider label={en ? 'Q scale' : 'Escala de Q'} value={sq} min={.2} max={2} step={.1} onChange={setSq} />
      <Slider label={en ? 'K scale' : 'Escala de K'} value={sk} min={.2} max={2} step={.1} onChange={setSk} />
    </>}
    readouts={<>
      <Readout label={en ? 'Selected q' : 'q seleccionado'} value={`(${fmt(Q[n][0])}, ${fmt(Q[n][1])})`} />
      <Readout label={en ? 'Selected k' : 'k seleccionado'} value={`(${fmt(K[n][0])}, ${fmt(K[n][1])})`} />
      <Readout label={en ? 'Selected output' : 'salida seleccionada'} value={`(${fmt(out[n][0])}, ${fmt(out[n][1])})`} emphasis />
    </>}>
    <Plot x={[-2,2]} y={[-2,2]} height={260} ariaLabel={en ? 'Embeddings of the six tokens' : 'Embeddings de los seis tokens'}>
      {xs.map((x,i)=>i===n
        ? <Draggable key={i} value={x} onChange={p=>setXs(xs.map((v,j)=>j===i?p:v))} color="var(--viz-5)" label={names[i]} name={`embedding ${names[i]}`} />
        : <PointMark key={i} at={x} color="var(--viz-1)" label={names[i]} />)}
    </Plot>
    <Plot x={[-2.2,2.2]} y={[-2.2,2.2]} height={200} ariaLabel={en ? 'Handles for the Q and K projections' : 'Asas de las proyecciones Q y K'}>
      <Arrow to={[sq*Math.cos(aq),sq*Math.sin(aq)]} color="var(--viz-2)"/><Arrow to={[sk*Math.cos(ak),sk*Math.sin(ak)]} color="var(--viz-3)"/>
      <Draggable value={[sq*Math.cos(aq),sq*Math.sin(aq)]} onChange={p=>{setAq(Math.atan2(p[1],p[0]));setSq(Math.min(2,Math.max(.2,Math.hypot(...p))));}} color="var(--viz-2)" label="Q" name={en ? 'Q handle' : 'asa Q'} />
      <Draggable value={[sk*Math.cos(ak),sk*Math.sin(ak)]} onChange={p=>{setAk(Math.atan2(p[1],p[0]));setSk(Math.min(2,Math.max(.2,Math.hypot(...p))));}} color="var(--viz-3)" label="K" name={en ? 'K handle' : 'asa K'} />
    </Plot>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 240px),1fr))',gap:'1rem',padding:'.5rem'}}>
      {heat(S, en ? 'Scores QKᵀ / √2' : 'Puntuaciones QKᵀ / √2', names)}
      {heat(A, en ? 'Weights by row' : 'Pesos por fila', names)}
    </div>
  </Widget>;
}
