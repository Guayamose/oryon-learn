import {rng} from '@/widgets/kit';

export const MEANS=[.35,.45,.52,.60,.65];
export const HORIZON=100;
export const SEED=220201;
export type Table={means:number[];rewards:number[][];seed:number};
export type Snapshot={step:number;counts:number[];means:number[];totalReward:number;pathRegret:number;lastArm:number|null;lastReward:number|null};

export function bernoulliTable(means:number[],horizon:number,seed:number):Table{
 if(!Number.isInteger(horizon)||horizon<1||means.length<2||means.some(p=>!Number.isFinite(p)||p<0||p>1))throw new Error('Entorno inválido');
 const rewards=means.map((p,i)=>{const stream=rng((seed+1009*(i+1))>>>0);return Array.from({length:horizon},()=>stream.uniform()<p?1:0)});
 return {means:[...means],rewards,seed};
}

export function initial(arms:number):Snapshot{return {step:0,counts:Array(arms).fill(0),means:Array(arms).fill(0),totalReward:0,pathRegret:0,lastArm:null,lastReward:null}}
export function pull(table:Table,state:Snapshot,arm:number):Snapshot{
 if(!Number.isInteger(arm)||arm<0||arm>=table.means.length||state.counts[arm]>=table.rewards[arm].length)throw new Error('Tirada inválida');
 const n=state.counts[arm]+1,reward=table.rewards[arm][n-1];const counts=[...state.counts],means=[...state.means];
 counts[arm]=n;means[arm]+=(reward-means[arm])/n;
 return {step:state.step+1,counts,means,totalReward:state.totalReward+reward,
         pathRegret:state.pathRegret+Math.max(...table.means)-table.means[arm],lastArm:arm,lastReward:reward};
}
export function ucbScores(state:Snapshot):(number|null)[]{
 return state.means.map((mean,i)=>state.counts[i]===0?null:mean+Math.sqrt(2*Math.log(state.step+1)/state.counts[i]));
}
export function chooseUcb(state:Snapshot):number{
 const unplayed=state.counts.findIndex(n=>n===0);if(unplayed>=0)return unplayed;
 const scores=ucbScores(state) as number[];return scores.indexOf(Math.max(...scores));
}
export function runAgent(table:Table,method:'ucb'|'epsilon',epsilon=.1):Snapshot[]{
 if(epsilon<0||epsilon>1||!Number.isFinite(epsilon))throw new Error('Epsilon inválido');
 const random=rng((table.seed+7919)>>>0);const history=[initial(table.means.length)];
 const horizon=table.rewards[0].length;
 for(let i=0;i<horizon;i++){
  const state=history[history.length-1];let arm:number;
  if(method==='ucb')arm=chooseUcb(state);
  else arm=random.uniform()<epsilon?random.int(0,table.means.length-1):state.means.indexOf(Math.max(...state.means));
  history.push(pull(table,state,arm));
 }
 return history;
}
