export type Edge = [number, number, number];
export const TWO_TRIANGLES: Edge[] = [[0,1,1],[1,2,1],[2,0,1],[3,4,1],[4,5,1],[5,3,1],[2,3,0.3]];

/** Matriz del Laplaciano combinatorio de aristas no dirigidas y no negativas. */
export function laplacian(n: number, edges: Edge[]): number[][] {
  const L=Array.from({length:n},()=>Array(n).fill(0));
  for(const [u,v,w] of edges) { L[u][u]+=w; L[v][v]+=w; L[u][v]-=w; L[v][u]-=w; }
  return L;
}

/** Diagonalización simétrica de Jacobi para matrices pequeñas; columnas son autovectores. */
export function eigSym(input: number[][]) {
  const n=input.length, A=input.map(row=>[...row]);
  const V:number[][]=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
  for(let step=0;step<100*n*n;step++) {
    let p=0,q=1,max=0;
    for(let i=0;i<n;i++) for(let j=i+1;j<n;j++) if(Math.abs(A[i][j])>max) {max=Math.abs(A[i][j]);p=i;q=j;}
    if(max<1e-12) break;
    const angle=0.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]), c=Math.cos(angle),s=Math.sin(angle);
    const app=A[p][p], aqq=A[q][q], apq=A[p][q];
    A[p][p]=c*c*app-2*c*s*apq+s*s*aqq; A[q][q]=s*s*app+2*c*s*apq+c*c*aqq; A[p][q]=A[q][p]=0;
    for(let k=0;k<n;k++) if(k!==p&&k!==q) { const akp=A[k][p],akq=A[k][q]; A[k][p]=A[p][k]=c*akp-s*akq; A[k][q]=A[q][k]=s*akp+c*akq; }
    for(let k=0;k<n;k++) {const vp=V[k][p],vq=V[k][q]; V[k][p]=c*vp-s*vq; V[k][q]=s*vp+c*vq;}
  }
  const order=Array.from({length:n},(_,i)=>i).sort((i,j)=>A[i][i]-A[j][j]);
  return {values:order.map(i=>Math.abs(A[i][i])<1e-10?0:A[i][i]), vectors:order.map(i=>V.map(row=>row[i]))};
}
