import { rng } from '@/widgets/kit';

export const DRAW_MU=.08, DRAW_R=.02, DRAW_SIGMA=.2;
export const DRAW_DAYS=252, DRAW_YEARS=5, DRAW_N=160, DRAW_SEED=280202;
export type DrawSnapshot = {wealth:number;peak:number;drawdown:number;maximum:number;age:number;longest:number;open:boolean};

/** GBM positivo de la misma ley para todos los horizontes. */
export function drawdownPaths(seed=DRAW_SEED):number[][] {
  const random=rng(seed),dt=1/DRAW_DAYS;
  return Array.from({length:DRAW_N},()=>{
    const path=[1]; let logWealth=0;
    for(let t=1;t<=DRAW_YEARS*DRAW_DAYS;t++) {
      logWealth+=(DRAW_MU-.5*DRAW_SIGMA**2)*dt+DRAW_SIGMA*Math.sqrt(dt)*random.normal();
      path.push(Math.exp(logWealth));
    }
    return path;
  });
}

/** Duraciones como períodos consecutivos estrictamente por debajo del máximo. */
export function drawdownSnapshots(path:number[]):DrawSnapshot[] {
  let peak=path[0],peakIndex=0,maximum=0,longest=0,open=false;
  return path.map((wealth,i)=>{
    if(i>0 && wealth>=peak) {
      peak=wealth;peakIndex=i;open=false;
    } else if(wealth<peak) {
      open=true;
      longest=Math.max(longest,i-peakIndex);
    }
    const drawdown=1-wealth/peak;
    maximum=Math.max(maximum,drawdown);
    return {wealth,peak,drawdown,maximum,age:open?i-peakIndex:0,longest,open};
  });
}

/** Cada trayectoria más larga contiene exactamente el prefijo de las más cortas. */
export function drawdownHorizonMeans(paths:number[][],horizons:number[]=[1,3,5]) {
  const values=horizons.map(()=>[] as number[]);
  for(const path of paths) {
    let peak=path[0],maximum=0;
    for(let i=1;i<path.length;i++) {
      peak=Math.max(peak,path[i]);
      maximum=Math.max(maximum,1-path[i]/peak);
      horizons.forEach((h,j)=>{if(i===h*DRAW_DAYS) values[j].push(maximum);});
    }
  }
  return values.map((x,i)=>{
    const mean=x.reduce((a,b)=>a+b,0)/x.length;
    const variance=x.reduce((a,b)=>a+(b-mean)**2,0)/(x.length-1);
    return {horizon:horizons[i],mean,se:Math.sqrt(variance/x.length)};
  });
}
