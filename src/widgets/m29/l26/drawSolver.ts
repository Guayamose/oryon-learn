import { triangle, type Point } from '../l09/lib';
import weights from './branch_weights.json';
import data from './operators_data.json';
import figures from './widget_data.json';

/** Resuelve la misma formulación P1 que el laboratorio, con coeficiente nodal positivo. */
export function solveDarcy(a:number[]) {
  const n=17, size=n*n;
  if(a.length!==size || a.some(v=>!Number.isFinite(v)||v<=0)) throw new Error('Se requieren 289 coeficientes positivos');
  const rows=Array.from({length:size},()=>new Map<number,number>()), rhs=new Float64Array(size);
  const addTriangle=(ids:number[])=>{
    const points=ids.map(id=>[(id%n)/16,Math.floor(id/n)/16] as Point);
    const element=triangle(points)!; const k=ids.reduce((s,id)=>s+a[id],0)/3;
    ids.forEach((i,j)=>{rhs[i]+=element.area/3;ids.forEach((m,l)=>rows[i].set(m,(rows[i].get(m)??0)+k*element.K[j][l]));});
  };
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const i=y*n+x;addTriangle([i,i+1,i+n+1]);addTriangle([i,i+n+1,i+n]);
  }
  const free=Array.from({length:size},(_,i)=>i).filter(i=>i%n!==0&&i%n!==16&&i>=n&&i<size-n);
  const u=new Float64Array(size),r=new Float64Array(size),z=new Float64Array(size),p=new Float64Array(size);
  free.forEach(i=>{r[i]=rhs[i];z[i]=r[i]/rows[i].get(i)!;p[i]=z[i];});
  let rz=free.reduce((s,i)=>s+r[i]*z[i],0);
  const norm0=Math.sqrt(free.reduce((s,i)=>s+rhs[i]*rhs[i],0));
  let residual=norm0;
  for(let step=0;step<2000 && residual>1e-10*norm0;step++){
    const Ap=new Float64Array(size);
    free.forEach(i=>{for(const [j,v] of rows[i])Ap[i]+=v*p[j];});
    const denom=free.reduce((s,i)=>s+p[i]*Ap[i],0);
    if(!(denom>0))throw new Error('El sistema P1 no es positivo definido');
    const alpha=rz/denom;free.forEach(i=>{u[i]+=alpha*p[i];r[i]-=alpha*Ap[i];});
    residual=Math.sqrt(free.reduce((s,i)=>s+r[i]*r[i],0));
    free.forEach(i=>{z[i]=r[i]/rows[i].get(i)!;});
    const next=free.reduce((s,i)=>s+r[i]*z[i],0), beta=next/rz;
    free.forEach(i=>{p[i]=z[i]+beta*p[i];});rz=next;
  }
  if(!Number.isFinite(residual)||residual>1e-10*norm0)throw new Error('El solver P1 no convergió');
  return Array.from(u);
}

function dense(x:number[], matrix:number[][], bias:number[], activation:boolean) {
  return matrix.map((row,i)=>{const v=row.reduce((s,w,j)=>s+w*x[j],bias[i]);return activation?Math.tanh(v):v;});
}

/** Evalúa exactamente las capas de rama exportadas y el tronco en y=0.5. */
export function predictSlice(a:number[]) {
  const h1=dense(a,weights['branch.0.weight'],weights['branch.0.bias'],true);
  const h2=dense(h1,weights['branch.2.weight'],weights['branch.2.bias'],true);
  const b=dense(h2,weights['branch.4.weight'],weights['branch.4.bias'],false);
  const contributions=b.map((v,j)=>data.trunk[j][8].map((t,i)=>v*t*(i/16)*(1-i/16)*.25));
  const prediction=Array.from({length:17},(_,i)=>(b.reduce((s,v,j)=>s+v*data.trunk[j][8][i],figures.samples[0].bias))*(i/16)*(1-i/16)*.25);
  return {branch:b,contributions,prediction};
}
