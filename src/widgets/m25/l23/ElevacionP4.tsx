import { useMemo,useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
type Turn='0'|'1'|'2'|'3';type Grid=number[][];
const source:Grid=[[0,0,0,0,0,0,0],[0,1,0,0,0,0,0],[0,1,0,0,0,0,0],[0,1,0,0,0,0,0],[0,1,1,1,1,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]];
const kernel:Grid=[[-1,0,1],[-2,0,2],[-1,0,1]];
function rotate(a:Grid,k:number):Grid{let out=a.map(row=>row.slice());for(let n=0;n<k;n++)out=out.map((row,i)=>row.map((_,j)=>out[j][out.length-1-i]));return out;}
function corr(x:Grid,w:Grid):Grid{const n=x.length;return x.map((row,i)=>row.map((_,j)=>w.reduce((sum,wr,r)=>sum+wr.reduce((v,a,c)=>v+a*x[(i+r-1+n)%n][(j+c-1+n)%n],0),0)));}
const lift=(x:Grid)=>Array.from({length:4},(_,k)=>corr(x,rotate(kernel,k)));
function tile(grid:Grid,scale:number){return <div style={{display:'grid',gridTemplateColumns:'repeat(7, 1fr)',gap:'1px',width:'100%',maxWidth:'7rem'}}>{grid.flatMap((row,i)=>row.map((v,j)=><span key={`${i}-${j}`} title={v.toFixed(1)} style={{aspectRatio:'1',background:`color-mix(in srgb, var(${v<0?'--viz-2':'--viz-1'}) ${Math.min(90,Math.round(Math.abs(v)/scale*90))}%, var(--viz-surface))`}}/>))}</div>;}
export default function ElevacionP4(){const [turn,setTurn]=useState<Turn>('0'),k=Number(turn),result=useMemo(()=>{const original=lift(source),input=rotate(source,k),actual=lift(input),expected=actual.map((_,i)=>rotate(original[(i-k+4)%4],k));const error=Math.max(...actual.flatMap((a,i)=>a.flatMap((row,r)=>row.map((x,c)=>Math.abs(x-expected[i][r][c])))));return {input,actual,error};},[k]);
 return <Widget hint="Gira la entrada: cada mapa rota y el índice de orientación se desplaza cíclicamente." onReset={()=>setTurn('0')} controls={<Segmented label="Giro de entrada" value={turn} onChange={setTurn} options={[{value:'0',label:'0°'},{value:'1',label:'90°'},{value:'2',label:'180°'},{value:'3',label:'270°'}]}/>} readouts={<><Readout label="Error máximo de equivariancia" value={result.error.toExponential(1)}/><Readout label="Condición de borde" value="Periódica"/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>Imagen sintética de 7×7 y filtro direccional fijo. Se usa correlación periódica y cuatro giros exactos de la rejilla.</p><div style={{display:'flex',flexWrap:'wrap',gap:'1rem'}}><div><strong>Entrada</strong>{tile(result.input,1)}</div>{result.actual.map((a,i)=><div key={i}><strong>Mapa {i*90}°</strong>{tile(a,4)}</div>)}</div><p style={{color:'var(--ink-2)'}}>Azul: respuesta positiva; naranja: negativa. Los colores representan las respuestas calculadas, no probabilidades. El error compara el resultado de la entrada girada con girar y permutar los mapas originales.</p></div>
 </Widget>;
}
