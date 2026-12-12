import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { eigSym, laplacian, type Edge } from '@/widgets/m25/l02/lib';

const cycle:Edge[]=Array.from({length:10},(_,i)=>[i,(i+1)%10,1]);
const cyclePos=Array.from({length:10},(_,i)=>{const angle=-Math.PI/2+2*Math.PI*i/10;return [r2(180+120*Math.cos(angle)),r2(150+120*Math.sin(angle))];});
const irregularPos=[[25,130],[75,130],[125,130],[175,130],[225,130],[275,130],[325,130],[125,65],[175,65],[225,65],[175,195],[225,195]];
const raw=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[2,7],[7,8],[8,9],[9,4],[3,10],[10,11],[11,5],[1,8]];
const irregular:Edge[]=raw.map(([u,v],i)=>[u,v,1+.07*i]);
const irregularEigs=eigSym(laplacian(12,irregular));
function cycleMode(mode:number){const n=10;if(mode===0)return {value:0,vector:Array(n).fill(1/Math.sqrt(n))};if(mode===9)return {value:4,vector:Array.from({length:n},(_,i)=>(i%2?-1:1)/Math.sqrt(n))};const k=Math.floor((mode+1)/2),sine=mode%2===0;return {value:2-2*Math.cos(2*Math.PI*k/n),vector:Array.from({length:n},(_,i)=>Math.sqrt(2/n)*(sine?Math.sin(2*Math.PI*k*i/n):Math.cos(2*Math.PI*k*i/n)))};}
export default function FourierModes({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [graph,setGraph]=useState('cycle'),[mode,setMode]=useState(0);const isCycle=graph==='cycle',edges=isCycle?cycle:irregular,pos=isCycle?cyclePos:irregularPos;
 const eigen=isCycle?cycleMode(mode):{value:irregularEigs.values[mode],vector:irregularEigs.vectors[mode]};let vector=eigen.vector;
 const max=Math.max(...vector.map(Math.abs)),pivot=vector.findIndex(x=>Math.abs(x)>=max-1e-9);if(vector[pivot]<0)vector=vector.map(x=>-x);
 const signChanges=edges.filter(([u,v])=>vector[u]*vector[v]<-1e-10).length;
 return <Widget locale={locale} layout="bottom" hint={en ? 'Select mode and topology. Two colors indicate sign and radius represents magnitude. The cycle uses an explicit sine/cosine basis.' : 'Selecciona modo y topología. Los dos colores indican signo; el radio representa magnitud. En el ciclo se elige una base seno/coseno explícita.'} onReset={()=>{setGraph('cycle');setMode(0);}} controls={<><Segmented label={en ? 'Graph' : 'Grafo'} value={graph} onChange={v=>{setGraph(v);setMode(0);}} options={[{value:'cycle',label:en ? 'Cycle' : 'Ciclo'},{value:'irregular',label:en ? 'Fictional network' : 'Red ficticia'}]}/><Slider label={en ? 'Mode' : 'Modo'} value={mode} min={0} max={pos.length-1} step={1} onChange={setMode}/></>} readouts={<><Readout label={en ? 'Eigenvalue λ' : 'Autovalor λ'} value={num(eigen.value,4)}/><Readout label={en ? 'Edges with opposite signs' : 'Aristas con signos opuestos'} value={String(signChanges)}/></>}>
 <svg viewBox="0 0 360 300" width="100%" height="300" role="img" aria-label={en ? 'Eigenvector represented on graph nodes' : 'Autovector representado en los nodos del grafo'}>{edges.map(([u,v],i)=><line key={i} x1={pos[u][0]} y1={pos[u][1]} x2={pos[v][0]} y2={pos[v][1]} stroke="var(--line-strong)" strokeWidth="2"/>)}{pos.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={r2(6+16*Math.abs(vector[i])/max)} fill={vector[i]<-1e-9?'var(--viz-5)':vector[i]>1e-9?'var(--viz-1)':'var(--surface)'} stroke="var(--ink-2)"/><text x={x} y={y+3} fill="var(--ink)" textAnchor="middle" fontSize="9">{i+1}</text></g>)}</svg>
 <Legend items={[{label:en ? 'Positive' : 'Positivo',color:'var(--viz-1)',kind:'area'},{label:en ? 'Negative' : 'Negativo',color:'var(--viz-5)',kind:'area'},{label:en ? 'Zero' : 'Cero',color:'var(--surface)',kind:'area'}]}/><div style={{fontFamily:'var(--font-mono)',fontSize:'.8rem',overflowWrap:'anywhere'}}>u = [{vector.map(v=>num(v,3)).join(', ')}]</div>
 <p style={{fontSize:'.85rem',color:'var(--ink)'}}>{en ? 'Sign by node (zero within 10⁻⁹)' : 'Signo por nodo (cero hasta 10⁻⁹)'}: {vector.map((v,i)=>`${i+1}: ${v>1e-9?'+':v< -1e-9?'−':'0'}`).join(' · ')}</p>
 </Widget>;
}
