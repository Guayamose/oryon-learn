export const nf4=[-1,-.6961928,-.5250731,-.3949175,-.2844414,-.1847734,-.09105,0,.0795803,.1609302,.2461123,.3379152,.4407098,.562617,.7229568,1];
export const int4=Array.from({length:15},(_,i)=>(i-7)/7);
export const fp4=[-6,-4,-3,-2,-1.5,-1,-.5,0,.5,1,1.5,2,3,4,6].map(x=>x/6);
export function nearest(x:number,levels:number[]){return levels.reduce((a,b)=>Math.abs(x-b)<Math.abs(x-a)?b:a,levels[0]);}
