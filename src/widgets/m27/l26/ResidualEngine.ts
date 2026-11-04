import { rng } from '@/widgets/kit';

export type ResidualPoint = { x: number; y: number; forward: number; reverse: number };

export function residualData(mix: number, n = 350, seed = 2726) {
  const random = rng(seed);
  const s = Math.sqrt(1-mix), t = Math.sqrt(mix), bound = Math.sqrt(3);
  const data = Array.from({length:n}, () => {
    const ux = bound*(2*random.uniform()-1), ue = bound*(2*random.uniform()-1);
    const gx = random.normal(), ge = random.normal();
    const x = s*ux+t*gx, noise = s*ue+t*ge;
    return {x,y:1.3*x+noise};
  });
  const meanX = data.reduce((v,d)=>v+d.x,0)/n, meanY = data.reduce((v,d)=>v+d.y,0)/n;
  const sumXX = data.reduce((v,d)=>v+(d.x-meanX)**2,0);
  const sumYY = data.reduce((v,d)=>v+(d.y-meanY)**2,0);
  const sumXY = data.reduce((v,d)=>v+(d.x-meanX)*(d.y-meanY),0);
  const slopeForward=sumXY/sumXX, slopeReverse=sumXY/sumYY;
  const points: ResidualPoint[] = data.map(({x,y})=>({x,y,
    forward:y-meanY-slopeForward*(x-meanX), reverse:x-meanX-slopeReverse*(y-meanY)}));
  return {points,slopeForward,slopeReverse};
}

/** HSIC sesgado con kernels gaussianos, ancho por mediana de distancias. */
export function residualHSIC(x: number[], y: number[]) {
  const n=x.length;
  function kernel(z: number[]) {
    const squared = new Float64Array(n*n), positive: number[]=[];
    for(let i=0;i<n;i++) for(let j=i+1;j<n;j++) {
      const v=(z[i]-z[j])**2;
      squared[i*n+j]=v; squared[j*n+i]=v;
      if(v>0) positive.push(v);
    }
    positive.sort((a,b)=>a-b);
    const m=positive.length, width=m%2 ? positive[(m-1)/2] : (positive[m/2-1]+positive[m/2])/2;
    if (!width) throw new Error('HSIC requiere variables con variación');
    for(let i=0;i<n*n;i++) squared[i]=Math.exp(-squared[i]/(2*width));
    return squared;
  }
  const k=kernel(x), l=kernel(y), rowK=new Float64Array(n), rowL=new Float64Array(n);
  let sumKL=0,sumK=0,sumL=0;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
    const index=i*n+j, a=k[index], b=l[index];
    sumKL+=a*b; sumK+=a; sumL+=b; rowK[i]+=a; rowL[i]+=b;
  }
  let rowProduct=0;
  for(let i=0;i<n;i++) rowProduct+=rowK[i]*rowL[i];
  return (sumKL-2*rowProduct/n+sumK*sumL/(n*n))/((n-1)**2);
}
