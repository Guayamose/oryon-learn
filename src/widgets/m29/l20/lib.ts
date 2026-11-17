import {rng} from '@/widgets/kit';
export const N=64;
export const positions=Array.from({length:N},(_,i)=>i/(N-1));
export const sensorIndices=[6,16,25,38,47,57];
export const kernel=(x:number,y:number)=>{const q=Math.sqrt(3)*Math.abs(x-y)/.18;return (1+q)*Math.exp(-q);};
export const C=positions.map(x=>positions.map(y=>kernel(x,y)));
export function chol(A:number[][]){const n=A.length,L=Array.from({length:n},()=>Array(n).fill(0));for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=A[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(Math.max(s,1e-14)):s/L[j][j];}return L;}
export function solve(L:number[][],b:number[]){const n=b.length,y=Array(n).fill(0),x=Array(n).fill(0);for(let i=0;i<n;i++){let v=b[i];for(let j=0;j<i;j++)v-=L[i][j]*y[j];y[i]=v/L[i][i];}for(let i=n-1;i>=0;i--){let v=y[i];for(let j=i+1;j<n;j++)v-=L[j][i]*x[j];x[i]=v/L[i][i];}return x;}
export function normal(seed:number,n:number){const r=rng(seed);return Array.from({length:n},()=>r.normal());}
export function matvec(A:number[][],x:number[]){return A.map(r=>r.reduce((s,v,i)=>s+v*x[i],0));}
export const points=(v:number[]):[number,number][]=>(v.map((x,i)=>[positions[i],x]));
/** Jacobi para matriz simétrica pequeña: devuelve autovalores y autovectores por columna. */
export function eigSym(A:number[][]){const n=A.length,M=A.map(r=>[...r]),V:number[][]=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
 for(let it=0;it<100*n*n;it++){let p=0,q=0,max=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(M[i][j])>max){max=Math.abs(M[i][j]);p=i;q=j;}if(max<1e-12)break;
  const theta=.5*Math.atan2(2*M[p][q],M[q][q]-M[p][p]),c=Math.cos(theta),s=Math.sin(theta),app=M[p][p],aqq=M[q][q],apq=M[p][q];
  M[p][p]=c*c*app-2*s*c*apq+s*s*aqq;M[q][q]=s*s*app+2*s*c*apq+c*c*aqq;M[p][q]=M[q][p]=0;
  for(let k=0;k<n;k++){if(k!==p&&k!==q){const kp=M[k][p],kq=M[k][q];M[k][p]=M[p][k]=c*kp-s*kq;M[k][q]=M[q][k]=s*kp+c*kq;}const vp=V[k][p],vq=V[k][q];V[k][p]=c*vp-s*vq;V[k][q]=s*vp+c*vq;}
 }
 return Array.from({length:n},(_,i)=>({value:Math.max(0,M[i][i]),vector:V.map(row=>row[i])})).sort((a,b)=>b.value-a.value);
}
