export type Edge = [string,string];
export type Admg = { id:string; name:string; nodes:string[]; directed:Edge[]; bidirected:Edge[] };
export const examples:Admg[]=[
  {id:'chain',name:'Cadena sin confusión',nodes:['X','M','Y'],directed:[['X','M'],['M','Y']],bidirected:[]},
  {id:'frontdoor',name:'Frontdoor con confusión latente',nodes:['X','M','Y'],directed:[['X','M'],['M','Y']],bidirected:[['X','Y']]},
  {id:'conf',name:'Confusor observado',nodes:['C','X','Y'],directed:[['C','X'],['C','Y'],['X','Y']],bidirected:[]},
  {id:'bow',name:'Bow: efecto y confusión',nodes:['X','Y'],directed:[['X','Y']],bidirected:[['X','Y']]},
];
export function expand(g:Admg):{nodes:string[];edges:Edge[]} {
  return {nodes:[...g.nodes,...g.bidirected.map((_,i)=>`U${i+1}`)],edges:[...g.directed,...g.bidirected.flatMap(([a,b],i):Edge[]=>[[`U${i+1}`,a],[`U${i+1}`,b]])]};
}
export function mutilate(edges:Edge[],bar:string[],under:string[]) {return edges.filter(([a,b])=>!bar.includes(b)&&!under.includes(a));}
export function ancestors(nodes:string[],edges:Edge[]):Set<string>{
  const out=new Set(nodes),todo=[...nodes];
  while(todo.length){const b=todo.pop()!;for(const [a,v] of edges)if(v===b&&!out.has(a)){out.add(a);todo.push(a);}}
  return out;
}
export function activePath(nodes:string[],edges:Edge[],start:string,end:string,conditioned:string[]):string[]|null {
  const edge=(a:string,b:string)=>edges.some(([u,v])=>u===a&&v===b), anc=ancestors(conditioned,edges), seen=new Set(conditioned);
  const visit=(path:string[]):string[]|null=>{
    const last=path[path.length-1];if(last===end)return path;
    for(const next of nodes){
      if(path.includes(next)||!(edge(last,next)||edge(next,last)))continue;
      if(path.length>1){const prev=path[path.length-2],collider=edge(prev,last)&&edge(next,last);if(collider?!anc.has(last):seen.has(last))continue;}
      const found=visit([...path,next]);if(found)return found;
    }
    return null;
  };
  return visit([start]);
}
export function districts(nodes:string[],bidirected:Edge[]):string[][] {
  const remaining=new Set(nodes),out:string[][]=[];
  while(remaining.size){const first=remaining.values().next().value as string,group=[first];remaining.delete(first);
    for(let i=0;i<group.length;i++)for(const [a,b] of bidirected){const next=a===group[i]?b:b===group[i]?a:null;if(next&&remaining.has(next)){remaining.delete(next);group.push(next);}}
    out.push(nodes.filter(n=>group.includes(n)));
  }
  return out;
}
