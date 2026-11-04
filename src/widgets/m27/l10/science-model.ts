/** Población didáctica de doce unidades, creada por una regla explícita. */
export function initialScience() {
  return Array.from({length:12},(_,i)=>{
    const z=(i-5.5)/3, y0=5+.9*z, effect=1+.25*z;
    return {y0:Number(y0.toFixed(4)),y1:Number((y0+effect).toFixed(4))};
  });
}

export type Unit={y0:number;y1:number};

/** Distribución exacta de la diferencia de medias bajo asignación completa. */
export function enumerateAssignments(units:Unit[],treated:number) {
  const n=units.length;
  if(treated<=0||treated>=n)return [];
  const values:number[]=[];
  for(let mask=0;mask<(1<<n);mask++) {
    let count=0,treatment=0,control=0;
    for(let i=0;i<n;i++) if(mask&(1<<i)){count++;treatment+=units[i].y1;}else control+=units[i].y0;
    if(count===treated)values.push(treatment/treated-control/(n-treated));
  }
  return values;
}

/** Descomposición exacta en una mezcla equiprobable de tipos. */
export function selectionPopulation(units:Unit[],strength:number) {
  let wt=0,wc=0,sumY1=0,sumY0t=0,sumY0c=0;
  units.forEach((u,i)=>{
    const z=(i-5.5)/3,p=1/(1+Math.exp(-strength*z));
    wt+=p;wc+=1-p;sumY1+=p*u.y1;sumY0t+=p*u.y0;sumY0c+=(1-p)*u.y0;
  });
  const treatedY1=sumY1/wt,treatedY0=sumY0t/wt,controlY0=sumY0c/wc;
  const att=treatedY1-treatedY0,bias=treatedY0-controlY0;
  return {att,bias,difference:treatedY1-controlY0,treatedY1,treatedY0,controlY0,treatmentRate:wt/units.length};
}
