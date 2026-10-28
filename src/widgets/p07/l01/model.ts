import { weights } from './weights';

const [w1, b1, w2, b2] = weights as [number[][], number[], number[][], number[]];
export type Point = [number, number];
export const centers: Point[] = [[2,0],[-2,0],[0,2],[0,-2]];
export const tMin = .002;
export const alpha = (t: number) => Math.exp(-8*t);

export function exactScore([x,y]: Point, t: number): Point {
  const a = alpha(t), v = 1-a+.09*a, root = Math.sqrt(a);
  const delta = centers.map(([u,z]) => [x-root*u,y-root*z]);
  const logits = delta.map(([u,z]) => -(u*u+z*z)/(2*v));
  const max = Math.max(...logits);
  const r = logits.map(z => Math.exp(z-max));
  const total = r.reduce((s,z) => s+z,0);
  return [-delta.reduce((s,d,i)=>s+r[i]*d[0],0)/(total*v),
          -delta.reduce((s,d,i)=>s+r[i]*d[1],0)/(total*v)];
}

export function learnedScore([x,y]: Point, t: number): Point {
  const f = [x,y,t,Math.sin(Math.PI*t),Math.cos(Math.PI*t)];
  let a = b2[0], b = b2[1];
  for (let j=0;j<b1.length;j++) {
    let z = b1[j];
    for (let i=0;i<5;i++) z += f[i]*w1[i][j];
    const h = Math.tanh(z);
    a += h*w2[j][0]; b += h*w2[j][1];
  }
  const scale = -1/Math.sqrt(1-alpha(t));
  return [a*scale,b*scale];
}
