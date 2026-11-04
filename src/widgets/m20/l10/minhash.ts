import {rng} from '@/widgets/kit';

export function shingles(text:string,n:number):Set<string>{
 if(!Number.isInteger(n)||n<1)throw Error('El tamaño del shingle debe ser positivo');
 const words=text.normalize('NFKC').toLowerCase().match(/\S+/gu)??[],set=new Set<string>();
 for(let i=0;i+n<=words.length;i++)set.add(words.slice(i,i+n).join(' '));
 return set;
}
export function minhash(a:Set<string>,b:Set<string>,k:number,seed:number){
 const universe=Array.from(new Set([...a,...b])).sort(),random=rng(seed);
 const signatures:{a:string|null;b:string|null;match:boolean}[]=[];
 if(!a.size||!b.size)return {universe,signatures};
 for(let i=0;i<k;i++){
  const order=universe.slice();
  for(let j=order.length-1;j>0;j--){const h=random.int(0,j);[order[j],order[h]]=[order[h],order[j]];}
  const left=order.find(x=>a.has(x))??null,right=order.find(x=>b.has(x))??null;
  signatures.push({a:left,b:right,match:left===right});
 }
 return {universe,signatures};
}
export function wilson(successes:number,total:number){
 if(total<1)return null;
 const z=1.959963984540054,p=successes/total,z2=z*z,den=1+z2/total;
 const mid=(p+z2/(2*total))/den,half=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/den;
 return {low:Math.max(0,mid-half),high:Math.min(1,mid+half)};
}
