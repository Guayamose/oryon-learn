export function normal(seed:number){let s=seed>>>0;const u=()=>{s=(1664525*s+1013904223)>>>0;return (s+.5)/4294967296};return ()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u())}
export function combos(n:number,k:number){const out:number[][]=[];function f(a:number[],start:number){if(a.length===k){out.push(a);return}for(let i=start;i<=n-(k-a.length);i++)f([...a,i],i+1)}f([],0);return out}
