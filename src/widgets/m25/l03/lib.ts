import { eigSym, laplacian, type Edge } from '@/widgets/m25/l02/lib';

export type { Edge };
export { eigSym, laplacian };
export const n=8;
export const base:Edge[]=[];
for(const off of [0,4]) for(let i=off;i<off+4;i++) for(let j=i+1;j<off+4;j++) base.push([i,j,1]);
export const bridges:Edge[]=[[0,4,1],[1,5,1],[2,6,1],[3,7,1]];

/** Espectro normalizado y vector de paseo, válido para grados estrictamente positivos. */
export function normalized(edges:Edge[]) {
  const L=laplacian(n,edges), d=L.map((r,i)=>r[i]);
  const S=L.map((r,i)=>r.map((x,j)=>x/Math.sqrt(d[i]*d[j])));
  const eig=eigSym(S);
  return {lambda:eig.values[1], f:eig.vectors[1].map((v,i)=>v/Math.sqrt(d[i])),d};
}

/** Conductancias de los prefijos en orden de una señal, recalculadas en el grafo pequeño. */
export function sweep(edges:Edge[], f:number[], d:number[]) {
  const rank=(x:number)=>Math.round(x*1e9);
  const order=Array.from({length:n},(_,i)=>i).sort((a,b)=>rank(f[a])-rank(f[b])||a-b), total=d.reduce((a,b)=>a+b,0);
  const phis=[];
  for(let k=1;k<n;k++) {
    const inside=new Set(order.slice(0,k));
    const vol=order.slice(0,k).reduce((a,i)=>a+d[i],0);
    const cut=edges.reduce((s,[u,v,w])=>s+(inside.has(u)!==inside.has(v)?w:0),0);
    phis.push(cut/Math.min(vol,total-vol));
  }
  return {order,phis};
}
