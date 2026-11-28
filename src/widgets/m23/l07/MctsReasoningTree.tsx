import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2 } from '@/widgets/kit';

type Node = { prior:number; value:number; n:number; sum:number; children:number[] };
const spec = [
  {prior:1,value:.5,children:[1,2,3]},
  {prior:.7,value:.25,children:[4,5]},
  {prior:.25,value:.45,children:[6,7]},
  {prior:.05,value:.7,children:[8,9]},
  {prior:.6,value:.1,children:[]}, {prior:.4,value:.2,children:[]},
  {prior:.5,value:.4,children:[]}, {prior:.5,value:.3,children:[]},
  {prior:.5,value:.25,children:[]}, {prior:.5,value:.95,children:[]},
];

/** PUCT real en un árbol explícito de valores hipotéticos, con expansión y retropropagación. */
export default function MctsReasoningTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [c,setC]=useState(1.5), [sim,setSim]=useState(20);
  const [ref,w]=useWidth<HTMLDivElement>(640,300);
  const nodes=useMemo(()=>{
    const a:Node[]=spec.map(x=>({...x,n:0,sum:0}));
    for(let k=0;k<sim;k++){
      let i=0; const path=[0];
      while(a[i].n>0 && a[i].children.length){
        const parent=a[i];
        i=parent.children.reduce((best,j)=>{
          const score=(z:number)=> (a[z].n ? a[z].sum/a[z].n : 0) + c*a[z].prior*Math.sqrt(Math.max(1,parent.n))/(1+a[z].n);
          return score(j)>score(best) ? j : best;
        });
        path.push(i);
      }
      const value=a[i].value;
      for(const j of path){ a[j].n++; a[j].sum+=value; }
    }
    return a;
  },[c,sim]);
  const locations:[[number,number],...Array<[number,number]>]=[[.5,.1],[.17,.43],[.5,.43],[.83,.43],[.08,.8],[.25,.8],[.42,.8],[.58,.8],[.75,.8],[.92,.8]];
  const h=230;
  const point=(i:number) => [r2(18+locations[i][0]*(w-36)),r2(18+locations[i][1]*(h-36))];
  const best=[1,2,3].reduce((x,y)=>nodes[y].n>nodes[x].n?y:x);
  return <Widget locale={locale} hint={en ? "Increase simulations or exploration. Branch C has the lowest prior but contains the highest-value leaf." : "Aumenta las simulaciones o la exploración. La rama C tiene el prior más bajo pero contiene la hoja de valor más alto."} onReset={()=>{setC(1.5);setSim(20);}}
    controls={<><Slider label={en ? "Exploration constant" : "Constante de exploración"} value={c} min={0} max={4} step={0.1} onChange={setC}/><Slider label={en ? "Simulations" : "Simulaciones"} value={sim} min={1} max={200} step={1} onChange={setSim}/></>}
    readouts={<><Readout label={en ? "Most visited branch" : "Rama más visitada"} value={nodes[best].n ? ['','A','B','C'][best] : (en ? 'none' : 'ninguna')}/><Readout label={en ? "Visits A / B / C" : "Visitas A / B / C"} value={`${nodes[1].n} / ${nodes[2].n} / ${nodes[3].n}`}/></>}>
    <div ref={ref} style={{minWidth:0}}>
      <svg width={w} height={h} role="img" aria-label={en ? "PUCT tree with visits per node" : "Árbol PUCT con visitas por nodo"}>
        {nodes.flatMap((node,i)=>node.children.map(j=>{const [x1,y1]=point(i),[x2,y2]=point(j);return <line key={`${i}-${j}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-2)" strokeOpacity=".65" strokeWidth="2"/>;}))}
        {nodes.map((node,i)=>{const [x,y]=point(i);return <g key={i}><circle cx={x} cy={y} r={i===0?12:10} fill="var(--viz-surface)" stroke={node.n?'var(--viz-1)':'var(--line-strong)'} strokeWidth="2"/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize="10">{node.n}</text>{i>=1 && i<=3 && <text x={x} y={y-17} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{['','A','B','C'][i]} · p={node.prior}</text>}{i>=4 && <text x={x} y={y+24} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{node.value}</text>}</g>;})}
      </svg>
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "The number inside a node is its visits; each leaf shows its value below. Values and priors are fixed and hypothetical." : "El número dentro del nodo son visitas; bajo cada hoja figura su valor. Los valores y priors son hipotéticos y fijos."}</p>
  </Widget>;
}
