function solve(A:number[][],b:number[]){
 const n=b.length;A=A.map(r=>r.slice());b=b.slice();
 for(let k=0;k<n;k++){
  let p=k;for(let i=k+1;i<n;i++)if(Math.abs(A[i][k])>Math.abs(A[p][k]))p=i;
  if(Math.abs(A[p][k])<1e-14)throw Error('matriz singular');
  [A[k],A[p]]=[A[p],A[k]];[b[k],b[p]]=[b[p],b[k]];
  for(let i=k+1;i<n;i++){const c=A[i][k]/A[k][k];for(let j=k;j<n;j++)A[i][j]-=c*A[k][j];b[i]-=c*b[k];}
 }
 const x=Array(n).fill(0) as number[];for(let i=n-1;i>=0;i--){let s=b[i];for(let j=i+1;j<n;j++)s-=A[i][j]*x[j];x[i]=s/A[i][i];}return x;
}
export function multiple(k:number){
 const n=2*(k+1),h=1/k,C=Math.cosh(10*h),S=Math.sinh(10*h);
 const A=Array.from({length:n},()=>Array(n).fill(0) as number[]),b=Array(n).fill(0) as number[];
 A[0][0]=1;b[0]=1;A[1][2*k]=1;
 for(let i=0;i<k;i++){
  A[2+2*i][2*i]=C;A[2+2*i][2*i+1]=S/10;A[2+2*i][2*i+2]=-1;
  A[3+2*i][2*i]=10*S;A[3+2*i][2*i+1]=C;A[3+2*i][2*i+3]=-1;
 }
 const nodes=solve(A,b),residual=Math.max(...A.map((r,i)=>Math.abs(r.reduce((s,v,j)=>s+v*nodes[j],0)-b[i])));
 const points=Array.from({length:201},(_,i)=>{const t=i/200,seg=Math.min(k-1,Math.floor(t*k)),tau=t-seg/k;
  return [t,nodes[2*seg]*Math.cosh(10*tau)+nodes[2*seg+1]*Math.sinh(10*tau)/10] as [number,number];});
 return {points,residual,local:Math.sinh(10/k)/10,initialSlope:nodes[1]};
}
export function simple(delta:number){
 const slope=-10/Math.tanh(10)+delta;
 return Array.from({length:201},(_,i)=>{const t=i/200;return [t,Math.cosh(10*t)+slope*Math.sinh(10*t)/10] as [number,number]});
}
