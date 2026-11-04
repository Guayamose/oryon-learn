export type Battle = {a:number; b:number; score:number};
export const names = ['A','B','C','D'];
export const strengths = [-1.1,-.3,.4,1];
export function rng(seed:number) {
  let state=seed>>>0;
  return ()=> { state=(Math.imul(1664525,state)+1013904223)>>>0; return state/4294967296; };
}
function sigmoid(x:number) { return x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x)); }
export function simulate(seed:number, separated:boolean, tieRate:number):Battle[] {
  const random=rng(seed), battles:Battle[]=[];
  for(let a=0;a<4;a++) for(let b=a+1;b<4;b++) {
    if(separated && !((a===0&&b===1)||(a===2&&b===3))) continue;
    for(let n=0;n<10;n++) {
      const tie=random()<tieRate, draw=random();
      battles.push({a,b,score:tie?.5:draw<sigmoid(strengths[a]-strengths[b])?1:0});
    }
  }
  return battles;
}
export function components(battles:Battle[], n:number):number[][] {
  const adjacency=Array.from({length:n},()=>[] as number[]);
  for(const {a,b} of battles){adjacency[a].push(b);adjacency[b].push(a);}
  const seen=new Set<number>(), out:number[][]=[];
  for(let i=0;i<n;i++) if(!seen.has(i)) {
    const stack=[i], group:number[]=[]; seen.add(i);
    while(stack.length){const v=stack.pop()!;group.push(v);for(const u of adjacency[v]) if(!seen.has(u)){seen.add(u);stack.push(u);}}
    out.push(group);
  }
  return out;
}
function solve(matrix:number[][], vector:number[]):number[] {
  const n=vector.length, a=matrix.map((row,i)=>[...row,vector[i]]);
  for(let j=0;j<n;j++) {
    let pivot=j;for(let i=j+1;i<n;i++) if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;
    [a[pivot],a[j]]=[a[j],a[pivot]];
    const scale=a[j][j]; if(Math.abs(scale)<1e-15) throw Error('Hessiana singular');
    for(let k=j;k<=n;k++) a[j][k]/=scale;
    for(let i=0;i<n;i++)if(i!==j){const factor=a[i][j];for(let k=j;k<=n;k++)a[i][k]-=factor*a[j][k];}
  }
  return a.map(row=>row[n]);
}
// Penalizamos L2 positiva sobre la pérdida media. Un empate aporta media victoria a cada lado.
export function fit(battles:Battle[], n:number, lambda=.02):number[] {
  if(!battles.length||lambda<=0) throw Error('Se requieren batallas y regularización positiva');
  let theta=Array(n).fill(0);
  for(let iter=0;iter<35;iter++) {
    const grad=theta.map(x=>lambda*x), h=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?lambda:0));
    for(const {a,b,score} of battles) {
      const p=sigmoid(theta[a]-theta[b]), g=(p-score)/battles.length, v=p*(1-p)/battles.length;
      grad[a]+=g;grad[b]-=g;h[a][a]+=v;h[b][b]+=v;h[a][b]-=v;h[b][a]-=v;
    }
    const step=solve(h,grad);theta=theta.map((x,i)=>x-step[i]);
    if(Math.max(...step.map(Math.abs))<1e-10)break;
  }
  return theta;
}
export function elo(battles:Battle[], k:number, reverse:boolean):number[] {
  const ratings=[1500,1500,1500,1500], ordered=reverse?[...battles].reverse():battles;
  for(const {a,b,score} of ordered){const p=1/(1+10**((ratings[b]-ratings[a])/400));const delta=k*(score-p);ratings[a]+=delta;ratings[b]-=delta;}
  return ratings;
}
export function bootstrap(battles:Battle[],seed:number,count=80) {
  const random=rng(seed), samples:number[][]=[], connected:number[]=[];
  for(let k=0;k<count;k++) {
    const sample=Array.from({length:battles.length},()=>battles[Math.floor(random()*battles.length)]);
    samples.push(fit(sample,4));connected.push(components(sample,4).length===1?1:0);
  }
  const intervals=Array.from({length:4},(_,i)=>{const sorted=samples.map(x=>x[i]).sort((a,b)=>a-b);return [sorted[Math.floor(.025*(count-1))],sorted[Math.ceil(.975*(count-1))]] as [number,number];});
  return {intervals,connected:connected.reduce((a,b)=>a+b,0)};
}
