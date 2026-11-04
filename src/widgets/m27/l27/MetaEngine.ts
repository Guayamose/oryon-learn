import { rng } from '@/widgets/kit';

export type MetaEffect = 'constant' | 'linear' | 'step';
export type MetaBase = 'simple' | 'complex';
type Sample = {x:number; treatment:number; y:number};
type Curve = {name:string; values:number[]; mse:number};
const lambda = .01;
const knots = Array.from({length:9},(_,i)=>-1+i/4);

export function cate(x:number, effect:MetaEffect) {
  if(effect==='constant') return .6;
  if(effect==='linear') return .6+.8*x;
  return .6+(x>=0 ? .75 : -.75);
}

export function metaSample(n:number, propensity:number, effect:MetaEffect, base:MetaBase, seed=2727): Sample[] {
  const random=rng(seed);
  return Array.from({length:n},()=>{
    const x=2*random.uniform()-1;
    const treatment=Number(random.uniform()<propensity);
    const noise=random.normal(0,.65);
    const baseline=.5*x+(base==='complex' ? Math.sin(3*Math.PI*x) : 0);
    return {x,treatment,y:baseline+treatment*cate(x,effect)+noise};
  });
}

function features(x:number) {
  return [1,x,...knots.map(c=>Math.exp(-.5*((x-c)/.23)**2))];
}
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);

/** Resolución con pivoteo parcial de una matriz regularizada pequeña. */
function solve(matrix:number[][], rhs:number[]) {
  const d=rhs.length, a=matrix.map((row,i)=>[...row,rhs[i]]);
  for(let k=0;k<d;k++) {
    let pivot=k;
    for(let i=k+1;i<d;i++) if(Math.abs(a[i][k])>Math.abs(a[pivot][k])) pivot=i;
    if(Math.abs(a[pivot][k])<1e-12) throw new Error('Diseño singular: cambia de muestra');
    [a[k],a[pivot]]=[a[pivot],a[k]];
    const v=a[k][k];
    for(let j=k;j<=d;j++) a[k][j]/=v;
    for(let i=0;i<d;i++) if(i!==k) {
      const factor=a[i][k];
      for(let j=k;j<=d;j++) a[i][j]-=factor*a[k][j];
    }
  }
  return a.map(row=>row[d]);
}

/** Minimiza el error cuadrático medio más λ por el cuadrado de coeficientes. */
function fit(design:number[][], outcomes:number[], unpenalized=0) {
  const n=design.length;
  if(n<2 || n!==outcomes.length) throw new Error('Se necesitan observaciones en cada brazo');
  const d=design[0].length;
  const gram=Array.from({length:d},()=>Array(d).fill(0)), rhs=Array(d).fill(0);
  for(let i=0;i<n;i++) for(let j=0;j<d;j++) {
    rhs[j]+=design[i][j]*outcomes[i]/n;
    for(let k=0;k<d;k++) gram[j][k]+=design[i][j]*design[i][k]/n;
  }
  for(let j=0;j<d;j++) if(j!==unpenalized) gram[j][j]+=lambda;
  return solve(gram,rhs);
}

function regression(rows:Sample[]) {
  const beta=fit(rows.map(r=>features(r.x)),rows.map(r=>r.y));
  return (x:number)=>dot(features(x),beta);
}

/** Cinco estimadores sobre la misma muestra; evaluación en rejilla sin outcomes. */
export function metaArena(n:number,p:number,effect:MetaEffect,base:MetaBase) {
  const sample=metaSample(n,p,effect,base);
  const control=sample.filter(r=>r.treatment===0),treated=sample.filter(r=>r.treatment===1);
  if(control.length<4 || treated.length<4) throw new Error('No hay suficientes observaciones en ambos brazos');
  const designS=sample.map(r=>{
    const f=features(r.x); return [...f,...f.map(v=>r.treatment*v)];
  });
  const betaS=fit(designS,sample.map(r=>r.y));
  const k=features(0).length;
  const s=(x:number)=>dot(features(x),betaS.slice(k));
  const mu0=regression(control),mu1=regression(treated);
  const t=(x:number)=>mu1(x)-mu0(x);
  const beta1=fit(treated.map(r=>features(r.x)),treated.map(r=>r.y-mu0(r.x)));
  const beta0=fit(control.map(r=>features(r.x)),control.map(r=>mu1(r.x)-r.y));
  const xLearner=(x:number)=>p*dot(features(x),beta0)+(1-p)*dot(features(x),beta1);

  const outOfFold=sample.map(()=>({m:0,mu0:0,mu1:0}));
  for(let fold=0;fold<2;fold++) {
    const training=sample.filter((_,i)=>i%2!==fold);
    const m=regression(training);
    const m0=regression(training.filter(r=>r.treatment===0));
    const m1=regression(training.filter(r=>r.treatment===1));
    sample.forEach((r,i)=>{if(i%2===fold) outOfFold[i]={m:m(r.x),mu0:m0(r.x),mu1:m1(r.x)};});
  }
  const betaR=fit(sample.map(r=>features(r.x).map(v=>(r.treatment-p)*v)),
                  sample.map((r,i)=>r.y-outOfFold[i].m));
  const rLearner=(x:number)=>dot(features(x),betaR);
  const gamma=sample.map((r,i)=>{
    const {mu0:m0,mu1:m1}=outOfFold[i];
    return m1-m0+r.treatment*(r.y-m1)/p-(1-r.treatment)*(r.y-m0)/(1-p);
  });
  const betaDR=fit(sample.map(r=>features(r.x)),gamma);
  const dr=(x:number)=>dot(features(x),betaDR);
  const grid=Array.from({length:101},(_,i)=>-1+2*i/100);
  const truth=grid.map(x=>cate(x,effect));
  const candidates:[string,(x:number)=>number][]=[['S',s],['T',t],['X',xLearner],['R',rLearner],['DR',dr]];
  const curves:Curve[]=candidates.map(([name,model])=>{
    const values=grid.map(model);
    return {name,values,mse:values.reduce((sum,v,i)=>sum+(v-truth[i])**2,0)/grid.length};
  });
  return {grid,truth,curves,nControl:control.length,nTreated:treated.length,lambda};
}
