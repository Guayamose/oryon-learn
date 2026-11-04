export type Observation={x:number;y:number};
export type Fit={floor:number;amplitude:number;exponent:number;reference:number;objective:number;floorBoundary:boolean};
export type LossKind='least'|'huber';
const delta=.05;
const rho=(r:number,kind:LossKind)=>kind==='least'||Math.abs(r)<=delta?.5*r*r:delta*(Math.abs(r)-.5*delta);

function solve(matrix:number[][],rhs:number[]):number[]|null{
 const n=rhs.length,a=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let j=0;j<n;j++){
  let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;
  if(Math.abs(a[pivot][j])<1e-18)return null;
  [a[j],a[pivot]]=[a[pivot],a[j]];
  const divisor=a[j][j];for(let k=j;k<=n;k++)a[j][k]/=divisor;
  for(let i=0;i<n;i++)if(i!==j){const scale=a[i][j];for(let k=j;k<=n;k++)a[i][k]-=scale*a[j][k]}
 }
 return a.map(row=>row[n]);
}

/** L(C)=E+A(C/Cref)^(-α); residuos en log L y cotas declaradas. */
export function fitPower(points:Observation[],kind:LossKind,withFloor:boolean):Fit|null{
 const data=points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>0&&p.y>0);
 if(data.length<(withFloor?4:2)||new Set(data.map(p=>p.x)).size<(withFloor?4:2))return null;
 const reference=Math.exp(data.reduce((s,p)=>s+Math.log(p.x),0)/data.length),minY=Math.min(...data.map(p=>p.y));
 const xs=data.map(p=>Math.log(p.x/reference)),ys=data.map(p=>Math.log(p.y));
 const objective=(a:number,alpha:number,e:number)=>xs.reduce((s,x,i)=>s+rho(Math.log(e+Math.exp(a-alpha*x))-ys[i],kind),0);
 let best:Fit|null=null;
 for(const fraction of (withFloor?[0,.2,.4,.6,.8,.95]:[0])){
  let floor=fraction*minY,logA=Math.log(data.reduce((s,p)=>s+p.y-floor,0)/data.length),alpha=.1,lambda=1e-3;
  let error=objective(logA,alpha,floor);
  for(let iteration=0;iteration<100;iteration++){
   const dimensions=withFloor?3:2,h=Array.from({length:dimensions},()=>Array(dimensions).fill(0) as number[]),g=Array(dimensions).fill(0) as number[];
   for(let i=0;i<xs.length;i++){
    const part=Math.exp(logA-alpha*xs[i]),pred=floor+part,residual=Math.log(pred)-ys[i];
    const gradient=[part/pred,-xs[i]*part/pred,...(withFloor?[1/pred]:[])];
    const weight=kind==='huber'&&Math.abs(residual)>delta?delta/Math.abs(residual):1;
    for(let j=0;j<dimensions;j++){g[j]+=weight*gradient[j]*residual;for(let k=0;k<dimensions;k++)h[j][k]+=weight*gradient[j]*gradient[k]}
   }
   for(let j=0;j<dimensions;j++)h[j][j]+=lambda;
   const step=solve(h,g.map(x=>-x));if(!step)break;
   const nextA=Math.max(-20,Math.min(20,logA+step[0])),nextAlpha=Math.max(0,Math.min(3,alpha+step[1]));
   const nextFloor=withFloor?Math.max(0,Math.min(.999*minY,floor+step[2])):0;
   const nextError=objective(nextA,nextAlpha,nextFloor);
   if(nextError<error){const improvement=error-nextError;logA=nextA;alpha=nextAlpha;floor=nextFloor;error=nextError;lambda=Math.max(1e-10,lambda/3);if(improvement<1e-13)break;}
   else {lambda*=8;if(lambda>1e10)break;}
  }
  const candidate={floor,amplitude:Math.exp(logA),exponent:alpha,reference,objective:error,floorBoundary:withFloor&&(floor<1e-6*minY||floor>.998*minY)};
  if(!best||candidate.objective<best.objective)best=candidate;
 }
 return best;
}
export const predict=(fit:Fit,x:number)=>fit.floor+fit.amplitude*Math.pow(x/fit.reference,-fit.exponent);

export function quantile(values:number[],p:number):number{
 const sorted=values.slice().sort((a,b)=>a-b),position=(sorted.length-1)*p,i=Math.floor(position),fraction=position-i;
 return sorted[i]+fraction*(sorted[Math.min(i+1,sorted.length-1)]-sorted[i]);
}
