import { useState } from 'react';
import { Widget, Slider, Readout, Plot, PointMark, Segment, usePlot, r2, num } from '@/widgets/kit';
type V=[number,number];
const book:V[]=[[-1,-1],[-1,1],[1,-1],[1,1]];
const query:V[]=[[0.4,-0.2],[-0.3,0.8]];
const docs:V[][]=[[[0.7,-0.2],[-0.4,0.6]],[[-0.2,0.4],[0.7,-0.6]],[[0.9,0.8],[-0.9,0.9]],[[-0.9,-0.8],[0.2,0.2]]];
const squared=(a:V,b:V)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
const nearest=(p:V)=>book.map((v,i)=>({i,d:squared(v,p)})).sort((a,b)=>a.d-b.d||a.i-b.i)[0].i;
const codes=docs.map(d=>d.map(nearest));
const table=query.map(q=>book.map(c=>squared(q,c)));
const real=docs.map(d=>Math.sqrt(d.reduce((s,p,j)=>s+squared(p,query[j]),0)));
const approx=codes.map(c=>Math.sqrt(c.reduce((s,id,j)=>s+table[j][id],0)));
const errors=docs.map((d,i)=>Math.sqrt(d.reduce((s,p,j)=>s+squared(p,book[codes[i][j]]),0)));
function Labels(){const {sx,sy}=usePlot();return <g>{real.map((x,i)=><text key={i} x={r2(sx(x)+8)} y={r2(sy(approx[i])-8)} fill="var(--ink)" fontSize="12">D{i+1}</text>)}</g>;}

/** ADC suma distancias de subespacios y compara su error con la cota triangular. */
export default function AdcLookup({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [step,setStep]=useState(8);
  const doc=Math.min(3,Math.max(0,Math.ceil(step/2)-1));
  const done=Math.max(0,Math.min(2,step-2*doc));
  const partial=Array.from({length:done},(_,j)=>table[j][codes[doc][j]]).reduce((a,b)=>a+b,0);
  return <Widget locale={locale} layout="bottom" hint={en ? "Advance through table reads for four documents. The bound compares distances, not squared distances." : "Avanza las lecturas de tabla de los cuatro documentos. La cota compara distancias, no distancias al cuadrado."} onReset={()=>setStep(8)} controls={<Slider label={en ? "Table reads" : "Lecturas de tabla"} value={step} min={0} max={8} step={1} onChange={setStep}/>} readouts={<><Readout label={en ? "Current document" : "Documento actual"} value={`D${doc+1}`}/><Readout label={en ? "Partial sum of distances²" : "Suma parcial de distancias²"} value={num(partial,3)}/><Readout label={en ? "Distance error" : "Error de distancia"} value={num(Math.abs(real[doc]-approx[doc]),3)}/><Readout label={en ? "Reconstruction bound" : "Cota de reconstrucción"} value={num(errors[doc],3)}/></>}>
    <div style={{padding:'0.5rem 1rem',color:'var(--ink)'}}><p>{en ? "Query: (0.4, −0.2, −0.3, 0.8). Each subspace uses the four centroids (±1, ±1)." : "Consulta: (0.4, −0.2, −0.3, 0.8). Cada subespacio usa los cuatro centroides (±1, ±1)."}</p><p>{en ? <>Codes of D{doc+1}: {codes[doc].join(", ")}. With two one-byte codes, 2 bytes are read per document; the query table is built once. The exact four-float32 vector uses 16 bytes.</> : <>Códigos de D{doc+1}: {codes[doc].join(", ")}. Con dos códigos de un byte, se leen 2 bytes por documento; la tabla de consulta se construye una vez. El vector exacto de cuatro float32 ocupa 16 bytes.</>}</p>
      {table.map((row,j)=><div key={j} style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:'0.2rem',margin:'0.3rem 0'}}>{row.map((v,i)=><div key={i} style={{padding:'0.3rem',background:j<done && codes[doc][j]===i?'var(--accent-soft)':'var(--surface-2)',fontSize:'0.75rem'}}>T{j+1}[{i}]: {num(v,2)}</div>)}</div>)}
    </div>
    <div style={{maxWidth:600,margin:'0 auto'}}><Plot x={[0,4]} y={[0,4]} equal={false} height={250} xLabel={en ? "Real distance" : "Distancia real"} yLabel={en ? "ADC distance" : "Distancia ADC"} ariaLabel={en ? "ADC distance versus real distance" : "Distancia ADC frente a distancia real"}>
      <Segment from={[0,0]} to={[4,4]} color="var(--ink-3)" dashed/>
      {real.map((x,i)=><PointMark key={i} at={[x,approx[i]]} color={i===doc?'var(--viz-5)':'var(--viz-1)'} r={5}/>)}
      <Labels/>
    </Plot></div>
  </Widget>;
}
