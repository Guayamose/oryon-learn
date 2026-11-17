export const n=14;
const basis=Array.from({length:n},(_,k)=>Array.from({length:n},(_,i)=>Math.sqrt(2/(n+1))*Math.sin(Math.PI*(k+1)*(i+1)/(n+1))));
export const initialGrid=():number[]=>Array.from({length:n*n},(_,i)=>{const x=i%n,y=Math.floor(i/n);return x>=4&&x<10&&y>=4&&y<10?1:0;});
export function evolve(values:number[],r:number,steps:number,method:'explicit'|'implicit'|'cn'|'rannacher'){
 const coeff=Array(n*n).fill(0) as number[];
 for(let ky=0;ky<n;ky++)for(let kx=0;kx<n;kx++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)coeff[ky*n+kx]+=values[y*n+x]*basis[ky][y]*basis[kx][x];
 for(let ky=0;ky<n;ky++)for(let kx=0;kx<n;kx++){
  const q=4*r*(Math.sin(Math.PI*(kx+1)/(2*(n+1)))**2+Math.sin(Math.PI*(ky+1)/(2*(n+1)))**2);
  const g=method==='explicit'?1-q:method==='implicit'?1/(1+q):(1-q/2)/(1+q/2);
  const factor=method==='rannacher'&&steps>0?(1+q/2)**-2*g**(steps-1):g**steps;
  coeff[ky*n+kx]*=factor;
 }
 const out=Array(n*n).fill(0) as number[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let ky=0;ky<n;ky++)for(let kx=0;kx<n;kx++)out[y*n+x]+=coeff[ky*n+kx]*basis[ky][y]*basis[kx][x];
 return out;
}
