import { rng } from '@/widgets/kit';

export const LEVERAGE_R = .02;
export const LEVERAGE_YEARS = 3;
export const LEVERAGE_STEPS = 24;
export const LEVERAGE_PATHS = 80;
export const LEVERAGE_SEED = 280201;

/** GBM de cartera reajustada continuamente: tasa de crecimiento logarítmico. */
export const leverageGrowth = (allocation:number,mu:number,sigma:number) =>
  LEVERAGE_R+allocation*(mu-LEVERAGE_R)-.5*allocation*allocation*sigma*sigma;

export const leverageKelly = (mu:number,sigma:number) => (mu-LEVERAGE_R)/(sigma*sigma);

/** Raíz positiva de g(L) cuando r>0 y σ>0. */
export const leverageZero = (mu:number,sigma:number) => {
  const excess=mu-LEVERAGE_R;
  return (excess+Math.sqrt(excess*excess+2*sigma*sigma*LEVERAGE_R))/(sigma*sigma);
};

export function leverageBrownian(seed=LEVERAGE_SEED):number[][] {
  const random=rng(seed), dt=1/LEVERAGE_STEPS;
  return Array.from({length:LEVERAGE_PATHS},()=>{
    const path=[0];
    for(let i=1;i<=LEVERAGE_YEARS*LEVERAGE_STEPS;i++) path.push(path[i-1]+Math.sqrt(dt)*random.normal());
    return path;
  });
}

export const leverageLogWealth = (t:number,brownian:number,allocation:number,mu:number,sigma:number) =>
  leverageGrowth(allocation,mu,sigma)*t+allocation*sigma*brownian;
