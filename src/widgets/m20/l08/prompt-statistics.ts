export type PromptCase = {
 format_id:string;separator:string;labels:string;shots:number;order:string;
 item_ids:(string|number)[];correct:(boolean|null)[];predictions:(number|null)[];
 skipped:{id:string|number;reason:string}[];context_tokens:(number|null)[];
 context_tokens_used:(number|null)[];dev_item_ids:(string|number)[];
};
export function wilson(values:(boolean|null)[]){
 const observed=values.filter((v):v is boolean=>typeof v==='boolean');
 const n=observed.length,k=observed.filter(Boolean).length;
 if(!n)return null;
 const p=k/n,z=1.959963984540054,den=1+z*z/n;
 const center=(p+z*z/(2*n))/den;
 const half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 return {n,k,p,lo:Math.max(0,center-half),hi:Math.min(1,center+half)};
}
export function paired(a:PromptCase,b:PromptCase){
 const other=new Map(b.item_ids.map((id,i)=>[String(id),b.correct[i]]));
 let n=0,onlyA=0,onlyB=0;
 a.item_ids.forEach((id,i)=>{const x=a.correct[i],y=other.get(String(id));if(typeof x!=='boolean'||typeof y!=='boolean')return;n++;if(x&&!y)onlyA++;if(!x&&y)onlyB++;});
 return {n,onlyA,onlyB,delta:n?(onlyB-onlyA)/n:null};
}
