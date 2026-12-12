import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import {move,terminal,legal,search,exact,type Position} from './connect4-engine';
type Analysis={action:number;prior:number[];visits:number[];value:number;exact:number|null};
const initial:Position={board:Array(42).fill(0),player:1};
export default function PlayConnect4({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [pos,setPos]=useState<Position>(initial),[analysis,setAnalysis]=useState<Analysis|null>(null);
 const result=terminal(pos);const label=result===null?(en?'Your turn':'Tu turno'):result===0?(en?'Draw':'Empate'):pos.player===1?(en?'Agent wins':'Gana el agente'):(en?'You win':'Ganaste');
 function play(c:number){if(result!==null||pos.player!==1)return;let p=move(pos,c);
  if(terminal(p)!==null){setPos(p);return}
  const estimate=search(p,30);const remaining=p.board.filter(x=>x===0).length;
  const e=remaining<=6?exact(p):null;setAnalysis({...estimate,exact:e});p=move(p,estimate.action);setPos(p);
 }
 return <Widget locale={locale} hint={en ? "Agent saved from a short trial: two rounds and four games, not a strong player. Exact solver only with six or fewer empty cells." : "Agente pregrabado de una prueba corta: dos rondas y cuatro partidas, no un jugador fuerte. Solver exacto solo con seis huecos o menos."}
  onReset={()=>{setPos(initial);setAnalysis(null)}} readouts={<><Readout label={en ? "Status" : "Estado"} value={label}/><Readout label={en ? "Agent estimated value" : "Valor estimado del agente"} value={analysis?num(analysis.value,3):(en?'no move':'sin jugada')}/><Readout label={en ? "Agent exact value" : "Valor exacto del agente"} value={analysis?.exact===null||!analysis?(en?'not calculated':'no calculado'):String(analysis.exact)}/></>}>
  <div style={{padding:16,maxWidth:480,margin:'auto'}}>
   <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4,marginBottom:5}}>{Array.from({length:7},(_,c)=><button key={c} type="button" onClick={()=>play(c)} disabled={result!==null||!legal(pos.board).includes(c)} aria-label={(en?'Play column ':'Jugar columna ')+(c+1)} style={{padding:'6px 2px',border:'1px solid var(--line-strong)',borderRadius:6,background:'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>{c+1}</button>)}</div>
   <div role="grid" aria-label={en ? "Connect Four board" : "Tablero de Conecta 4"} style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4,background:'var(--surface-3)',padding:8,borderRadius:8}}>
    {Array.from({length:42},(_,i)=>{const r=5-Math.floor(i/7),c=i%7,v=pos.board[r*7+c];return <div key={i} role="gridcell" aria-label={(en?'Row ':'Fila ')+(r+1)+(en?', column ':', columna ')+(c+1)+': '+(v===1?(en?'your piece':'tu ficha'):v===-1?(en?'agent piece':'ficha del agente'):(en?'empty':'vacía'))} style={{aspectRatio:'1',borderRadius:'50%',border:'1px solid var(--line-strong)',background:v===1?'var(--viz-1)':v===-1?'var(--viz-2)':'var(--surface)'}}/>})}
   </div>
   <div style={{marginTop:10,fontSize:13,color:'var(--ink-2)'}}>{en?'Columns':'Columnas'}: 1 2 3 4 5 6 7<br/>Prior: {analysis?analysis.prior.map(x=>num(x,2)).join(' · '):(en?'no decision yet':'aún sin decisión')}<br/>{en?'Visits':'Visitas'}: {analysis?analysis.visits.join(' · '):(en?'no decision yet':'aún sin decisión')}</div>
  </div></Widget>;
}
