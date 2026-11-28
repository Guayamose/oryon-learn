import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget, Slider, Readout} from '@/widgets/kit';
type Kind='F'|'B'|'W';
type Block={kind:Kind; micro:number};
const key=(x:Block,s:number)=>`${x.kind}:${s}:${x.micro}`;
export default function Builder({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [grid,G]=useState<(Block|null)[][]>(Array.from({length:2},()=>Array(10).fill(null)));
 const [kind,K]=useState<Kind>('F'),[micro,M]=useState(0),[cap,C]=useState(2);
 function put(s:number,t:number,x:Block|null){G(old=>old.map((row,i)=>i===s?row.map((v,j)=>j===t?x:v):row));}
 const times=new Map<string,number>(), errors:string[]=[];
 grid.forEach((row,s)=>row.forEach((x,t)=>{if(x){const k=key(x,s);if(times.has(k)) errors.push(`${en ? "Duplicate " : "Duplicado "}${k}`);times.set(k,t);}}));
 const before=(k:Kind,s:number,i:number,t:number)=> (times.get(`${k}:${s}:${i}`) ?? Infinity)<t;
 grid.forEach((row,s)=>row.forEach((x,t)=>{if(!x)return; const {kind:k,micro:i}=x;
   if(k==='F'&&s>0&&!before('F',s-1,i,t))errors.push(`F${i}${en ? " stage " : " etapa "}${s}${en ? " needs previous F" : " necesita F anterior"}`);
   if(k==='B'&&(!before('F',s,i,t)||(s<1&&!before('B',s+1,i,t)))) errors.push(`B${i}${en ? " stage " : " etapa "}${s}${en ? " needs F and subsequent B" : " necesita F y B posterior"}`);
   if(k==='W'&&!before('B',s,i,t)) errors.push(`W${i}${en ? " stage " : " etapa "}${s}${en ? " needs B" : " necesita B"}`);
 }));
 for(let s=0;s<2;s++){let live=0;grid[s].forEach(x=>{if(x?.kind==='F')live++;if(x?.kind==='W')live--;if(live>cap)errors.push(`${en ? "Memory exceeded in stage " : "Memoria excedida en etapa "}${s}`);});}
 const filled=grid.flat().filter(Boolean).length, end=Math.max(0,...grid.flatMap(row=>row.map((x,t)=>x?t+1:0))), bubble=end?1-filled/(2*end):0;
 return <Widget locale={locale} hint={tr("Arrastra un bloque a una celda o elígelo y pulsa la celda; pulsa una celda ocupada para vaciarla. F, B y W duran un tick; W conserva la activación hasta terminar.")} onReset={()=>{G(Array.from({length:2},()=>Array(10).fill(null)));K('F');M(0);C(2);}}
 controls={<><Slider label={tr("Límite de activaciones por etapa")} value={cap} min={1} max={2} step={1} onChange={C}/><label>{""}{tr("Bloque")}{" "}<select value={kind} onChange={e=>K(e.target.value as Kind)}><option>F</option><option>B</option><option>W</option></select></label><label>{""}{tr("Micro-lote")}{" "}<select value={micro} onChange={e=>M(Number(e.target.value))}><option value={0}>0</option><option value={1}>1</option></select></label></>}
 readouts={<><Readout label={tr("Bloques colocados")} value={`${filled}/12`}/><Readout label={tr("Burbuja del calendario")} value={end?`${(100*bubble).toFixed(1)} %`:'—'}/><Readout label={tr("Validador")} value={errors.length?`${errors.length}${en ? " issue(s)" : " problema(s)"}`:filled===12?tr("Completo"):tr("Incompleto")}/></>}>
 <div style={{padding:'1rem',overflowX:'auto'}}><div style={{display:'flex',gap:8,marginBottom:12}}>{(['F','B','W'] as Kind[]).flatMap(k=>[0,1].map(i=><button key={`${k}${i}`} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',`${k}${i}`)} onClick={()=>{K(k);M(i);}}>{k}{i}</button>))}</div><div style={{minWidth:620}}>{grid.map((row,s)=><div key={s} style={{display:'flex',gap:4,alignItems:'center',marginBottom:6}}><strong style={{width:65}}>{""}{tr("Etapa")}{" "}{s}</strong>{row.map((x,t)=><button key={t} aria-label={`${en ? "Stage " : "Etapa "}${s}${en ? ", time " : ", tiempo "}${t}: ${x?x.kind+x.micro:tr("vacío")}`} style={{width:48,height:42,background:x?'var(--viz-1)':'var(--surface-2)',color:x?'var(--surface)':'var(--text)'}} onClick={()=>put(s,t,x?null:{kind,micro})} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const data=e.dataTransfer.getData('text/plain');if(/^[FBW][01]$/.test(data))put(s,t,{kind:data[0] as Kind,micro:Number(data[1])});}}>{x?x.kind+x.micro:t}</button>)}</div>)}</div><p>{""}{tr("Desliza horizontalmente para ver todas las celdas. Las dependencias se revisan al terminar cada tick. Un calendario válido contiene exactamente cada F, B y W de ambos micro-lotes en cada etapa.")}{""}</p>{errors.length>0&&<p role="status">{errors.slice(0,4).join(' · ')}</p>}</div>
 </Widget>;
}
