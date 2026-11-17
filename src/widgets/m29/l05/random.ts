export function random(seed:number){
 let state=seed>>>0;
 return ()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function normal(rng:()=>number){return Math.sqrt(-2*Math.log(Math.max(rng(),1e-15)))*Math.cos(2*Math.PI*rng());}
export function poisson(mean:number,rng:()=>number){
 if(mean<=0)return 0;
 let value=0,product=1,threshold=Math.exp(-mean);do{value++;product*=rng();}while(product>threshold);return value-1;
}
