import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,r2,useWidth} from '@/widgets/kit';
const B=Array.from({length:8},(_,i)=>[.4+.1*i,Math.sin(i*.7)]);
const C=Array.from({length:8},(_,i)=>[Math.cos(i*.4),.25+.1*i]);
function rank(m:number[][]){const a=m.map(r=>[...r]);let rank=0;for(let j=0;j<a[0].length;j++){let p=rank;while(p<a.length&&Math.abs(a[p][j])<1e-8)p++;if(p===a.length)continue;[a[p],a[rank]]=[a[rank],a[p]];for(let i=rank+1;i<a.length;i++){const f=a[i][j]/a[rank][j];for(let k=j;k<a[0].length;k++)a[i][k]-=f*a[rank][k];}rank++;}return rank;}
export default function Matrix({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [selected,setSelected]=useState(4),[value,setValue]=useState(.6);const [ref,w]=useWidth<HTMLDivElement>(300);
 const a=Array.from({length:8},(_,i)=>i===selected?value:.8);
 const M=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>i<j?0:(C[i][0]*B[j][0]+C[i][1]*B[j][1])*a.slice(j+1,i+1).reduce((p,v)=>p*v,1)));
 const P=Array.from({length:8},(_,i)=>{const logits=Array.from({length:8},(_,j)=>i<j?-Infinity:(C[i][0]*B[j][0]+C[i][1]*B[j][1]));const e=logits.map(z=>Math.exp(z));const d=e.reduce((x,y)=>x+y,0);return e.map(v=>v/d);});
 const block=M.slice(4,8).map(r=>r.slice(0,4));const r=rank(block),size=Math.min(200,w-38),cell=size/8;
 const draw=(arr:number[][],label:string,outline:boolean)=> <div><div style={{fontSize:12,fontWeight:600,margin:'6px 0'}}>{label}</div><svg width={size} height={size} role="img" aria-label={label}>{arr.flatMap((row,i)=>row.map((v,j)=>{const opacity=Math.min(1,Math.abs(v)/1.3);return <rect key={`${i}-${j}`} x={r2(j*cell)} y={r2(i*cell)} width={r2(cell-1)} height={r2(cell-1)} fill={v>=0?'var(--viz-1)':'var(--viz-2)'} opacity={r2(.08+.85*opacity)}/>;}))}{outline&&<rect x="1" y={r2(4*cell+1)} width={r2(4*cell-2)} height={r2(4*cell-2)} fill="none" stroke="var(--ink)" strokeWidth="2" />}</svg></div>;
 return <Widget locale={locale} hint={tr("Ocho posiciones y dos modos. El recuadro inferior izquierdo separa filas posteriores de columnas anteriores. SSD es lineal en x si A, B y C están fijados; softmax normaliza cada fila.","Eight positions and two modes. The lower-left box separates later rows from earlier columns. SSD is linear in x when A, B and C are fixed; softmax normalizes each row.")} onReset={()=>{setSelected(4);setValue(.6);}} controls={<><Slider label={tr("Índice de transición","Transition index")} min={0} max={7} step={1} value={selected} onChange={setSelected}/><Slider label={tr("Transición seleccionada","Selected transition")} min={0} max={1} step={.1} value={value} onChange={setValue}/></>} readouts={<><Readout label={tr("Rango del bloque SSD","SSD block rank")} value={`${r}${tr(" (cota 2)"," (bound 2)")}`} emphasis/><Readout label={tr("Forma del bloque","Block shape")} value="4 × 4"/></>}><div ref={ref} style={{padding:12}}><div style={{fontSize:12,color:'var(--ink-2)'}}>{tr("Azul: positivo · naranja: negativo · tenue: cercano a cero","Blue: positive · orange: negative · faint: near zero")}</div><div style={{display:'flex',flexWrap:'wrap',gap:12}}>{draw(M,tr("SSD: mezcla causal","SSD: causal mixing"),true)}{draw(P,tr("Softmax causal","Causal softmax"),false)}</div></div></Widget>;
}

