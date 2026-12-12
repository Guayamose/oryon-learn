import {useMemo,useState} from 'react';
import {Widget,Select,Button,Readout} from '@/widgets/kit';
const S=[
 [[1,0,0,1],[1,0,0,1],[1,0,0,1]],[[0,0,1,1],[1,0,0,0],[0,0,1,-1]],
 [[1,0,0,0],[0,1,0,-1],[0,1,0,1]],[[0,0,0,1],[-1,0,1,0],[1,0,1,0]],
 [[1,1,0,0],[0,0,0,1],[-1,1,0,0]],[[-1,0,1,0],[1,1,0,0],[0,0,0,1]],
 [[0,1,0,-1],[0,0,1,1],[1,0,0,0]],
];
const target=Array(64).fill(0);for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++)target[(2*i+k)*16+(2*k+j)*4+(2*i+j)]=1;
const base=Array.from({length:64},(_,i)=>i).filter(i=>target[i]===1).map(i=>{const a=Math.floor(i/16),b=Math.floor(i/4)%4,c=i%4;return [0,1,2].map((_,d)=>Array.from({length:4},(_,j)=>j===[a,b,c][d]?1:0))});
const terms=[...S,...base];
export default function TensorGame({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [moves,setMoves]=useState<number[]>([]),[choice,setChoice]=useState('0');
 const residual=useMemo(()=>{const r=target.slice();for(const a of moves){const [u,v,w]=terms[a];for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)r[i*16+j*4+k]-=u[i]*v[j]*w[k]}return r},[moves]);
 const l1=residual.reduce((s,v)=>s+Math.abs(v),0),nonzero=residual.filter(v=>v!==0).length;const opts=terms.map((term,i)=>({value:String(i),label:(i<7?'Strassen '+(i+1):(en?'Direct product ':'Producto directo ')+(i-6))}));const current=terms[Number(choice)];
 return <Widget locale={locale} hint={en?"The seven Strassen factors are available in advance: using them verifies the identity; it is not an autonomous discovery.":"Los siete factores de Strassen están disponibles de antemano: usarlos verifica la identidad, no constituye un descubrimiento autónomo."}
 onReset={()=>{setMoves([]);setChoice('0')}} controls={<><Select label={en?"Rank-one factor":"Factor de rango uno"} value={choice} onChange={setChoice} options={opts}/><Button onClick={()=>setMoves([...moves,Number(choice)])}>{en?"Subtract factor":"Restar factor"}</Button><Button onClick={()=>setMoves(moves.slice(0,-1))} disabled={!moves.length}>{en?"Undo":"Deshacer"}</Button></>}
 readouts={<><Readout label={en?"Steps":"Pasos"} value={String(moves.length)}/><Readout label={en?"Nonzero entries":"Entradas no nulas"} value={String(nonzero)}/><Readout label={en?"Residual L1 norm":"Norma L1 residual"} value={String(l1)}/></>}>
 <div style={{padding:16,fontSize:13}}><p>u = ({current[0].join(', ')}), v = ({current[1].join(', ')}), w = ({current[2].join(', ')})</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:12}}>{Array.from({length:4},(_,k)=><div key={k}><strong>{en?'Output':'Salida'} {k+1}</strong><div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:2,marginTop:5}}>{Array.from({length:16},(_,i)=>{const v=residual[Math.floor(i/4)*16+(i%4)*4+k];return <span key={i} style={{textAlign:'center',padding:4,background:v?'var(--surface-3)':'var(--surface)',border:'1px solid var(--line)'}}>{v}</span>})}</div></div>)}</div>
 <p>{l1===0?(en?'Exact identity: zero residual.':'Identidad exacta: residual nulo.'):(en?'The residual tensor retains the remaining coefficients.':'El tensor residual conserva los coeficientes pendientes.')}</p></div></Widget>;
}
