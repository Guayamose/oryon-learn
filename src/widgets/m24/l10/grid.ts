export const N=5,S=N*N,H=12;
export const actions=[[0,-1],[1,0],[0,1],[-1,0]] as const;
export function next(s:number,a:number){const x=s%N,y=Math.floor(s/N),[dx,dy]=actions[a];return Math.max(0,Math.min(N-1,x+dx))+N*Math.max(0,Math.min(N-1,y+dy))}
export function soft(w:number[]){const V=Array.from({length:H+1},()=>Array(S).fill(0)),pi=Array.from({length:H},()=>Array.from({length:S},()=>Array(4).fill(0)));
 for(let t=H-1;t>=0;t--)for(let s=0;s<S;s++){const q=actions.map((_,a)=>w[s]+V[t+1][next(s,a)]),m=Math.max(...q),z=q.reduce((v,x)=>v+Math.exp(x-m),0);V[t][s]=m+Math.log(z);pi[t][s]=q.map(x=>Math.exp(x-V[t][s]))}
 let d=Array(S).fill(0);d[0]=1;const visits=Array(S).fill(0);for(let t=0;t<H;t++){const nextd=Array(S).fill(0);for(let s=0;s<S;s++){visits[s]+=d[s];for(let a=0;a<4;a++)nextd[next(s,a)]+=d[s]*pi[t][s][a]}d=nextd}return {pi,visits,V};}
export function color(v:number,scale:number){const a=Math.min(1,Math.abs(v)/Math.max(scale,1e-9)),alpha=(.08+.8*a).toFixed(4);return v>=0?`rgba(0,126,225,${alpha})`:`rgba(230,73,121,${alpha})`}

