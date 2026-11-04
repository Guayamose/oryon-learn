import data from './rd-data.json';

export const rdData=data;
export type Fit={beta:number[];weights:number[][];bandwidth:number};

// Eliminación con pivoteo para matrices pequeñas; la fila adicional es la identidad.
function inverse(a:number[][]):number[][]{
  const n=a.length,aug=a.map((row,i)=>[...row,...Array.from({length:n},(_,j)=>Number(i===j))]);
  for(let j=0;j<n;j++){
    let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(aug[i][j])>Math.abs(aug[pivot][j]))pivot=i;
    if(Math.abs(aug[pivot][j])<1e-14)throw new Error('Diseño singular');
    [aug[j],aug[pivot]]=[aug[pivot],aug[j]];
    const d=aug[j][j];for(let k=0;k<2*n;k++)aug[j][k]/=d;
    for(let i=0;i<n;i++)if(i!==j){const c=aug[i][j];for(let k=0;k<2*n;k++)aug[i][k]-=c*aug[j][k];}
  }
  return aug.map(row=>row.slice(n));
}

export function sample(jump:number):number[]{
  return data.x.map((x,i)=>.5+.4*x+(x>=0?jump+data.curvature*x*x:0)+data.sample_noise[i]);
}
export function fitSide(y:number[],h:number,degree:number,side:-1|1,global=false):Fit{
  const b=global?1:h, p=degree+1;
  const design=data.x.map(x=>Array.from({length:p},(_,j)=>(x/b)**j));
  const w=data.x.map(x=>(side===1?x>=0:x<0)&&Math.abs(x)<b?(global?1:1-Math.abs(x/b)):0);
  const gram=Array.from({length:p},(_,j)=>Array.from({length:p},(_,k)=>design.reduce((s,row,i)=>s+w[i]*row[j]*row[k],0)));
  const inv=inverse(gram);
  const weights=inv.map(row=>design.map((basis,i)=>w[i]*row.reduce((s,v,j)=>s+v*basis[j],0)));
  return {beta:weights.map(row=>row.reduce((s,v,i)=>s+v*y[i],0)),weights,bandwidth:b};
}
export function modelAt(fit:Fit,x:number):number{return fit.beta.reduce((s,v,j)=>s+v*(x/fit.bandwidth)**j,0);}

export function localJump(jump:number,h:number,degree:number,global=false){
  const y=sample(jump),left=fitSide(y,h,degree,-1,global),right=fitSide(y,h,degree,1,global);
  const conventional=right.weights[0].map((v,i)=>v-left.weights[0][i]);
  const raw=right.beta[0]-left.beta[0],se=data.sigma*Math.sqrt(conventional.reduce((s,w)=>s+w*w,0));
  if(degree!==1||global)return {y,left,right,raw,se,corrected:null,correctedSE:null,weights:conventional,correctedWeights:null};
  const pilotLeft=fitSide(y,1,2,-1),pilotRight=fitSide(y,1,2,1);
  const leftMoment=left.weights[0].reduce((s,w,i)=>s+w*data.x[i]**2,0);
  const rightMoment=right.weights[0].reduce((s,w,i)=>s+w*data.x[i]**2,0);
  const correctedWeights=conventional.map((v,i)=>v-rightMoment*pilotRight.weights[2][i]+leftMoment*pilotLeft.weights[2][i]);
  const corrected=correctedWeights.reduce((s,w,i)=>s+w*y[i],0),correctedSE=data.sigma*Math.sqrt(correctedWeights.reduce((s,w)=>s+w*w,0));
  return {y,left,right,raw,se,corrected,correctedSE,weights:conventional,correctedWeights};
}
