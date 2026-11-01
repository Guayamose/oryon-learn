/** Carrera con los pesos medidos de m19-l17; no reentrena ni inventa puntos. */
export type RaceMethod = 'ddpm' | 'ddim' | 'heun' | 'dpmpp2m';
export type Point = [number, number];
export type RaceCore = {
  T: number;
  alpha_bar: number[];
  weights: (number[] | number[][])[];
  initial: number[][];
  reference: number[][];
  directions: number[][];
  noise: number[][][];
  grids: Record<string, number[]>;
};
export type RaceRecord = { times: number[]; nfe: number[]; trajectory: Point[][]; sliced_w1: number };

function predict(core: RaceCore, xt: Point[], t: number): Point[] {
  const [w1, b1, w2, b2, w3, b3] = core.weights as [number[][], number[], number[][], number[], number[][], number[]];
  const phase = Math.PI * t / core.T;
  const st = Math.sin(phase), ct = Math.cos(phase);
  return xt.map(([x, y]) => {
    const h1 = b1.map((bias, j) => Math.tanh(bias + x*w1[0][j] + y*w1[1][j] + st*w1[2][j] + ct*w1[3][j]));
    const h2 = b2.map((bias, j) => {
      let value = bias;
      for (let k = 0; k < h1.length; k++) value += h1[k] * w2[k][j];
      return Math.tanh(value);
    });
    const result: Point = [b3[0], b3[1]];
    for (let k = 0; k < h2.length; k++) {
      result[0] += h2[k] * w3[k][0];
      result[1] += h2[k] * w3[k][1];
    }
    return result;
  });
}

function denoise(core: RaceCore, z: Point[], t: number, level: number): Point[] {
  const a = 1 / Math.sqrt(1 + level*level);
  const eps = predict(core, z.map(([x,y]) => [a*x,a*y]), t);
  return z.map(([x,y], i) => [x-level*eps[i][0], y-level*eps[i][1]]);
}

function distance(core: RaceCore, points: Point[]): number {
  let sum = 0;
  for (const [dx,dy] of core.directions) {
    const a = points.map(([x,y]) => x*dx+y*dy).sort((x,y) => x-y);
    const b = core.reference.map(([x,y]) => x*dx+y*dy).sort((x,y) => x-y);
    for (let j=0; j<a.length; j++) sum += Math.abs(a[j]-b[j]);
  }
  return sum / (points.length * core.directions.length);
}

/** El último intervalo usa D(z,σ), sin evaluar la derivada en σ=0. */
export function simulateRace(core: RaceCore, method: RaceMethod, steps: number): RaceRecord {
  if (!Number.isInteger(steps) || steps < 1 || steps > core.T) throw new Error('Los pasos deben estar entre 1 y T');
  const bar = core.alpha_bar;
  const sigma = bar.map(b => Math.sqrt((1-b)/b));
  // Mallas de NumPy exportadas exactamente: los empates pueden diferir por redondeo binario.
  const times = [...core.grids[String(steps)]];
  let x: Point[] = core.initial.map(p => [p[0], p[1]]);
  const trajectory: Point[][] = [x.map(p => [p[0],p[1]])];
  const nfe = [0];
  let calls = 0, old: Point[] | undefined, oldH = 0;
  for (let k=0; k<steps; k++) {
    const ti = times[k], tj = times[k+1], a = Math.sqrt(bar[ti]);
    const z: Point[] = x.map(([u,v]) => [u/a,v/a]);
    const d = denoise(core, z, ti, sigma[ti]);
    calls++;
    if (method === 'ddpm') {
      const jump = 1-bar[ti]/bar[tj];
      const c0 = Math.sqrt(bar[tj])*jump/(1-bar[ti]);
      const ct = Math.sqrt(bar[ti]/bar[tj])*(1-bar[tj])/(1-bar[ti]);
      x = x.map(([u,v], i) => [c0*d[i][0]+ct*u, c0*d[i][1]+ct*v]);
      if (tj > 0) x = x.map(([u,v],i) => [u+Math.sqrt(jump)*core.noise[k][i][0], v+Math.sqrt(jump)*core.noise[k][i][1]]);
    } else if (tj === 0) {
      x = d;
    } else if (method === 'ddim') {
      const h = sigma[tj]-sigma[ti], target = Math.sqrt(bar[tj]);
      x = z.map(([u,v],i) => [target*(u+h*(u-d[i][0])/sigma[ti]),target*(v+h*(v-d[i][1])/sigma[ti])]);
    } else if (method === 'heun') {
      const h = sigma[tj]-sigma[ti], target = Math.sqrt(bar[tj]);
      const slope: Point[] = z.map(([u,v],i) => [(u-d[i][0])/sigma[ti],(v-d[i][1])/sigma[ti]]);
      const proposal: Point[] = z.map(([u,v],i) => [u+h*slope[i][0],v+h*slope[i][1]]);
      const next = denoise(core, proposal, tj, sigma[tj]);
      calls++;
      x = z.map(([u,v],i) => [target*(u+.5*h*(slope[i][0]+(proposal[i][0]-next[i][0])/sigma[tj])),
                              target*(v+.5*h*(slope[i][1]+(proposal[i][1]-next[i][1])/sigma[tj]))]);
    } else {
      const h = Math.log(sigma[ti]/sigma[tj]), target = Math.sqrt(bar[tj]);
      const correction: Point[] = old ? d.map(([u,v],i) => [(1+.5*h/oldH)*u-(.5*h/oldH)*old![i][0],
                                                            (1+.5*h/oldH)*v-(.5*h/oldH)*old![i][1]]) : d;
      const r = sigma[tj]/sigma[ti], c = Math.expm1(-h);
      x = z.map(([u,v],i) => [target*(r*u-c*correction[i][0]), target*(r*v-c*correction[i][1])]);
      old = d; oldH = h;
    }
    if (x.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) throw new Error('La trayectoria dejó de ser finita');
    trajectory.push(x.map(p => [p[0],p[1]]));
    nfe.push(calls);
  }
  return { times, nfe, trajectory, sliced_w1: distance(core,x) };
}
