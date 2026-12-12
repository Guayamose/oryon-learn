import { useId, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, num, r2 } from '@/widgets/kit';
type Player='a'|'b';
const initial={a:[1,-1,-1,1],b:[-1,1,1,-1]};
function roots(d0:number,d1:number){const den=d0-d1;if(Math.abs(den)<1e-10)return [];const x=-d1/den;return x>0&&x<1?[x]:[];}
function response(prob:number,diff:number){return Math.abs(diff)<1e-8||diff>0&&prob>1-1e-8||diff<0&&prob<1e-8;}
function equilibria(a:number[],b:number[]){
 const ps=[0,1,...roots(b[0]-b[1],b[2]-b[3])],qs=[0,1,...roots(a[0]-a[2],a[1]-a[3])],points:number[][]=[];
 for(const p of ps)for(const q of qs){const da=q*(a[0]-a[2])+(1-q)*(a[1]-a[3]),db=p*(b[0]-b[1])+(1-p)*(b[2]-b[3]);if(response(p,da)&&response(q,db))points.push([p,q]);}
 return points;
}
export default function Nash2x2({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const patternId=useId();
 const [pay,setPay]=useState(initial),[player,setPlayer]=useState<Player>('a'),[cell,setCell]=useState('0');const points=useMemo(()=>equilibria(pay.a,pay.b),[pay]);
 const xy=(x:number)=>r2(40+220*x),yy=(y:number)=>r2(250-220*y);
 const dA=(q:number)=>q*(pay.a[0]-pay.a[2])+(1-q)*(pay.a[1]-pay.a[3]);
 const dB=(p:number)=>p*(pay.b[0]-pay.b[1])+(1-p)*(pay.b[2]-pay.b[3]);
 const as=Array.from({length:101},(_,i)=>i/100),rootsA=roots(pay.a[0]-pay.a[2],pay.a[1]-pay.a[3]),rootsB=roots(pay.b[0]-pay.b[1],pay.b[2]-pay.b[3]);
 const allA=Math.abs(dA(0))+Math.abs(dA(1))<1e-10,allB=Math.abs(dB(0))+Math.abs(dB(1))<1e-10;
 return <Widget hint={en ? "Choose a player and cell, change the payoff and observe candidate points satisfying both best responses." : "Elige jugador y casilla, cambia el pago y observa los puntos candidatos que cumplen ambas mejores respuestas."} onReset={()=>{setPay(initial);setPlayer('a');setCell('0')}}
 controls={<><Segmented label={en ? "Player payoff" : "Pago de jugador"} value={player} onChange={setPlayer} options={[{value:'a',label:(en ? "Rows" : 'Filas')},{value:'b',label:(en ? "Columns" : 'Columnas')}]} /><Segmented label={en ? "Cell" : "Casilla"} value={cell} onChange={setCell} options={[{value:'0',label:'1,1'},{value:'1',label:'1,2'},{value:'2',label:'2,1'},{value:'3',label:'2,2'}]} /><Slider label={en ? "Payoff" : "Pago"} min={-4} max={4} step={.5} value={pay[player][Number(cell)]} onChange={v=>setPay(old=>({...old,[player]:old[player].map((x,i)=>i===Number(cell)?v:x)}))} /></>}
 readouts={<><Readout label={en ? "Compatible extreme points" : "Puntos extremos compatibles"} value={String(points.length)} /><Readout label={en ? "Coordinates (p, q)" : "Coordenadas (p, q)"} value={points.map(([p,q])=>`(${num(p,2)}, ${num(q,2)})`).join(' ')||(en ? "none" : 'ninguno')} /></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:'.25rem',maxWidth:250,margin:'.7rem auto'}}>{pay.a.map((v,i)=><div key={i} style={{textAlign:'center',padding:'.4rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)'}}>{num(v,1)} , {num(pay.b[i],1)}</div>)}</div>
 <svg viewBox="0 0 300 285" role="img" aria-label={en ? "Mixed strategy square and best responses" : "Cuadrado de estrategias mixtas y mejores respuestas"} style={{width:'100%',maxHeight:300}}><defs><pattern id={`${patternId}-row`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8 L8 0" stroke="var(--viz-1)" strokeWidth="1" /></pattern><pattern id={`${patternId}-col`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0 L8 8" stroke="var(--viz-8)" strokeWidth="1" /></pattern></defs><rect x="40" y="30" width="220" height="220" fill="var(--surface-2)" stroke="var(--line)" />{allA&&<rect x="40" y="30" width="220" height="220" fill={`url(#${patternId}-row)`} opacity=".45" />}{allB&&<rect x="40" y="30" width="220" height="220" fill={`url(#${patternId}-col)`} opacity=".45" />}{!allA&&as.map(q=><circle key={`a${q}`} cx={xy(dA(q)>=0?1:0)} cy={yy(q)} r="1.7" fill="var(--viz-1)" />)}{!allB&&as.map(p=><rect key={`b${p}`} x={xy(p)-1.7} y={yy(dB(p)>=0?1:0)-1.7} width="3.4" height="3.4" fill="var(--viz-8)" />)}{rootsA.map(q=><line key={q} x1="40" x2="260" y1={yy(q)} y2={yy(q)} stroke="var(--viz-1)" strokeWidth="2" />)}{rootsB.map(p=><line key={p} x1={xy(p)} x2={xy(p)} y1="30" y2="250" stroke="var(--viz-8)" strokeWidth="2" strokeDasharray="5 3" />)}{points.map(([p,q],i)=><path key={i} d={`M ${xy(p)} ${yy(q)-7} l 7 7 -7 7 -7 -7 Z`} fill="var(--viz-2)" />)}<text x="135" y="275" fontSize="13" fill="var(--ink)">{en ? "p: row 1" : "p: fila 1"}</text><text x="42" y="20" fontSize="13" fill="var(--ink)">{en ? "q: column 1" : "q: columna 1"}</text></svg>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "● Rows: circles, solid line and rising hatch; ■ columns: squares, dashed line and falling hatch; ◆ diamonds: intersections. Edges are sampled at 101 points. A hatched area indicates constant indifference; equilibria may form a segment or region, and points show extreme candidates." : "● Filas: círculos, línea continua y rayado ascendente; ■ columnas: cuadrados, línea discontinua y rayado descendente; ◆ rombos: intersecciones. Los bordes se muestrean en 101 puntos. La zona rayada indica indiferencia permanente; puede haber un segmento o región de equilibrios, y los puntos muestran candidatos extremos."}</p>
 </Widget>;
}
