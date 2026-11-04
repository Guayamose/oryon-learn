/** Modelo empírico de Hoffmann, parámetros y tokens en unidades absolutas. */
export const E=1.69, A=406.4, B=410.7, ALPHA=.34, BETA=.28;
export type Allocation={N:number;D:number;training:number;inference:number;total:number;q:number};

/** La fracción q corresponde al término de parámetros de la pérdida reducible. */
function allocation(q:number,target:number,served:number,cost:number):Allocation{
 const excess=target-E;
 const N=Math.pow(A/(excess*q),1/ALPHA);
 const D=Math.pow(B/(excess*(1-q)),1/BETA);
 const training=6*N*D,inference=cost*N*served;
 return {N,D,training,inference,total:training+inference,q};
}

/** Minimiza 6ND+kNS sujeto a la pérdida objetivo, sin restricciones adicionales. */
export function optimum(target:number,served:number,cost:number):Allocation{
 if(!Number.isFinite(target)||target<=E||!Number.isFinite(served)||served<0||!Number.isFinite(cost)||cost<0)throw new Error('Objetivo y costes fuera de rango');
 const q0=BETA/(ALPHA+BETA);
 if(served===0||cost===0)return allocation(q0,target,served,cost);
 let lo=q0,hi=1-1e-12;
 for(let i=0;i<100;i++){
  const q=(lo+hi)/2,D=allocation(q,target,served,cost).D;
  const derivative=6*D*(ALPHA/BETA*q/(1-q)-1)-cost*served;
  if(derivative<0)lo=q;else hi=q;
 }
 return allocation((lo+hi)/2,target,served,cost);
}

/** Para una misma pérdida, evalúa el coste de inferencia con el óptimo de solo entrenamiento. */
export function trainingReference(target:number,served:number,cost:number):Allocation{
 const baseline=optimum(target,0,cost), inference=cost*baseline.N*served;
 return {...baseline,inference,total:baseline.training+inference};
}
