import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import {move,terminal,legal,search,exact,type Position} from './connect4-engine';
type Analysis={action:number;prior:number[];visits:number[];value:number;exact:number|null};
const initial:Position={board:Array(42).fill(0),player:1};
export default function PlayConnect4(){
 const [pos,setPos]=useState<Position>(initial),[analysis,setAnalysis]=useState<Analysis|null>(null);
 const result=terminal(pos);const label=result===null?'Tu turno':result===0?'Empate':pos.player===1?'Gana el agente':'Ganaste';
 function play(c:number){if(result!==null||pos.player!==1)return;let p=move(pos,c);
  if(terminal(p)!==null){setPos(p);return}
  const estimate=search(p,30);const remaining=p.board.filter(x=>x===0).length;
  const e=remaining<=6?exact(p):null;setAnalysis({...estimate,exact:e});p=move(p,estimate.action);setPos(p);
 }
 return <Widget hint="Agente pregrabado de una prueba corta: dos rondas y cuatro partidas, no un jugador fuerte. Solver exacto solo con seis huecos o menos."
  onReset={()=>{setPos(initial);setAnalysis(null)}} readouts={<><Readout label="Estado" value={label}/><Readout label="Valor estimado del agente" value={analysis?num(analysis.value,3):'sin jugada'}/><Readout label="Valor exacto del agente" value={analysis?.exact===null||!analysis?'no calculado':String(analysis.exact)}/></>}>
  <div style={{padding:16,maxWidth:480,margin:'auto'}}>
   <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4,marginBottom:5}}>{Array.from({length:7},(_,c)=><button key={c} type="button" onClick={()=>play(c)} disabled={result!==null||!legal(pos.board).includes(c)} aria-label={'Jugar columna '+(c+1)} style={{padding:'6px 2px',border:'1px solid var(--line-strong)',borderRadius:6,background:'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>{c+1}</button>)}</div>
   <div role="grid" aria-label="Tablero de Conecta 4" style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4,background:'var(--surface-3)',padding:8,borderRadius:8}}>
    {Array.from({length:42},(_,i)=>{const r=5-Math.floor(i/7),c=i%7,v=pos.board[r*7+c];return <div key={i} role="gridcell" aria-label={'Fila '+(r+1)+', columna '+(c+1)+': '+(v===1?'tu ficha':v===-1?'ficha del agente':'vacía')} style={{aspectRatio:'1',borderRadius:'50%',border:'1px solid var(--line-strong)',background:v===1?'var(--viz-1)':v===-1?'var(--viz-2)':'var(--surface)'}}/>})}
   </div>
   <div style={{marginTop:10,fontSize:13,color:'var(--ink-2)'}}>Columnas: 1 2 3 4 5 6 7<br/>Prior: {analysis?analysis.prior.map(x=>num(x,2)).join(' · '):'aún sin decisión'}<br/>Visitas: {analysis?analysis.visits.join(' · '):'aún sin decisión'}</div>
  </div></Widget>;
}
