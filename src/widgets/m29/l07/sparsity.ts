export const n=6, size=n*n;
export function neighbors(id:number):number[]{const x=id%n,y=Math.floor(id/n),out:number[]=[];if(x>0)out.push(id-1);if(x<n-1)out.push(id+1);if(y>0)out.push(id-n);if(y<n-1)out.push(id+n);return out;}
export function ordering(kind:'lex'|'redblack'|'rcm'):number[]{
 const ids=Array.from({length:size},(_,i)=>i);
 if(kind==='lex')return ids;
 if(kind==='redblack')return ids.filter(i=>(i%n+Math.floor(i/n))%2===0).concat(ids.filter(i=>(i%n+Math.floor(i/n))%2===1));
 const visited=new Set<number>(),order:number[]=[];
 while(order.length<size){const seed=ids.filter(i=>!visited.has(i)).sort((a,b)=>neighbors(a).length-neighbors(b).length||a-b)[0];const queue=[seed];visited.add(seed);while(queue.length){const v=queue.shift()!;order.push(v);const next=neighbors(v).filter(i=>!visited.has(i)).sort((a,b)=>neighbors(a).length-neighbors(b).length||a-b);for(const w of next){if(!visited.has(w)){visited.add(w);queue.push(w);}}}}
 return order.reverse();
}
export function pattern(kind:'lex'|'redblack'|'rcm'){
 const order=ordering(kind),inverse=Array(size).fill(0) as number[];order.forEach((old,i)=>inverse[old]=i);
 const edges:[number,number][]=[];for(let i=0;i<size;i++){edges.push([i,i]);for(const old of neighbors(order[i]))edges.push([i,inverse[old]]);}
 const bandwidth=Math.max(...edges.map(([i,j])=>Math.abs(i-j)));
 const graph=Array.from({length:size},()=>new Set<number>());for(const [i,j] of edges)if(i!==j)graph[i].add(j);
 let nnzL=size,fill=0;for(let k=0;k<size;k++){const higher=[...graph[k]].filter(j=>j>k);nnzL+=higher.length;for(let a=0;a<higher.length;a++)for(let b=a+1;b<higher.length;b++){const i=higher[a],j=higher[b];if(!graph[i].has(j)){graph[i].add(j);graph[j].add(i);fill++;}}}
 return {order,inverse,edges,bandwidth,nnzL,fill};
}
