export const GAMMA=.9,SLIP=.1;
const DIRECTIONS:readonly [number,number][]=[[0,-1],[1,0],[0,1],[-1,0]];
export type Candidate={actions:[number,number];occupancy:[number,number];reward:number;cost:number};
export type Optimum={reward:number;cost:number;first:Candidate;second:Candidate;weight:number;lambda:number;mix:boolean;occupancy:[number,number]};

function outcomes(s:number,action:number){
 return [[action,1-SLIP],[(action+1)%4,SLIP/2],[(action+3)%4,SLIP/2]].map(([dir,probability])=>{
  const [dx,dy]=DIRECTIONS[dir],x=s%2+dx,y=Math.floor(s/2)+dy,next=x<0||x>=2||y<0||y>=2?s:y*2+x;
  const reward=next===2?.6:next===3?1:-.02,cost=next===1?.2:next===3?1:0;
  return {next,probability,reward,cost};
 });
}
export function candidate(actions:[number,number]):Candidate{
 const P=[[0,0],[0,0]],r=[0,0],c=[0,0];
 for(let s=0;s<2;s++)for(const o of outcomes(s,actions[s])){if(o.next<2)P[s][o.next]+=o.probability;r[s]+=o.probability*o.reward;c[s]+=o.probability*o.cost;}
 // Ocupaciones no normalizadas de los dos estados no terminales: (I−γPᵀ)d=ν.
 const a=1-GAMMA*P[0][0],b=-GAMMA*P[1][0],c0=-GAMMA*P[0][1],d=1-GAMMA*P[1][1],det=a*d-b*c0;
 const occupancy:[number,number]=[d/det,-c0/det];
 return {actions,occupancy,reward:occupancy[0]*r[0]+occupancy[1]*r[1],cost:occupancy[0]*c[0]+occupancy[1]*c[1]};
}
export function allCandidates(){return Array.from({length:16},(_,i)=>candidate([Math.floor(i/4),i%4]));}
export function optimum(candidates:Candidate[],budget:number):Optimum|null{
 let best:Optimum|null=null;
 const consider=(first:Candidate,second:Candidate,weight:number)=>{
  const reward=(1-weight)*first.reward+weight*second.reward,cost=(1-weight)*first.cost+weight*second.cost;
  if(cost>budget+1e-10||best&&reward<=best.reward+1e-12)return;
  const occupancy:[number,number]=[(1-weight)*first.occupancy[0]+weight*second.occupancy[0],(1-weight)*first.occupancy[1]+weight*second.occupancy[1]];
  best={reward,cost,first,second,weight,occupancy,mix:weight>1e-9&&weight<1-1e-9,lambda:weight>1e-9&&weight<1-1e-9?(second.reward-first.reward)/(second.cost-first.cost):0};
 };
 for(const p of candidates)if(p.cost<=budget+1e-10)consider(p,p,0);
 for(const p of candidates)for(const q of candidates){if(p.cost<budget&&q.cost>budget&&q.cost-p.cost>1e-12)consider(p,q,(budget-p.cost)/(q.cost-p.cost));}
 return best;
}
export function frontier(candidates:Candidate[]){
 const sorted=[...candidates].sort((a,b)=>a.cost-b.cost||b.reward-a.reward),nonDominated:Candidate[]=[];
 for(const p of sorted)if(!nonDominated.length||p.reward>nonDominated[nonDominated.length-1].reward+1e-10)nonDominated.push(p);
 const hull:Candidate[]=[];
 for(const p of nonDominated){
  while(hull.length>=2){const a=hull[hull.length-2],b=hull[hull.length-1],left=(b.reward-a.reward)*(p.cost-b.cost),right=(p.reward-b.reward)*(b.cost-a.cost);if(left>right+1e-12)break;hull.pop();}
  hull.push(p);
 }
 return hull;
}
