export const SIZE=4, STATES=SIZE*SIZE, ACTIONS=4, STEP_REWARD=-.04;
export type Kind='normal'|'wall'|'trap'|'goal';
export type PolicyMode='drawn'|'uniform';
type Outcome={next:number;prob:number;reward:number};
const DIRECTIONS:readonly [number,number][]=[[0,-1],[1,0],[0,1],[-1,0]];

export function transitions(state:number,action:number,kinds:Kind[],slip:number):Outcome[]{
 if(!Number.isInteger(state)||state<0||state>=STATES||!Number.isInteger(action)||action<0||action>=ACTIONS||kinds.length!==STATES||!Number.isFinite(slip)||slip<0||slip>1)throw new Error('Transición inválida');
 if(kinds[state]!=='normal')return [{next:state,prob:1,reward:0}];
 return [[action,1-slip],[(action+1)%4,slip/2],[(action+3)%4,slip/2]].map(([direction,prob])=>{
  const [dx,dy]=DIRECTIONS[direction],x=state%SIZE,y=Math.floor(state/SIZE),nx=x+dx,ny=y+dy;
  const candidate=nx<0||nx>=SIZE||ny<0||ny>=SIZE?state:ny*SIZE+nx;
  const next=kinds[candidate]==='wall'?state:candidate;
  const reward=kinds[next]==='goal'?1:kinds[next]==='trap'?-1:STEP_REWARD;
  return {next,prob,reward};
 });
}

// Eliminación de Gauss con pivoteo parcial para (I − γPπ)V = rπ.
function solve(matrix:number[][],rhs:number[]){
 const n=rhs.length,a=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let col=0;col<n;col++){
  let pivot=col;for(let row=col+1;row<n;row++)if(Math.abs(a[row][col])>Math.abs(a[pivot][col]))pivot=row;
  if(Math.abs(a[pivot][col])<1e-12)throw new Error('Sistema singular');
  [a[col],a[pivot]]=[a[pivot],a[col]];
  const divisor=a[col][col];for(let j=col;j<=n;j++)a[col][j]/=divisor;
  for(let row=0;row<n;row++){if(row===col)continue;const factor=a[row][col];for(let j=col;j<=n;j++)a[row][j]-=factor*a[col][j];}
 }
 return a.map(row=>row[n]);
}
export function evaluate(kinds:Kind[],policy:number[],mode:PolicyMode,slip:number,gamma:number){
 if(kinds.length!==STATES||policy.length!==STATES||kinds.some(k=>!['normal','wall','trap','goal'].includes(k))||policy.some(a=>!Number.isInteger(a)||a<0||a>=ACTIONS)||!['drawn','uniform'].includes(mode)||!Number.isFinite(gamma)||gamma<0||gamma>=1)throw new Error('MDP o política inválidos');
 const p=Array.from({length:STATES},()=>Array(STATES).fill(0) as number[]),r=Array(STATES).fill(0) as number[];
 for(let s=0;s<STATES;s++)for(let a=0;a<ACTIONS;a++){
  const pi=mode==='uniform'?.25:(policy[s]===a?1:0);
  for(const o of transitions(s,a,kinds,slip)){p[s][o.next]+=pi*o.prob;r[s]+=pi*o.prob*o.reward;}
 }
 const matrix=p.map((row,s)=>row.map((prob,j)=>(s===j?1:0)-gamma*prob));
 const values=solve(matrix,r);
 const q=Array.from({length:STATES},(_,s)=>Array.from({length:ACTIONS},(_,a)=>transitions(s,a,kinds,slip).reduce((sum,o)=>sum+o.prob*(o.reward+gamma*values[o.next]),0)));
 const residual=Math.max(...values.map((v,s)=>Math.abs(v-r[s]-gamma*p[s].reduce((sum,prob,j)=>sum+prob*values[j],0))));
 return {p,r,values,q,residual};
}
