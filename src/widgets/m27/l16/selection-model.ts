import { rng } from '@/widgets/kit';

export type Sample={x:number[][];d:number[];y:number[]};
export type Result={single:number;double:number;simpleSelected:boolean;outcomeSelected:boolean;treatmentSelected:boolean;converged:boolean};
export function generateSample(n:number,random:ReturnType<typeof rng>):Sample {
  const x:number[][]=[],d:number[]=[],y:number[]=[];
  for(let i=0;i<n;i++){
    const row=Array.from({length:20},()=>random.normal());
    const t=1.2*row[0]+random.normal();
    x.push(row);d.push(t);y.push(t+.35*row[0]+random.normal());
  }
  return {x,d,y};
}

/** Lasso con pérdida ||y−Xβ||²/(2n)+λ||β||₁, por descenso de coordenadas. */
function lasso(gram:number[][],cross:number[],lambda:number) {
  const p=cross.length,b=Array(p).fill(0),r=[...cross];
  let converged=false;
  for(let iteration=0;iteration<1500;iteration++){
    let maxChange=0;
    for(let j=0;j<p;j++){
      const value=r[j]+gram[j][j]*b[j],next=Math.sign(value)*Math.max(Math.abs(value)-lambda,0)/gram[j][j];
      const delta=next-b[j];if(delta!==0){b[j]=next;maxChange=Math.max(maxChange,Math.abs(delta));for(let k=0;k<p;k++)r[k]-=gram[k][j]*delta;}
    }
    if(maxChange<1e-9){converged=true;break;}
  }
  return {mask:b.map(v=>Math.abs(v)>1e-8),converged};
}
function solve(A:number[][],b:number[]) {
  const size=b.length,m=A.map((row,i)=>[...row,b[i]]);
  for(let j=0;j<size;j++){
    let pivot=j;for(let i=j+1;i<size;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
    [m[j],m[pivot]]=[m[pivot],m[j]];
    if(Math.abs(m[j][j])<1e-12)return null;
    const diag=m[j][j];for(let k=j;k<=size;k++)m[j][k]/=diag;
    for(let i=0;i<size;i++)if(i!==j){const c=m[i][j];for(let k=j;k<=size;k++)m[i][k]-=c*m[j][k];}
  }
  return m.map(row=>row[size]);
}
/** Centramos y usamos covarianzas muestrales; no penalizamos intercepto ni D. */
export function estimateSample(data:Sample,lambda:number):Result|null {
  const {x,d,y}=data,n=y.length,p=x[0].length,sx=Array(p).fill(0),sxx=Array.from({length:p},()=>Array(p).fill(0)),sdx=Array(p).fill(0),syx=Array(p).fill(0);
  let sd=0,sy=0,sdd=0,sdy=0;
  for(let i=0;i<n;i++){
    const row=x[i],di=d[i],yi=y[i];sd+=di;sy+=yi;sdd+=di*di;sdy+=di*yi;
    for(let j=0;j<p;j++){const z=row[j];sx[j]+=z;sdx[j]+=z*di;syx[j]+=z*yi;for(let k=0;k<=j;k++)sxx[j][k]+=z*row[k];}
  }
  const dd=sdd/n-(sd/n)**2,dy=sdy/n-sd*sy/n**2;
  const xd=sx.map((v,j)=>sdx[j]/n-v*sd/n**2),xy=sx.map((v,j)=>syx[j]/n-v*sy/n**2);
  const xx=sxx.map((row,j)=>row.map((_,k)=>(j>=k?sxx[j][k]:sxx[k][j])/n-sx[j]*sx[k]/n**2));
  const partial=xx.map((row,j)=>row.map((v,k)=>v-xd[j]*xd[k]/dd));
  const simple=lasso(partial,xy.map((v,j)=>v-xd[j]*dy/dd),lambda);
  const outcome=lasso(xx,xy,lambda),treatment=lasso(xx,xd,lambda);
  const union=outcome.mask.map((v,j)=>v||treatment.mask[j]);
  function ols(mask:boolean[]) {
    const indices=mask.flatMap((v,j)=>v?[j]:[]);
    if(!indices.length)return dy/dd;
    const gram=indices.map(j=>indices.map(k=>xx[j][k])),px=indices.map(j=>xd[j]);
    const invd=solve(gram,px),invy=solve(gram,indices.map(j=>xy[j]));
    if(!invd||!invy)return NaN;
    const denominator=dd-px.reduce((s,v,j)=>s+v*invd[j],0);
    return Math.abs(denominator)>1e-12?(dy-px.reduce((s,v,j)=>s+v*invy[j],0))/denominator:NaN;
  }
  const first=ols(simple.mask),second=ols(union);
  if(!Number.isFinite(first)||!Number.isFinite(second))return null;
  return {single:first,double:second,simpleSelected:simple.mask[0],outcomeSelected:outcome.mask[0],treatmentSelected:treatment.mask[0],converged:simple.converged&&outcome.converged&&treatment.converged};
}
export function simulateSelection(n:number,lambda:number,repetitions=120){
  const random=rng(16016),results:Result[]=[];let discarded=0;
  for(let k=0;k<repetitions;k++){const result=estimateSample(generateSample(n,random),lambda);if(result&&result.converged)results.push(result);else discarded++;}
  return {results,discarded};
}
