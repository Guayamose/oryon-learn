import { rng } from '@/widgets/kit';

export type StylizedMode = 'gaussiano' | 'gjr' | 'saltos';
export const STYLIZED_N = 6000;
export const STYLIZED_BURN = 1000;
export const STYLIZED_SEED = 280102;

/** t con ocho grados de libertad y varianza unitaria. */
function stylizedStudent(normal: () => number): number {
  const numerator=normal();
  let chi=0;
  for(let j=0;j<8;j++) { const z=normal(); chi+=z*z; }
  return numerator*Math.sqrt(6/chi);
}

/** Poisson por inversión de su proceso de productos, con λ fijo y pequeño. */
function stylizedPoisson(uniform: () => number, lambda: number): number {
  let product=1,k=0;
  do { k++; product*=uniform(); } while(product>Math.exp(-lambda));
  return k-1;
}

/** Innovaciones GJR-t; los saltos no entran en la recursión de varianza. */
export function stylizedSample(mode: StylizedMode, seed=STYLIZED_SEED): number[] {
  const random=rng(seed), out:number[]=[];
  let h=.0001, regime=0;
  for(let t=0;t<STYLIZED_N+STYLIZED_BURN;t++) {
    if(mode==='gaussiano') {
      const value=.01*random.normal();
      if(t>=STYLIZED_BURN) out.push(value);
      continue;
    }
    const shock=Math.sqrt(h)*stylizedStudent(random.normal);
    let jump=0;
    if(mode==='saltos') {
      const count=stylizedPoisson(random.uniform,.018);
      for(let j=0;j<count;j++) jump+=.04*random.normal();
    }
    if(t>=STYLIZED_BURN) out.push(shock+jump);
    if(mode==='saltos') {
      const u=random.uniform();
      if(regime===0 && u<.005) regime=1;
      else if(regime===1 && u<.02) regime=0;
    }
    const omega=mode==='saltos' && regime===1 ? .000016 : .000004;
    h=omega+.03*shock*shock+.10*shock*shock*Number(shock<0)+.88*h;
  }
  return out;
}

/** Suma de retornos logarítmicos en bloques completos, sin solapamiento. */
export function stylizedAggregate(values:number[], horizon:number): number[] {
  const out:number[]=[];
  for(let i=0;i+horizon<=values.length;i+=horizon) {
    let sum=0; for(let j=0;j<horizon;j++) sum+=values[i+j];
    out.push(sum);
  }
  return out;
}

function stylizedAcf(values:number[], maxLag:number): number[] {
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const centered=values.map(v=>v-mean);
  const denom=centered.reduce((a,v)=>a+v*v,0);
  if(denom===0) return Array(maxLag+1).fill(0);
  return Array.from({length:maxLag+1},(_,k)=>{
    let sum=0; for(let i=k;i<centered.length;i++) sum+=centered[i]*centered[i-k];
    return sum/denom;
  });
}

/** Aproximación de Acklam, inversa de Φ para probabilidades interiores. */
export function stylizedNormalQuantile(p:number):number {
  if(p<=0||p>=1) throw new RangeError('p debe estar entre cero y uno');
  const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924];
  const b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857];
  const c=[-.00778489400243029,-.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878];
  const d=[.00778469570904146,.32246712907004,2.445134137143,3.75440866190742];
  const poly=(v:number[],x:number)=>v.reduce((s,k)=>s*x+k,0);
  if(p<.02425) { const q=Math.sqrt(-2*Math.log(p)); return poly(c,q)/(poly(d,q)*q+1); }
  if(p>1-.02425) { const q=Math.sqrt(-2*Math.log(1-p)); return -poly(c,q)/(poly(d,q)*q+1); }
  const q=p-.5,r=q*q;
  return poly(a,r)*q/(poly(b,r)*r+1);
}

function stylizedQuantile(sorted:number[], p:number) {
  const i=(sorted.length-1)*p, lo=Math.floor(i), fraction=i-lo;
  return sorted[lo]*(1-fraction)+sorted[Math.min(lo+1,sorted.length-1)]*fraction;
}

export function stylizedDiagnostics(values:number[]) {
  const n=values.length, mean=values.reduce((a,b)=>a+b,0)/n;
  const variance=values.reduce((a,v)=>a+(v-mean)**2,0)/n;
  const sd=Math.sqrt(variance);
  if(!(sd>0)) throw new Error('La muestra no tiene variación');
  const z=values.map(v=>(v-mean)/sd), sorted=[...z].sort((a,b)=>a-b);
  const bins=40, left=-4, right=4, dx=(right-left)/bins;
  const counts=Array(bins).fill(0); let outside=0;
  for(const value of z) {
    if(value<left||value>=right) outside++;
    else counts[Math.floor((value-left)/dx)]++;
  }
  const histogram=counts.map((count,i)=>({x:left+(i+.5)*dx,density:count/(n*dx),count}));
  const qq:[number,number][]=Array.from({length:49},(_,i)=>{
    const p=(i+1)/50;
    return [stylizedNormalQuantile(p),stylizedQuantile(sorted,p)];
  });
  const abs=values.map(Math.abs);
  const acf=stylizedAcf(values,20), acfAbs=stylizedAcf(abs,20);
  const excess=z.reduce((a,v)=>a+v**4,0)/n-3;
  let sx=0,sy=0,sxx=0,syy=0,sxy=0;
  for(let i=0;i<n-1;i++) { const x=values[i],y=abs[i+1];sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y; }
  const count=n-1, denominator=Math.sqrt((sxx-sx*sx/count)*(syy-sy*sy/count));
  const leverage=denominator>0?(sxy-sx*sy/count)/denominator:0;
  return { n, mean, sd, excess, outside, histogram, qq, acf, acfAbs, leverage };
}
