import data from './cora-subgraph.json';
import { rng } from '../l07/embed';
export type Mode='gcn'|'mlp'|'sgc';
type Matrix=number[][];
const n=data.n,d=data.x[0].length,c=7,h=12;
const make=(rows:number,cols:number)=>Array.from({length:rows},()=>Array(cols).fill(0) as number[]);
const degree=Array(n).fill(1);for(const [u] of data.edges)degree[u]++;
const weights=data.edges.map(([u,v])=>1/Math.sqrt(degree[u]*degree[v]));
export function smooth(x:Matrix){const out=make(n,x[0].length);for(let i=0;i<n;i++)for(let j=0;j<x[0].length;j++)out[i][j]=x[i][j]/degree[i];data.edges.forEach(([u,v],a)=>{for(let j=0;j<x[0].length;j++)out[u][j]+=weights[a]*x[v][j];});return out;}
const SX=smooth(data.x),S2X=smooth(SX);
const multiply=(x:Matrix,w:Matrix,b:number[])=>x.map(row=>b.map((v,j)=>v+row.reduce((s,a,i)=>s+a*w[i][j],0)));
export type Model={mode:Mode,w1:Matrix,b1:number[],w2:Matrix,b2:number[],epoch:number};
export function initialize(mode:Mode):Model{const rand=rng(42),w1=make(d,h).map(row=>row.map(()=>.18*(rand()-.5))),w2=make(mode==='sgc'?d:h,c).map(row=>row.map(()=>.18*(rand()-.5)));return {mode,w1,b1:Array(h).fill(0),w2,b2:Array(c).fill(0),epoch:0};}
export function forward(model:Model){const x=model.mode==='gcn'?SX:model.mode==='sgc'?S2X:data.x;if(model.mode==='sgc')return {x,hidden:[] as Matrix,agg:x,logits:multiply(x,model.w2,model.b2)};const hidden=multiply(x,model.w1,model.b1).map(row=>row.map(v=>Math.max(0,v)));const agg=model.mode==='gcn'?smooth(hidden):hidden;return {x,hidden,agg,logits:multiply(agg,model.w2,model.b2)};}
export function step(model:Model,learningRate=.08){const {x,hidden,agg,logits}=forward(model),g=make(n,c);let loss=0;for(const i of data.train){const max=Math.max(...logits[i]),e=logits[i].map(v=>Math.exp(v-max)),total=e.reduce((a,b)=>a+b,0);loss-=Math.log(Math.max(e[data.y[i]]/total,1e-15));for(let j=0;j<c;j++)g[i][j]=(e[j]/total-(j===data.y[i]?1:0))/data.train.length;}loss/=data.train.length;
 const dw2=make(model.w2.length,c),db2=Array(c).fill(0),dh=make(n,h);for(let i=0;i<n;i++)for(let j=0;j<c;j++){db2[j]+=g[i][j];for(let q=0;q<model.w2.length;q++)dw2[q][j]+=agg[i][q]*g[i][j];if(model.mode!=='sgc')for(let q=0;q<h;q++)dh[i][q]+=g[i][j]*model.w2[q][j];}
 const dh0=model.mode==='gcn'?smooth(dh):dh,dw1=make(d,h),db1=Array(h).fill(0);if(model.mode!=='sgc')for(let i=0;i<n;i++)for(let j=0;j<h;j++){const delta=hidden[i][j]>0?dh0[i][j]:0;db1[j]+=delta;for(let q=0;q<d;q++)dw1[q][j]+=x[i][q]*delta;}
 for(let i=0;i<model.w2.length;i++)for(let j=0;j<c;j++)model.w2[i][j]-=learningRate*dw2[i][j];for(let j=0;j<c;j++)model.b2[j]-=learningRate*db2[j];if(model.mode!=='sgc'){for(let i=0;i<d;i++)for(let j=0;j<h;j++)model.w1[i][j]-=learningRate*dw1[i][j];for(let j=0;j<h;j++)model.b1[j]-=learningRate*db1[j];}model.epoch++;return loss;}
export function assess(model:Model){const out=forward(model),pred=out.logits.map(row=>row.indexOf(Math.max(...row))),correct=data.val.filter(i=>pred[i]===data.y[i]).length;return {pred,hidden:out.hidden,val:correct/data.val.length};}
