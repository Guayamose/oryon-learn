import { rng } from '@/widgets/kit';
export type V=[number,number];
export const dist=(a:V,b:V)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
const random=rng(2020);
export const points:V[]=Array.from({length:90},()=>[random.uniform()*5-2.5,random.uniform()*5-2.5]);
export type Layer=number[][];
export type Index={layers:Layer[],levels:number[],entry:number};
export function search(q:V,entry:number,graph:Layer,ef:number,allowed?:(i:number)=>boolean){
  const visited=new Set([entry]),queue=[entry],best:number[]=allowed && !allowed(entry)?[]:[entry], order:number[]=[],states:{node:number,queue:number[],best:number[],visited:number[]}[]=[];
  const by=(a:number,b:number)=>dist(q,points[a])-dist(q,points[b])||a-b;
  while(queue.length){
    queue.sort(by);const i=queue.shift()!;
    if(best.length>=ef && dist(q,points[i])>dist(q,points[best[best.length-1]]))break;
    order.push(i);
    for(const j of graph[i]??[]){
      if(visited.has(j))continue;
      visited.add(j);
      if(best.length<ef||by(j,best[best.length-1])<0){
        queue.push(j);
        if(!allowed||allowed(j)){best.push(j);best.sort(by);if(best.length>ef)best.pop();}
      }
    }
    states.push({node:i,queue:[...queue].sort(by),best:[...best],visited:[...visited]});
  }
  return {best,visited:[...visited],order,states};
}
function diverse(i:number,candidates:number[],limit:number,alpha=1){
  const sorted=[...new Set(candidates)].sort((a,b)=>dist(points[i],points[a])-dist(points[i],points[b])||a-b),out:number[]=[];
  for(const j of sorted){if(out.every(k=>alpha*alpha*dist(points[j],points[k])>=dist(points[i],points[j]))){out.push(j);if(out.length>=limit)break;}}
  return out;
}
export function build(M:number):Index{
  const rand=rng(300+M),layers:Layer[]=[],levels:number[]=[];
  let entry=0,max=-1;
  for(let i=0;i<points.length;i++){
    const level=Math.floor(-Math.log(Math.max(rand.uniform(),1e-12))/Math.log(M));
    levels.push(level);
    while(layers.length<=level)layers.push(Array.from({length:points.length},()=>[]));
    if(i===0){entry=0;max=level;continue;}
    let ep=entry;
    for(let l=max;l>level;l--)ep=search(points[i],ep,layers[l],1).best[0];
    for(let l=Math.min(level,max);l>=0;l--){
      const result=search(points[i],ep,layers[l],Math.max(16,M*3));
      const limit=l===0?2*M:M,neighbors=diverse(i,result.best,limit);
      layers[l][i]=neighbors;
      for(const j of neighbors){layers[l][j].push(i);if(layers[l][j].length>limit)layers[l][j]=diverse(j,layers[l][j],limit);}
      if(result.best.length)ep=result.best[0];
    }
    if(level>max){entry=i;max=level;}
  }
  return {layers,levels,entry};
}
export function query(index:Index,q:V,ef:number){
  let ep=index.entry,visited:number[]=[],path:number[]=[];
  for(let l=index.layers.length-1;l>0;l--){
    const r=search(q,ep,index.layers[l],1);ep=r.best[0];visited.push(...r.visited);path.push(ep);
  }
  const base=search(q,ep,index.layers[0],ef);
  return {ep,path,base,count:visited.length+base.visited.length};
}
export function knnGraph(k:number,rule:'knn'|'diverse'|'alpha',alpha=1.2):Layer{
  return points.map((p,i)=>{
    const ids=points.map((_,j)=>j).filter(j=>j!==i).sort((a,b)=>dist(p,points[a])-dist(p,points[b])||a-b);
    return rule==='knn'?ids.slice(0,k):diverse(i,ids.slice(0,Math.min(30,ids.length)),k,rule==='alpha'?alpha:1);
  });
}
