/** Generador reproducible para ejemplos didácticos, no para producción. */
export function random(seed:number){
 let state=seed>>>0;
 const uniform=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296};
 const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
 return {uniform,normal};
}
