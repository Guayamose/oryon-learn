export type Graph={n:number; edges:[number,number][]};
export const cycle:Graph={n:6,edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]]};
export const triangles:Graph={n:6,edges:[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3]]};
export const path:Graph={n:6,edges:[[0,1],[1,2],[2,3],[3,4],[4,5]]};
export const star:Graph={n:6,edges:[[0,1],[0,2],[0,3],[0,4],[0,5]]};
export function adj(g:Graph){const a=Array.from({length:g.n},()=>[] as number[]);for(const [i,j] of g.edges){a[i].push(j);a[j].push(i);}return a;}
export function refine(a:Graph,b:Graph,steps:number){const graphs=[a,b],adjs=graphs.map(adj);let colors=graphs.map(g=>Array(g.n).fill(0) as number[]);const history=[colors.map(x=>[...x])];for(let t=0;t<steps;t++){const sig=graphs.map((g,i)=>Array.from({length:g.n},(_,v)=>JSON.stringify([colors[i][v],adjs[i][v].map(u=>colors[i][u]).sort((x,y)=>x-y)]))),unique=[...new Set(sig.flat())].sort(),map=new Map(unique.map((x,i)=>[x,i]));colors=sig.map(row=>row.map(s=>map.get(s)!));history.push(colors.map(x=>[...x]));}return history;}
export function histogram(c:number[]){const m=new Map<number,number>();for(const x of c)m.set(x,(m.get(x)||0)+1);return [...m].sort((a,b)=>a[0]-b[0]).map(([k,v])=>`${k}:${v}`).join(' · ');}
export function graphFeature(g:Graph,mode:'gin'|'gcn'|'sage'){
 const a=adj(g);let x=Array(g.n).fill(1) as number[];
 for(let t=0;t<2;t++) x=x.map((v,i)=>mode==='gin'?v+a[i].reduce((s,j)=>s+x[j],0):mode==='sage'?v+(a[i].length?a[i].reduce((s,j)=>s+x[j],0)/a[i].length:0):(v/(a[i].length+1)+a[i].reduce((s,j)=>s+x[j]/Math.sqrt((a[i].length+1)*(a[j].length+1)),0)));
 return x.reduce((s,v)=>s+v,0)/g.n;
}
export function fitPair(a:Graph,b:Graph,mode:'gin'|'gcn'|'sage',epochs:number){const x=[graphFeature(a,mode),graphFeature(b,mode)],center=(x[0]+x[1])/2,scale=Math.max(1,...x.map(z=>Math.abs(z-center))),v=x.map(z=>(z-center)/scale);let w=.1,w1=1,w2=1,bias=0;for(let t=0;t<epochs;t++){const h=v.map(z=>z*w1*w2),p=h.map(z=>1/(1+Math.exp(-(w*z+bias)))),err=[p[0],p[1]-1];const dw=(err[0]*h[0]+err[1]*h[1])/2,db=(err[0]+err[1])/2,d1=(err[0]*v[0]+err[1]*v[1])*w*w2/2,d2=(err[0]*v[0]+err[1]*v[1])*w*w1/2;w-=.5*dw;w1-=.5*d1;w2-=.5*d2;bias-=.5*db;}return {x,p:v.map(z=>1/(1+Math.exp(-(w*z*w1*w2+bias))))};}
