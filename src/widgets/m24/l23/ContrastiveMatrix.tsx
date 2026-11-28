import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
const normalize=(v:number[])=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const images=Array.from({length:8},(_,i)=>normalize(Array.from({length:8},(_,k)=>(i===k?1:0)+.22*Math.sin((i+1)*(k+2)))));
const texts=Array.from({length:8},(_,i)=>normalize(Array.from({length:8},(_,k)=>(i===k?1:0)+.32*Math.cos((i+2)*(k+1)))));
const sim=images.map(a=>texts.map(b=>a.reduce((sum,v,k)=>sum+v*b[k],0)));
const softmax=(v:number[])=>{const m=Math.max(...v),e=v.map(x=>Math.exp(x-m)),s=e.reduce((a,b)=>a+b,0);return e.map(x=>x/s);};
export default function ContrastiveMatrix({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [tau,setTau]=useState(.2),[i,setI]=useState(1),[j,setJ]=useState(1),[bias,setBias]=useState(-2);
 const logits=sim.map(row=>row.map(x=>x/tau)),rows=logits.map(softmax),cols=Array.from({length:8},(_,k)=>softmax(logits.map(row=>row[k])));
 const clip=-.5*(rows.reduce((s,row,k)=>s+Math.log(row[k]),0)+cols.reduce((s,col,k)=>s+Math.log(col[k]),0))/8;
 const sig=logits.map((row,a)=>row.map((v,b)=>{const z=a===b?1:-1;const x=-z*(v+bias);return Math.max(0,x)+Math.log1p(Math.exp(-Math.abs(x)));}));
 const sigLoss=sig.flat().reduce((a,b)=>a+b,0)/8;const a=i-1,b=j-1;
 return <Widget layout="bottom" hint={english ? "Select a row and column to compare both softmax values with the sigmoid contribution of that pair." : "Selecciona una fila y una columna para comparar ambos softmax con la contribución sigmoide de esa pareja."} onReset={()=>{setTau(.2);setI(1);setJ(1);setBias(-2);}}
  controls={<><Slider label={english ? "Temperature τ" : "Temperatura τ"} value={tau} min={.05} max={1} step={.05} onChange={setTau}/><Slider label={english ? "Image i" : "Imagen i"} value={i} min={1} max={8} step={1} onChange={setI}/><Slider label={english ? "Text j" : "Texto j"} value={j} min={1} max={8} step={1} onChange={setJ}/><Slider label={english ? "Sigmoid bias" : "Sesgo sigmoide"} value={bias} min={-6} max={2} step={.5} onChange={setBias}/></>}
  readouts={<><Readout label={english ? "P(text j | image i)" : "P(texto j | imagen i)"} value={num(rows[a][b],3)}/><Readout label={english ? "P(image i | text j)" : "P(imagen i | texto j)"} value={num(cols[b][a],3)}/><Readout label={english ? "Pair loss" : "Pérdida de la pareja"} value={num(sig[a][b],3)}/><Readout label={english ? "Symmetric CLIP" : "CLIP simétrica"} value={num(clip,3)}/><Readout label={english ? "SigLIP sum / N" : "SigLIP suma / N"} value={num(sigLoss,3)}/></>}>
  <svg viewBox="0 0 390 380" role="img" aria-label={english ? "Cosine similarity matrix for eight synthetic pairs" : "Matriz de similitudes coseno de ocho pares sintéticos"} style={{width:'100%',maxWidth:480}}>
   <text x="145" y="17" fill="var(--ink)">{english ? "text j" : "texto j"}</text><text x="5" y="35" fill="var(--ink)">img i</text>
   {sim.flatMap((row,r)=>row.map((v,c)=>{const h=Math.round(35+130*Math.max(0,v)),x=53+c*40,y=37+r*40;return <g key={`${r}-${c}`}><rect x={x} y={y} width="38" height="38" fill={`rgb(${35},${h},${Math.round(95+125*Math.max(0,v))})`} stroke={r===a&&c===b?'#ffca42':'var(--surface)'} strokeWidth={r===a&&c===b?3:1}/><text x={x+19} y={y+24} textAnchor="middle" fill="white" fontSize="11">{num(v,2)}</text></g>}))}
   {Array.from({length:8},(_,k)=><g key={k}><text x={72+k*40} y="33" textAnchor="middle" fill="var(--ink)" fontSize="12">{k+1}</text><text x="43" y={61+k*40} textAnchor="middle" fill="var(--ink)" fontSize="12">{k+1}</text></g>)}
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:20}}>{[[`${english ? "Texts for image" : "Textos para imagen"} ${i}`,rows[a]],[`${english ? "Images for text" : "Imágenes para texto"} ${j}`,cols[b]]].map(([title,values])=><div key={title as string} style={{flex:'1 1 220px',minWidth:0}}><p>{title as string}</p>{(values as number[]).map((v,k)=><div key={k} style={{display:'flex',gap:6,alignItems:'center',fontSize:12}}><span style={{width:14}}>{k+1}</span><div style={{flex:1,height:8,backgroundColor:'var(--surface-3)'}}><div style={{width:`${Math.round(v*10000)/100}%`,height:'100%',backgroundColor:'var(--accent)'}}/></div><span style={{width:40,textAlign:'right'}}>{num(v,2)}</span></div>)}</div>)}</div>
  <p>{english ? "Normalized deterministic synthetic vectors: the diagonal is the match, not real photographs or texts. The matrix shows cosines; temperature and bias change probabilities and losses, not cosines." : "Vectores sintéticos deterministas normalizados: la diagonal es el emparejamiento, no fotografías ni textos reales. La matriz muestra cosenos; la temperatura y el sesgo cambian probabilidades y pérdidas, no los cosenos."}</p>
 </Widget>;
}
