export type RandomSource={uniform:()=>number;int:(lo:number,hi:number)=>number};
export type FimMode='PSM'|'SPM';
export type FimParts={prefix:string;middle:string;suffix:string};
export function invertFim(serialized:string,mode:FimMode,lengths:{prefix:number;middle:number;suffix:number}){
 let offset=0;const marker=(value:string)=>{if(serialized.slice(offset,offset+value.length)!==value)throw new Error('Centinela inesperado');offset+=value.length;};
 const take=(length:number)=>{const value=serialized.slice(offset,offset+length);if(value.length!==length)throw new Error('Fragmento incompleto');offset+=length;return value;};
 marker('<PRE>');let prefix:string,suffix:string,middle:string;
 if(mode==='PSM'){prefix=take(lengths.prefix);marker('<SUF>');suffix=take(lengths.suffix);marker('<MID>');middle=take(lengths.middle);}
 else{marker('<SUF>');suffix=take(lengths.suffix);marker('<MID>');prefix=take(lengths.prefix);middle=take(lengths.middle);}
 marker('<EOT>');if(offset!==serialized.length)throw new Error('Datos después del final');return prefix+middle+suffix;
}
export function fim(parts:FimParts,mode:FimMode){
 const {prefix,middle,suffix}=parts;
 const prompt=mode==='PSM'?`<PRE>${prefix}<SUF>${suffix}<MID>`:`<PRE><SUF>${suffix}<MID>${prefix}`;
 const training=prompt+middle+'<EOT>',reconstructed=invertFim(training,mode,{prefix:prefix.length,middle:middle.length,suffix:suffix.length});
 return {prompt,target:middle+'<EOT>',training,reconstructed};
}
export function maskedLanguage(tokens:string[],rate:number,r:RandomSource){
 const labels:(string|null)[]=[],out:string[]=[],branches:('mask'|'random'|'unchanged'|'none')[]=[];
 for(const token of tokens){
  if(r.uniform()>=rate){labels.push(null);out.push(token);branches.push('none');continue;}
  labels.push(token);const draw=r.uniform();
  if(draw<.8){out.push('[MASK]');branches.push('mask');}
  else if(draw<.9){out.push(tokens[r.int(0,tokens.length-1)]);branches.push('random');}
  else{out.push(token);branches.push('unchanged');}
 }
 return {input:out,labels,branches};
}
function composition(total:number,parts:number,r:RandomSource){
 if(parts===1)return [total];const candidates=Array.from({length:total-1},(_,i)=>i+1);
 for(let i=candidates.length-1;i>0;i--){const j=r.int(0,i);[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
 const cut=[0,...candidates.slice(0,parts-1).sort((a,b)=>a-b),total];return cut.slice(1).map((x,i)=>x-cut[i]);
}
export function spanCorrupt(tokens:string[],rate:number,mean:number,r:RandomSource){
 const n=tokens.length;if(rate<=0)return {input:[...tokens],target:[] as string[],mask:tokens.map(()=>false),spans:0};
 const count=Math.max(1,Math.min(n-1,Math.round(n*rate)));
 const spans=Math.max(1,Math.min(count,n-count,Math.round(count/mean)));
 const noise=composition(count,spans,r),clean=composition(n-count,spans,r);
 const mask:boolean[]=[];for(let i=0;i<spans;i++)mask.push(...Array(clean[i]).fill(false),...Array(noise[i]).fill(true));
 const input:string[]=[],target:string[]=[];let current=-1;
 for(let i=0;i<n;i++){
  if(mask[i]){if(i===0||!mask[i-1]){current++;const sent=`<extra_id_${current}>`;input.push(sent);target.push(sent);}target.push(tokens[i]);}
  else input.push(tokens[i]);
 }
 target.push(`<extra_id_${spans}>`);
 return {input,target,mask,spans};
}
export function attention(mode:'causal'|'full'|'prefix',i:number,j:number,prefix:number){
 if(mode==='full')return true;
 if(mode==='causal')return j<=i;
 return i<prefix?j<prefix:j<=i;
}
