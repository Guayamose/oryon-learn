import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Select,Segmented,Readout,Button,num} from '@/widgets/kit';
import data from './othello-data.json';

const name=(i:number)=>`${'abcdefgh'[i%8]}${Math.floor(i/8)+1}`;
const key=(a:number[])=>a.join(',');
const top=(scores:number[])=>name(scores.reduce((best,v,i)=>v>scores[best]?i:best,0));
function Board({values,title,legal=[]}:{values:number[];title:string;legal?:number[]}){
 return <div style={{minWidth:0,flex:'1 1 200px'}}><div>{title}</div><svg viewBox="0 0 240 240" role="img" aria-label={title} style={{width:'100%',maxWidth:260}}>
 {values.map((v,i)=>{const x=i%8*30,y=Math.floor(i/8)*30;return <g key={i}>
 <rect x={x} y={y} width={30} height={30} fill="var(--surface)" stroke="var(--line)"/>
 {v!==0&&<circle cx={x+15} cy={y+15} r={9} fill={v<0?'var(--viz-1)':'var(--viz-2)'} stroke="var(--line-strong)"/>}
 {legal.includes(i)&&<circle cx={x+15} cy={y+15} r={3} fill="var(--ink)"/>}
 </g>})}</svg></div>
}
/** Árbol de aperturas y activaciones precalculadas de MetaOthello real. */
export default function OthelloBoard({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [seq,setSeq]=useState([19]),[layer,setLayer]=useState(5),[move,setMove]=useState('18');
 const [base,setBase]=useState<'relativa'|'absoluta'>('relativa'),[edit,setEdit]=useState<'no'|'si'>('no');
 const node=data.nodes.find(n=>key(n.sequence)===key(seq))!;const item=node.layers[layer-1];
 // Las sondas usan signo relativo al jugador que acaba de mover.
 const mover=-node.next_color;const decoded=base==='relativa'?(edit==='si'?item.edited_relative:item.relative).map(v=>v*mover):(edit==='si'?item.edited_absolute:item.absolute);
 const accuracy=decoded.reduce((sum,v,i)=>sum+(v===node.board[i]?1:0),0)/64;
 const selected=node.legal.includes(Number(move))?Number(move):node.legal[0];
 const shown=edit==='si'?item.edited_logits:node.logits;
 const next=()=>{if(seq.length<data.max_moves&&selected!==undefined){const s=[...seq,selected];const n=data.nodes.find(x=>key(x.sequence)===key(s));if(n){setSeq(s);setMove(String(n.legal[0]??''))}}};
 return <Widget locale={locale} layout="bottom" hint={en ? "Play up to three precomputed opening moves, switch layers, and compare the probe readout. The edit affects the last move's square while the actual board stays the same." : "Juega hasta tres movimientos de apertura precalculados, cambia de capa y compara la lectura de la sonda. La edición actúa sobre la casilla del último movimiento; el tablero real no cambia."}
 onReset={()=>{setSeq([19]);setLayer(5);setMove('18');setBase('relativa');setEdit('no')}}
 controls={<><Slider label={en ? "Probe layer" : "Capa de la sonda"} value={layer} min={1} max={8} step={1} onChange={setLayer}/>
 <Segmented label={en ? "Probe" : "Sonda"} value={base} onChange={setBase} options={[{value:'relativa',label:(en ? "Relative to the player" : 'Relativa al turno')},{value:'absoluta',label:(en ? "Black and white" : 'Negro y blanco')}]}/>
 <Segmented label={en ? "Intervention" : "Intervención"} value={edit} onChange={setEdit} options={[{value:'no',label:(en ? "No edit" : 'Sin edición')},{value:'si',label:(en ? "Edit activation" : 'Editar activación')}]}/>
 {seq.length<data.max_moves&&<><Select label={en ? "Next legal move" : "Movimiento legal siguiente"} value={String(selected)} onChange={setMove} options={node.legal.map(i=>({value:String(i),label:name(i)}))}/><Button onClick={next}>{en ? 'Play move' : 'Jugar movimiento'}</Button></>}</>}
 readouts={<><Readout label={en ? "Correctly decoded squares" : "Casillas bien decodificadas"} value={`${num(100*accuracy,1)} %`}/><Readout label={en ? "Mean accuracy across 200 games" : "Exactitud media en 200 partidas"} value={`${num(100*(base==='relativa'?data.relative_accuracy:data.absolute_accuracy)[layer-1],1)} %`}/><Readout label={en ? "Square with the highest logit" : "Mayor logit entre casillas"} value={top(shown)}/><Readout label={en ? "Edited square" : "Casilla editada"} value={name(node.square)}/></>}>
 <div style={{display:'flex',gap:16,flexWrap:'wrap'}}><Board title={en ? "Actual board (dots mark legal moves)" : "Tablero real; puntos = movimientos legales"} values={node.board} legal={node.legal}/><Board title={en ? "Board decoded by the probe" : "Tablero leído por la sonda"} values={decoded}/></div>
 <p><span style={{color:'var(--viz-1)'}}>●</span>{en ? " black piece, " : " ficha negra; "}<span style={{color:'var(--viz-2)'}}>●</span>{en ? " white piece. Sequence: " : " ficha blanca. Secuencia: "}{seq.map(name).join(' → ')}{en ? ". The edit adds a probe direction to the internal state. The model's highest-logit move may be illegal." : ". La edición suma una dirección de la sonda al estado interno; el mayor logit es una predicción del modelo y puede ser ilegal."}</p>
 </Widget>;
}
