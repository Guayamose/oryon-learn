export type Divergence = 'forward' | 'reverse' | 'jsd';
export const vocabulary = [-3, -2, -1, 0, 1, 2, 3];
export function sigmoid(x: number) { return x >= 0 ? 1/(1+Math.exp(-x)) : Math.exp(x)/(1+Math.exp(x)); }
export function normalize(values: number[]) { const sum = values.reduce((a,b) => a+b, 0); return values.map(x => x/sum); }
export function teacher(weight: number) {
  const left = normalize(vocabulary.map(x => Math.exp(-.5*((x+1.5)/.65)**2)));
  const right = normalize(vocabulary.map(x => Math.exp(-.5*((x-1.5)/.65)**2)));
  return left.map((v, i) => weight*v+(1-weight)*right[i]);
}
export function student(center: number) {
  return normalize(vocabulary.map(x => Math.exp(-.5*((x-center)/.8)**2)));
}
export function kl(p: number[], q: number[]) { return p.reduce((sum, x, i) => sum+x*Math.log(x/q[i]), 0); }
export function divergence(p: number[], q: number[], method: Divergence, beta: number) {
  if (method === 'forward' || (method === 'jsd' && beta === 0)) return kl(p,q);
  if (method === 'reverse' || (method === 'jsd' && beta === 1)) return kl(q,p);
  const mixture = p.map((x,i) => beta*x+(1-beta)*q[i]);
  return (beta*kl(p,mixture)+(1-beta)*kl(q,mixture))/(beta*(1-beta));
}
export function fitDistribution(weight: number, method: Divergence, beta: number) {
  const p = teacher(weight);
  let center = -3, q = student(center), loss = divergence(p,q,method,beta);
  // Familia finita: 601 centros separados por 0,01. En empates numéricos se conserva el primero.
  for (let i = 1; i <= 600; i++) {
    const candidate = -3+i/100, next = student(candidate), value = divergence(p,next,method,beta);
    if (value < loss-1e-12) { center = candidate; q = next; loss = value; }
  }
  return { teacher:p, student:q, center, loss, forward:kl(p,q), reverse:kl(q,p) };
}

function states(q0: number, q1: number, horizon: number) {
  const values = [] as number[];
  let p = 0;
  for (let t = 0; t < horizon; t++) { values.push(p); p = (1-p)*q0+p*q1; }
  return values;
}
function average(values: number[]) { return values.reduce((a,b) => a+b, 0)/values.length; }
function fitAtWeight(weight: number, capacity: number) {
  let low = -12, high = 12;
  for (let i = 0; i < 60; i++) {
    const mid = (low+high)/2;
    const grad = (1-weight)*(sigmoid(mid-capacity)-.1)+weight*(sigmoid(mid+capacity)-.9);
    if (grad > 0) high = mid; else low = mid;
  }
  return (low+high)/2;
}
function binaryKl(p: number, q: number) { return p*Math.log(p/q)+(1-p)*Math.log((1-p)/(1-q)); }
export function sequenceExperiment(capacity: number, horizon: number) {
  const teacherStates = states(.1,.9,horizon), teacherWeight = average(teacherStates);
  const offTheta = fitAtWeight(teacherWeight, capacity);
  let onTheta = offTheta, iterations = 0;
  for (let i = 0; i < 300; i++) {
    const ownWeight = average(states(sigmoid(onTheta-capacity),sigmoid(onTheta+capacity),horizon));
    const updated = fitAtWeight(ownWeight,capacity);
    iterations = i+1;
    if (Math.abs(updated-onTheta) < 1e-10) break;
    onTheta = (onTheta+updated)/2;
  }
  const make = (theta: number) => {
    const q0 = sigmoid(theta-capacity), q1 = sigmoid(theta+capacity), state = states(q0,q1,horizon);
    const perStep = state.map(w => (1-w)*binaryKl(.1,q0)+w*binaryKl(.9,q1));
    return { theta,q0,q1,state,meanOwnKl:average(perStep), perStep };
  };
  const off = make(offTheta), on = make(onTheta);
  const residual = Math.abs(onTheta-fitAtWeight(average(on.state),capacity));
  return { teacherStates, off, on, teacherWeight, iterations, residual };
}
