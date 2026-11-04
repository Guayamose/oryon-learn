// BPE didáctico por bytes sobre fragmentos fijos; no son los pesos de GPT-2 ni cl100k.
export const CORPUS=[' Hello',' world',' the',' cat',' dog',' cat',' dog',' can',' can',' can',"'t",'123','123','456',' code',' code',' texto',' texto',' de',' de',' de','ción','ción','ción','ción','!', '.', '\n'];
type Pair=[number,number];
function replace(ids:number[],pair:Pair,id:number){const out:number[]=[];for(let i=0;i<ids.length;i++){if(i+1<ids.length&&ids[i]===pair[0]&&ids[i+1]===pair[1]){out.push(id);i++;}else out.push(ids[i]);}return out;}
export function trainToy(){
 const encoder=new TextEncoder();let fragments=CORPUS.map(s=>Array.from(encoder.encode(s)));const merges:Pair[]=[];
 for(let step=0;step<64;step++){
  const counts=new Map<string,number>();for(const f of fragments)for(let i=0;i+1<f.length;i++){const key=`${f[i]},${f[i+1]}`;counts.set(key,(counts.get(key)??0)+1);}
  const best=[...counts].map(([key,count])=>({pair:key.split(',').map(Number) as Pair,count})).sort((a,b)=>b.count-a.count||a.pair[0]-b.pair[0]||a.pair[1]-b.pair[1])[0];
  if(!best)break;merges.push(best.pair);fragments=fragments.map(f=>replace(f,best.pair,255+merges.length));
 }
 return merges;
}
export function toyEncode(text:string,merges:Pair[]){let ids=Array.from(new TextEncoder().encode(text));merges.forEach((p,i)=>{ids=replace(ids,p,256+i)});return ids;}
