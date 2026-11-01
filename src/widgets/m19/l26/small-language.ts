import { rng } from '@/widgets/kit';

export const VOCAB=[['El','Los'],['gato','perro','gatos','perros'],['duerme','juega','duermen','juegan'],['tranquilo','alegre','tranquilos','alegres']];
export type Sentence=string[];
export const N=4, MASK='[MASK]';
type Row={tokens:Sentence,p:number,grammatical:boolean};
const valid:Row[]=[];
for(let n=0;n<2;n++)for(let animal=0;animal<2;animal++)for(let action=0;action<2;action++){
  valid.push({tokens:[VOCAB[0][n],VOCAB[1][animal+2*n],VOCAB[2][action+2*n],VOCAB[3][action+2*n]],p:(n === 0 ? 0.6 : 0.4)/4,grammatical:true});
}
const key=(tokens:Sentence)=>tokens.join('\u0000');
const legal=new Map(valid.map(row=>[key(row.tokens),row.p]));
export const support:Row[]=[];
for(const a of VOCAB[0])for(const b of VOCAB[1])for(const c of VOCAB[2])for(const d of VOCAB[3]){
 const tokens=[a,b,c,d],p=legal.get(key(tokens));support.push({tokens,p:.02/128+.98*(p??0),grammatical:p!==undefined});
}
export function joint(tokens:Sentence){return support.find(row=>key(row.tokens)===key(tokens))?.p??0;}
export function grammatical(tokens:Sentence){return legal.has(key(tokens));}
export function conditional(context:Sentence,position:number,approximate=0){
 const probabilities=VOCAB[position].map(()=>0);let mass=0;
 for(const row of support){if(row.tokens.every((v,i)=>context[i]===MASK||context[i]===v)){mass+=row.p;probabilities[VOCAB[position].indexOf(row.tokens[position])]+=row.p;}}
 const blend=approximate ? [.6,.1,.35,.05][position] : 0;
 return probabilities.map(v=>(1-blend)*(v/mass)+blend/VOCAB[position].length);
}
export function choose(probs:number[],random:ReturnType<typeof rng>){let v=random.uniform();for(let i=0;i<probs.length;i++){v-=probs[i];if(v<=0)return i;}return probs.length-1;}
export function permutations<T>(items:T[]):T[][]{if(items.length===0)return [[]];return items.flatMap((x,i)=>permutations([...items.slice(0,i),...items.slice(i+1)]).map(rest=>[x,...rest]));}
export const ORDERS=permutations([0,1,2,3]);
export function logProbability(tokens:Sentence,order:number[],approximate:number){const context=Array(N).fill(MASK);let score=0;for(const i of order){const probs=conditional(context,i,approximate),k=VOCAB[i].indexOf(tokens[i]);score+=Math.log(probs[k]);context[i]=tokens[i];}return score;}
export function statistics(tokens:Sentence){
 const logs=ORDERS.map(order=>logProbability(tokens,order,.25)),max=Math.max(...logs);
 const logMixture=max+Math.log(logs.reduce((s,l)=>s+Math.exp(l-max),0)/logs.length);
 const bound=-logs.reduce((s,l)=>s+l,0)/logs.length,ar=-logProbability(tokens,[0,1,2,3],0);
 return {ar,maskedNll:-logMixture,bound,arPpl:Math.exp(ar/N),maskExactPpl:Math.exp(-logMixture/N),maskBoundPpl:Math.exp(bound/N)};
}
