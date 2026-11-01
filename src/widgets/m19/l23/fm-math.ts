import { rng, type Vec2 } from '@/widgets/kit';

export type Dataset = 'moons' | 'board';
export type Example = { x: Vec2; t: number; target: Vec2 };
export const WIDTH = 24;
const CELLS = Array.from({length:16}, (_,i) => [i%4-1.5,Math.floor(i/4)-1.5]).filter((_, i) => (Math.floor(i / 4) + i % 4) % 2 === 0);
export type Model = { w1: number[][]; b1: number[]; w2: number[][]; b2: number[] };
export function makeModel(seed = 2301): Model {
  const r = rng(seed);
  return { w1: Array.from({length: WIDTH}, () => Array.from({length: 3}, () => r.normal(0, .35))), b1: Array(WIDTH).fill(0), w2: Array.from({length: 2}, () => Array.from({length: WIDTH}, () => r.normal(0, .12))), b2: [0, 0] };
}
export function copyModel(m: Model): Model { return {w1: m.w1.map(a => [...a]), b1: [...m.b1], w2: m.w2.map(a => [...a]), b2: [...m.b2]}; }
export function targetPoint(kind: Dataset, r: ReturnType<typeof rng>): Vec2 {
  if (kind === 'moons') {
    const a = Math.PI * r.uniform(), k = r.uniform() < .5;
    return [1.5 * ((k ? Math.cos(a) : 1 - Math.cos(a)) - .5) + .08 * r.normal(), 1.5 * ((k ? Math.sin(a) : .5 - Math.sin(a)) - .25) + .08 * r.normal()];
  }
  const p = CELLS[r.int(0, CELLS.length - 1)];
  return [p[0] + (r.uniform() - .5), p[1] + (r.uniform() - .5)];
}
export function example(kind: Dataset, r: ReturnType<typeof rng>): Example {
  const p = targetPoint(kind,r), z:Vec2 = [r.normal(),r.normal()], t = r.uniform();
  return { x: [(1-t)*z[0]+t*p[0], (1-t)*z[1]+t*p[1]], t, target: [p[0]-z[0],p[1]-z[1]] };
}
export function forward(m: Model, x: Vec2, t: number): Vec2 {
  const h = m.w1.map((w,j) => Math.tanh(w[0]*x[0] + w[1]*x[1] + w[2]*t + m.b1[j]));
  return [m.b2[0] + m.w2[0].reduce((s,w,j)=>s+w*h[j],0), m.b2[1] + m.w2[1].reduce((s,w,j)=>s+w*h[j],0)];
}
export function loss(m:Model, data:Example[]):number { return data.reduce((s,e)=>{const y=forward(m,e.x,e.t); return s+(y[0]-e.target[0])**2+(y[1]-e.target[1])**2;},0)/data.length; }

export function makeTrainer(kind: Dataset) {
  const random = rng(2302), m = makeModel();
  // Gradientes y momentos siguen exactamente el mismo orden de parámetros.
  const zeros = () => ({w1: m.w1.map(a=>a.map(()=>0)), b1: m.b1.map(()=>0), w2: m.w2.map(a=>a.map(()=>0)), b2: m.b2.map(()=>0)});
  const mom = zeros(), vel = zeros(); let step=0;
  function update() {
    const g=zeros(), batch=64;
    for(let n=0;n<batch;n++) {
      const e=example(kind,random), input=[...e.x,e.t];
      const h=m.w1.map((w,j)=>Math.tanh(w[0]*input[0]+w[1]*input[1]+w[2]*input[2]+m.b1[j]));
      const y=m.w2.map((w,k)=>m.b2[k]+w.reduce((s,v,j)=>s+v*h[j],0));
      const d=y.map((v,k)=>2*(v-e.target[k])/batch);
      for(let k=0;k<2;k++){g.b2[k]+=d[k];for(let j=0;j<WIDTH;j++)g.w2[k][j]+=d[k]*h[j];}
      for(let j=0;j<WIDTH;j++) { const dh=(d[0]*m.w2[0][j]+d[1]*m.w2[1][j])*(1-h[j]*h[j]);g.b1[j]+=dh;for(let q=0;q<3;q++)g.w1[j][q]+=dh*input[q]; }
    }
    step++;
    const apply=(w:number[], grad:number[], a:number[], b:number[])=>{for(let j=0;j<w.length;j++){a[j]=.9*a[j]+.1*grad[j];b[j]=.999*b[j]+.001*grad[j]**2;w[j]-=.004*(a[j]/(1-.9**step))/(Math.sqrt(b[j]/(1-.999**step))+1e-8);}};
    for(let j=0;j<WIDTH;j++) apply(m.w1[j],g.w1[j],mom.w1[j],vel.w1[j]);
    apply(m.b1,g.b1,mom.b1,vel.b1);
    for(let k=0;k<2;k++)apply(m.w2[k],g.w2[k],mom.w2[k],vel.w2[k]);
    apply(m.b2,g.b2,mom.b2,vel.b2);
  }
  return { model:m, update };
}
