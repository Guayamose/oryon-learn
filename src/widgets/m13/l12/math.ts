export function klBern(q:number,p:number){
 if(q===0)return p===1?Infinity:-Math.log1p(-p);
 if(q===1)return p===0?Infinity:-Math.log(p);
 if(p===0||p===1)return Infinity;
 return q*Math.log(q/p)+(1-q)*Math.log((1-q)/(1-p));
}
export function inverseKl(q:number,c:number){if(q>=1)return 1;let lo=q,hi=1;for(let i=0;i<70;i++){const m=(lo+hi)/2;if(klBern(q,m)<=c)lo=m;else hi=m;}return lo;}
