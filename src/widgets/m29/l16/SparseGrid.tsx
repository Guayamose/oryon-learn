import {useState} from 'react';
import {Widget,Plot,PointMark,Slider,Segmented,Legend,Readout} from '@/widgets/kit';
function increments(q:number):number[]{if(q===0)return [0];const n=2**q;return Array.from({length:n+1},(_,j)=>j).filter(j=>q===1?j!==1:j%2===1).map(j=>Math.cos(Math.PI*j/n));}
function sparse(d:number,q:number):number[][]{
 const out:number[][]=[];function visit(prefix:number[],remaining:number){if(prefix.length===d){out.push(prefix);return;}for(let k=0;k<=remaining;k++)for(const x of increments(k))visit([...prefix,x],remaining-k);}
 visit([],q);return out;
}
function count(d:number,q:number){let poly=[1,...Array(q).fill(0)];for(let j=0;j<d;j++){const next=Array(q+1).fill(0);for(let a=0;a<=q;a++)for(let k=0;k+a<=q;k++)next[a+k]+=poly[a]*increments(k).length;poly=next;}return poly.reduce((a,b)=>a+b,0);}
export default function SparseGrid({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [dim,setDim]=useState('2'),[q,setQ]=useState(2),[d,setD]=useState(10),[kind,setKind]=useState('dispersa');
 const n=Number(dim),one=Array.from({length:q===0?1:2**q+1},(_,i)=>q===0?0:Math.cos(Math.PI*i/2**q));
 const tensor=(prefix:number[]):number[][]=>prefix.length===n?[prefix]:one.flatMap(x=>tensor([...prefix,x]));
 const pts=kind==='dispersa'?sparse(n,q):tensor([]),project=(p:number[]):[number,number]=>n===2?[p[0],p[1]]:[p[0]+.35*p[2],p[1]+.25*p[2]];
 const total=q===0?1n:BigInt(2**q+1)**BigInt(d);
 return <Widget layout="bottom" hint={en?'Clenshaw-Curtis rules are nested; level q sums increments whose total degree does not exceed q.':'Las reglas de Clenshaw-Curtis son anidadas; nivel q suma incrementos cuyo grado total no supera q.'} onReset={()=>{setDim('2');setQ(2);setD(10);setKind('dispersa')}} controls={<><Segmented label={en?'View':'Visualización'} value={dim} onChange={setDim} options={[{value:'2',label:'2D'},{value:'3',label:'3D'}]}/><Segmented label={en?'Grid':'Rejilla'} value={kind} onChange={setKind} options={[{value:'dispersa',label:en?'Sparse':'Dispersa'},{value:'tensor',label:en?'Tensor':'Tensorial'}]}/><Slider label={en?'Level q':'Nivel q'} value={q} min={0} max={3} step={1} onChange={setQ}/><Slider label={en?'Dimension for counting':'Dimensión para contar'} value={d} min={2} max={20} step={1} onChange={setD}/></>} readouts={<><Readout label={en?'Nodes drawn':'Nodos dibujados'} value={String(pts.length)}/><Readout label={(en?'Sparse at d=':'Dispersa en d=')+d} value={count(d,q).toLocaleString(en?'en-US':'es-ES')}/><Readout label={(en?'Tensor at d=':'Tensorial en d=')+d} value={total.toLocaleString(en?'en-US':'es-ES')}/></>}>
 <Legend items={[{label:kind==='dispersa'?'Smolyak':(en?'Tensor':'Tensorial'),color:'var(--viz-1)',kind:'dot'}]}/><Plot x={[-1.4,1.4]} y={[-1.3,1.3]} height={260} equal={false} margin={{left:30,right:12,top:10,bottom:20}} ariaLabel={en?'Grid nodes':'Nodos de la rejilla'}>{pts.map((p,i)=><PointMark key={i} at={project(p)} color="var(--viz-1)" r={4}/>)}</Plot>
 <p>{en?'A fixed oblique projection is used in 3D, so some points may overlap. The count covers the full set; fixed level does not remove the difficulty of increasing level and dimension together.':'En 3D se usa una proyección oblicua fija, por lo que algunos puntos pueden solaparse. El recuento corresponde al conjunto completo; el nivel fijo no elimina la dificultad de aumentar nivel y dimensión a la vez.'}</p>
 </Widget>;
}
