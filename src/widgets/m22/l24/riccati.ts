export type Matrix = number[][];
export const eye=(n:number)=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
export const transpose=(a:Matrix)=>a[0].map((_,j)=>a.map(row=>row[j]));
export const mul=(a:Matrix,b:Matrix)=>a.map(row=>b[0].map((_,j)=>row.reduce((s,v,i)=>s+v*b[i][j],0)));
export const add=(a:Matrix,b:Matrix)=>a.map((row,i)=>row.map((v,j)=>v+b[i][j]));
export const diagonal=(v:number[])=>v.map((x,i)=>v.map((_,j)=>i===j?x:0));
/** Riccati hacia atrás, con un único control y R positivo. */
export function backwards(A:Matrix,B:Matrix,Q:Matrix,R:number,Qf:Matrix,horizon:number) {
  const at=transpose(A),bt=transpose(B);
  let P=Qf.map(row=>row.slice());
  const ps=[P],ks:number[][]=[];
  for(let t=0;t<horizon;t++) {
    const pb=mul(P,B),pa=mul(P,A);
    const d=R+mul(bt,pb)[0][0];
    const k=mul(bt,pa)[0].map(v=>v/d);
    const atpa=mul(at,pa), atpb=mul(at,pb);
    P=add(Q,atpa).map((row,i)=>row.map((v,j)=>v-atpb[i][0]*k[j]));
    ks.push(k); ps.push(P);
  }
  return {ps:ps.reverse(),ks:ks.reverse()};
}

