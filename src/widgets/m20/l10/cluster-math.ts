export type GraphNode={id:string;source:string;tokens:number|null;signature:number[]|null};
// [índice A, índice B, Jaccard exacto, número de bandas coincidentes]
export type Pair=[number,number,number,number];
export type GraphData={nodes:GraphNode[];pairs:Pair[];bands:number;rows:number;description:string};

export function explicitGraph():GraphData{
 const sets=[[1,2,3,4],[1,2,3,4,5],[2,3,4,5,6]];
 const hash=(i:number,x:number)=>((1+(i*31+13)%100)*x+(i*47+11)%101)%101;
 const signatures=sets.map(s=>Array.from({length:16},(_,i)=>Math.min(...s.map(x=>hash(i,x)))));
 const pairs:Pair[]=[];
 for(let i=0;i<sets.length;i++)for(let j=i+1;j<sets.length;j++){
  const a=new Set(sets[i]),b=new Set(sets[j]);
  const intersection=[...a].filter(x=>b.has(x)).length,union=new Set([...a,...b]).size;
  let collisions=0;
  for(let band=0;band<8;band++)if(signatures[i][2*band]===signatures[j][2*band]&&signatures[i][2*band+1]===signatures[j][2*band+1])collisions++;
  pairs.push([i,j,intersection/union,collisions]);
 }
 return {nodes:sets.map((_,i)=>({id:['A','B','C'][i],source:'conjunto explícito',tokens:null,signature:signatures[i]})),pairs,bands:8,rows:2,description:'Tres conjuntos explícitos'};
}

export function analyze(graph:GraphData,threshold:number){
 const parent=graph.nodes.map((_,i)=>i),valid=graph.nodes.map((n,i)=>n.signature===null?-1:i).filter(i=>i>=0);
 const find=(i:number):number=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i};
 const union=(a:number,b:number)=>{const x=find(a),y=find(b);if(x!==y)parent[y]=x};
 let candidates=0,tp=0,fp=0,fn=0;
 for(const [a,b,j,collisions] of graph.pairs){const proposed=collisions>0,positive=j>=threshold;if(proposed)candidates++;if(proposed&&positive){tp++;union(a,b)}else if(proposed)fp++;else if(positive)fn++;}
 const components=new Map<number,number[]>();
 for(const i of valid){const root=find(i);if(!components.has(root))components.set(root,[]);components.get(root)!.push(i)}
 let witness:Pair|null=null;
 for(const pair of graph.pairs){const [a,b,j]=pair;if(j<threshold&&find(a)===find(b)){witness=pair;break}}
 return {candidates,tp,fp,fn,components:[...components.values()],witness};
}
