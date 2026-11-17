export type Kernel='gaussian'|'laplace';
export function kernel(x:number,y:number,ell:number,kind:Kernel){const d=Math.abs(x-y)/ell;return kind==='gaussian'?Math.exp(-d*d/2):Math.exp(-d);}
export function solve(A:number[][],b:number[]){const m=A.map((row,i)=>[...row,b[i]]),n=b.length;for(let k=0;k<n;k++){let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(m[i][k])>Math.abs(m[pivot][k]))pivot=i;[m[k],m[pivot]]=[m[pivot],m[k]];const v=m[k][k];for(let j=k;j<=n;j++)m[k][j]/=v;for(let i=0;i<n;i++)if(i!==k){const t=m[i][k];for(let j=k;j<=n;j++)m[i][j]-=t*m[k][j];}}return m.map(row=>row[n]);}
