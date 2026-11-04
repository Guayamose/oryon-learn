import data from './panel-data.json';

export const panel=data;
export type Estimator='did'|'sc'|'sdid';
export function placeboSelection(k:number){
  const treated=data.placebos[0];
  const retained=data.placebos.slice(1).filter(p=>p.pre<=k*treated.pre);
  const rank=1+retained.filter(p=>p.ratio>=treated.ratio).length;
  return {treated,retained,rank,total:1+retained.length,fraction:rank/(1+retained.length)};
}
export function sdidView(method:Estimator){
  const {y,pre_periods:T0,periods:T}=data,post=T-T0,n=y.length-1;
  const w=method==='did'?Array.from({length:n},()=>1/n):method==='sc'?data.sdid.sc_weights:data.sdid.unit_weights;
  const lambda=method==='sdid'?data.sdid.time_weights:Array.from({length:T0},()=>1/T0);
  const unadjusted=Array.from({length:T},(_,t)=>w.reduce((s,weight,i)=>s+weight*y[i+1][t],0));
  const preGap=method==='sc'?0:lambda.reduce((s,weight,t)=>s+weight*(y[0][t]-unadjusted[t]),0);
  const synthetic=unadjusted.map(v=>v+preGap),estimate=y[0].slice(T0).reduce((s,v,i)=>s+v-synthetic[T0+i],0)/post;
  const unit=[1,...w.map(v=>-v)],time=[...lambda.map(v=>method==='sc'?0:-v),...Array.from({length:post},()=>1/post)];
  const signed=unit.map(u=>time.map(v=>u*v));
  return {w,lambda,synthetic,estimate,signed,preGap};
}
