import checkpoint from './checkpoint.json';
const weights=checkpoint.weights as unknown as Record<string, number[]|number[][]>;
const W=(s:string)=>weights[s] as number[][], B=(s:string)=>weights[s] as number[];
const relu=(x:number)=>Math.max(0,x);
function linear(x:number[],name:string){const w=W(name+'.weight'),b=B(name+'.bias');return w.map((row,i)=>row.reduce((sum,v,j)=>sum+v*x[j],b[i]));}
export type Position={board:number[],player:number};
export const legal=(b:number[])=>Array.from({length:7},(_,c)=>c).filter(c=>b[5*7+c]===0);
export function winner(b:number[],p:number){
 for(let r=0;r<6;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[1,0],[0,1],[1,1],[1,-1]]){
  if(Array.from({length:4},(_,i)=>[r+i*dr,c+i*dc]).every(([y,x])=>y>=0&&y<6&&x>=0&&x<7&&b[y*7+x]===p))return true;
 }return false;
}
export function move(pos:Position,c:number):Position{
 const b=pos.board.slice(),r=Array.from({length:6},(_,i)=>i).find(i=>b[i*7+c]===0);
 if(r===undefined)throw Error('Columna llena');b[r*7+c]=pos.player;return {board:b,player:-pos.player};
}
export function terminal(pos:Position):number|null{
 if(winner(pos.board,-pos.player))return -1;
 return legal(pos.board).length===0?0:null;
}
export function infer(pos:Position){
 const b=pos.board,p=pos.player,x=[...b.map(v=>v===p?1:0),...b.map(v=>v===-p?1:0)];
 let h=linear(x,'entry').map(relu);
 for(let i=0;i<2;i++){const a=linear(h,`blocks.${i}.a`).map(relu),t=linear(a,`blocks.${i}.b`);h=h.map((v,j)=>relu(v+t[j]));}
 const logits=linear(h,'policy'),value=Math.tanh(linear(h,'value')[0]),allowed=legal(b);
 const m=Math.max(...allowed.map(i=>logits[i]));const exp=logits.map((v,i)=>allowed.includes(i)?Math.exp(v-m):0),total=exp.reduce((a,v)=>a+v,0);
 return {prior:exp.map(v=>v/total),value};
}
class Node{
 pos:Position;prior:number[];value:number;n:number[];w:number[];children:Record<number,Node>;
 constructor(pos:Position){this.pos=pos;this.n=Array(7).fill(0);this.w=Array(7).fill(0);this.children={};const result=terminal(pos);if(result===null){const f=infer(pos);this.prior=f.prior;this.value=f.value}else{this.prior=Array(7).fill(0);this.value=result}}
}
export function search(pos:Position,sims:number){
 const root=new Node(pos);
 for(let i=0;i<sims;i++){
  let node=root;const path:{node:Node,a:number}[]=[];let v=0;
  while(true){
   const t=terminal(node.pos);if(t!==null){v=t;break}
   const total=node.n.reduce((a,b)=>a+b,0);let best=-Infinity,a=-1;
   for(const c of legal(node.pos.board)){const q=node.n[c]?node.w[c]/node.n[c]:0;const score=q+1.5*node.prior[c]*Math.sqrt(1+total)/(1+node.n[c]);if(score>best){best=score;a=c;}}
   path.push({node,a});
   if(!node.children[a]){node.children[a]=new Node(move(node.pos,a));v=node.children[a].value;break}
   node=node.children[a];
  }
  for(let k=path.length-1;k>=0;k--){v=-v;path[k].node.n[path[k].a]++;path[k].node.w[path[k].a]+=v;}
 }
 const action=root.n.indexOf(Math.max(...root.n));return {action,prior:root.prior,visits:root.n,value:root.value};
}
export function exact(pos:Position){
 const cache=new Map<string,number>();
 function solve(s:Position):number{const t=terminal(s);if(t!==null)return t;
  const key=s.player+':'+s.board.join(',');const old=cache.get(key);if(old!==undefined)return old;
  const result=Math.max(...legal(s.board).map(c=>-solve(move(s,c))));cache.set(key,result);return result;
 }
 return solve(pos);
}
