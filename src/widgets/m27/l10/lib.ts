/** Enumeración exacta de asignaciones con tamaño de tratamiento fijo. */
export function combinations(n:number,k:number):number[][] {
  const result:number[][]=[];
  function visit(start:number,current:number[]) {
    if(current.length===k) {result.push([...current]);return;}
    for(let i=start;i<=n-(k-current.length);i++) {current.push(i);visit(i+1,current);current.pop();}
  }
  visit(0,[]);
  return result;
}

export const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
export function sampleVariance(values:number[]) {
  const m=mean(values);
  return values.reduce((s,x)=>s+(x-m)**2,0)/(values.length-1);
}
