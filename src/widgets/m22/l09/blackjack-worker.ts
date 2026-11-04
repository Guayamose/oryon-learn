import {rng} from '@/widgets/kit/math';

type Mode='prediction'|'control';
type Generator=ReturnType<typeof rng>;
type Hand={sum:number;usable:boolean};
type Request={mode:Mode;episodes:number;seed:number};
type Visit={state:number;action:number};
const SIZE=200;
const card=(random:Generator)=>Math.min(10,random.int(1,13));
function add(hand:Hand,value:number):Hand{
 let sum=hand.sum,usable=hand.usable;
 if(value===1&&sum+11<=21){sum+=11;usable=true;}else sum+=value;
 if(sum>21&&usable){sum-=10;usable=false;}
 return {sum,usable};
}
function makeHand(a:number,b:number):Hand{return add(add({sum:0,usable:false},a),b);}
const index=(sum:number,dealer:number,usable:boolean)=>(usable?100:0)+(sum-12)*10+dealer-1;
function dealerResult(random:Generator,show:number,hidden:number,player:number):number{
 let dealer=makeHand(show,hidden);
 while(dealer.sum<17)dealer=add(dealer,card(random));
 return dealer.sum>21||player>dealer.sum?1:player===dealer.sum?0:-1;
}
function predictionEpisode(random:Generator):{states:number[];reward:number}{
 const p1=card(random),p2=card(random),show=card(random),hidden=card(random);
 let player=makeHand(p1,p2);
 if(player.sum===21){const dealer=makeHand(show,hidden);return {states:[],reward:dealer.sum===21?0:1};}
 while(player.sum<12)player=add(player,card(random));
 const states:number[]=[];
 while(true){
  states.push(index(player.sum,show,player.usable));
  if(player.sum>=20)return {states,reward:dealerResult(random,show,hidden,player.sum)};
  player=add(player,card(random));if(player.sum>21)return {states,reward:-1};
 }
}
function controlEpisode(random:Generator,policy:Int8Array):{visits:Visit[];reward:number}{
 const sum=random.int(12,21),show=random.int(1,10),usable=random.int(0,1)===1,hidden=card(random);
 let player:Hand={sum,usable},action=random.int(0,1);const visits:Visit[]=[];
 while(true){
  const state=index(player.sum,show,player.usable);visits.push({state,action});
  if(action===0)return {visits,reward:dealerResult(random,show,hidden,player.sum)};
  player=add(player,card(random));if(player.sum>21)return {visits,reward:-1};
  action=policy[index(player.sum,show,player.usable)];
 }
}

self.onmessage=(event:MessageEvent<Request>)=>{
 const {mode,episodes,seed}=event.data,random=rng(seed),counts=new Uint32Array(SIZE),sum=new Float64Array(SIZE);
 const actionCounts=new Uint32Array(SIZE*2),q=new Float64Array(SIZE*2),policy=new Int8Array(SIZE);
 for(let state=0;state<SIZE;state++)policy[state]=(Math.floor((state%100)/10)+12)>=20?0:1;
 let done=0;
 function snapshot(){
  const values:(number|null)[]=Array(SIZE).fill(null),visits:number[]=Array(SIZE).fill(0),actions:(number|null)[]=Array(SIZE).fill(null);
  for(let i=0;i<SIZE;i++){
   if(mode==='prediction'){visits[i]=counts[i];if(counts[i])values[i]=sum[i]/counts[i];}
   else {const n0=actionCounts[2*i],n1=actionCounts[2*i+1];visits[i]=n0+n1;if(n0&&n1){actions[i]=policy[i];values[i]=q[2*i+policy[i]];}}
  }
  self.postMessage({mode,episodes,seed,done,values,visits,actions,actionCounts:Array.from(actionCounts),complete:done===episodes});
 }
 function batch(){
  const end=Math.min(episodes,done+2500);
  for(;done<end;done++){
   if(mode==='prediction'){
    const episode=predictionEpisode(random),seen=new Set<number>();
    for(const state of episode.states)if(!seen.has(state)){seen.add(state);counts[state]++;sum[state]+=episode.reward;}
   }else{
    const episode=controlEpisode(random,policy),seen=new Set<number>();
    for(const {state,action} of episode.visits){const pair=state*2+action;if(seen.has(pair))continue;seen.add(pair);actionCounts[pair]++;q[pair]+=(episode.reward-q[pair])/actionCounts[pair];}
    for(const {state} of episode.visits){const current=policy[state],alternative=1-current;if(q[state*2+alternative]>q[state*2+current])policy[state]=alternative;}
   }
  }
  snapshot();if(done<episodes)setTimeout(batch,0);
 }
 batch();
};
