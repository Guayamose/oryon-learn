export type Mat=number[][];
export function covariance(vols:number[], rho:number):Mat {
  const group=[0,0,1,1,1];
  return vols.map((v,i)=>vols.map((u,j)=>v*u*(i===j?1:.15+(group[i]===group[j]?.5*rho:0))));
}
export const product=(m:Mat,x:number[])=>m.map(row=>row.reduce((s,v,i)=>s+v*x[i],0));
export const variance=(m:Mat,x:number[])=>product(m,x).reduce((s,v,i)=>s+v*x[i],0);
export function solve(a:Mat,b:number[]):number[] {
  const n=b.length,m=a.map((row,i)=>[...row,b[i]]);
  for(let i=0;i<n;i++) {
    let pivot=i;for(let j=i+1;j<n;j++) if(Math.abs(m[j][i])>Math.abs(m[pivot][i]))pivot=j;
    [m[i],m[pivot]]=[m[pivot],m[i]];
    if(Math.abs(m[i][i])<1e-12)throw new Error('Matriz singular');
    const v=m[i][i];for(let j=i;j<=n;j++)m[i][j]/=v;
    for(let k=0;k<n;k++) if(k!==i){const c=m[k][i];for(let j=i;j<=n;j++)m[k][j]-=c*m[i][j];}
  }
  return m.map(row=>row[n]);
}
/** GMV sin cortos: examina todos los soportes de cinco activos. */
export function gmv(m:Mat):number[] {
  const n=m.length;let best:number[]|null=null, bestVar=Infinity;
  for(let mask=1;mask<(1<<n);mask++) {
    const ids=Array.from({length:n},(_,i)=>i).filter(i=>(mask&(1<<i))!==0);
    const z=solve(ids.map(i=>ids.map(j=>m[i][j])),ids.map(()=>1));
    const sum=z.reduce((a,b)=>a+b,0);if(sum<=0||z.some(v=>v<0))continue;
    const w=Array<number>(n).fill(0);ids.forEach((id,j)=>w[id]=z[j]/sum);
    const v=variance(m,w);if(v<bestVar){best=w;bestVar=v;}
  }
  if(!best)throw new Error('Sin cartera factible');return best;
}
/** Coordenadas exactas del objetivo convexo 1/2 xΣx − sum(log x). */
export function erc(m:Mat):number[] {
  const n=m.length,x=Array(n).fill(1);
  for(let pass=0;pass<300;pass++) {
    let delta=0;
    for(let i=0;i<n;i++) {
      let b=0;for(let j=0;j<n;j++)if(j!==i)b+=m[i][j]*x[j];
      const next=2/(Math.sqrt(b*b+4*m[i][i])+b);
      delta=Math.max(delta,Math.abs(next-x[i]));x[i]=next;
    }
    if(delta<1e-10)break;
  }
  const s=x.reduce((a,b)=>a+b,0);return x.map(v=>v/s);
}
function clusterVar(m:Mat,ids:number[]) {
  const inv=ids.map(i=>1/m[i][i]),s=inv.reduce((a,b)=>a+b,0);
  return ids.reduce((total,i,j)=>total+ids.reduce((sum,k,l)=>sum+inv[j]*inv[l]*m[i][k]/(s*s),0),0);
}
/** HRP con orden de bloques [0,1,2,3,4], que es un desempate posible de enlace simple. */
export function hrp(m:Mat):number[] {
  const n=m.length,w=Array(n).fill(1);
  function split(ids:number[]) {
    if(ids.length<2)return;
    const mid=Math.floor(ids.length/2),left=ids.slice(0,mid),right=ids.slice(mid);
    const a=clusterVar(m,left),b=clusterVar(m,right),p=b/(a+b);
    left.forEach(i=>w[i]*=p);right.forEach(i=>w[i]*=1-p);split(left);split(right);
  }
  split(Array.from({length:n},(_,i)=>i));return w;
}
export function contributions(m:Mat,w:number[]) {
  const sigma=Math.sqrt(variance(m,w)),mw=product(m,w);
  return w.map((x,i)=>x*mw[i]/sigma);
}
