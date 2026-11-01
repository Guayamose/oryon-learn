export type Point = [number, number];
export type Method = 'simultaneous' | 'alternating' | 'extragradient' | 'r1' | 'wgan-gp';
export type Matrix = [[number, number], [number, number]];
const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));

/** Dirac real en 0, falso en θ y logit Dψ(x)=ψx. GP cambia al objetivo Wasserstein. */
export function field([theta, psi]: Point, method: Method, gamma: number): Point {
  if (method === 'wgan-gp') {
    // El caso ψ=0 no es derivable; sign(0)=0 es solo un convenio de simulación.
    return [psi, -theta - gamma * Math.sign(psi) * (Math.abs(psi) - 1)];
  }
  const t = theta * psi;
  return [psi * sigmoid(-t), -theta * sigmoid(t) - (method === 'r1' ? gamma * psi : 0)];
}

/** Un paso explícito: el alternado actualiza primero ψ y luego θ. */
export function update(point: Point, method: Method, rate: number, gamma: number): Point {
  const v = field(point, method, gamma);
  if (method === 'alternating') {
    const psi = point[1] + rate * v[1];
    const theta = point[0] + rate * field([point[0], psi], method, gamma)[0];
    return [theta, psi];
  }
  if (method === 'extragradient') {
    const lookahead: Point = [point[0] + rate * v[0], point[1] + rate * v[1]];
    const later = field(lookahead, method, gamma);
    return [point[0] + rate * later[0], point[1] + rate * later[1]];
  }
  return [point[0] + rate * v[0], point[1] + rate * v[1]];
}

/** Matrices de la linealización en el origen, no autovalores de la trayectoria completa. */
export function linearization(method: Method, rate: number, gamma: number): { field: Matrix; step: Matrix } | null {
  if (method === 'wgan-gp') return null;
  const damping = method === 'r1' ? gamma : 0;
  const J: Matrix = [[0, 0.5], [-0.5, -damping]];
  let M: Matrix;
  if (method === 'alternating') {
    M = [[1 - rate * rate / 4, rate / 2], [-rate / 2, 1]];
  } else if (method === 'extragradient') {
    M = [[1 - rate * rate / 4, rate / 2], [-rate / 2, 1 - rate * rate / 4]];
  } else {
    M = [[1, rate / 2], [-rate / 2, 1 - rate * damping]];
  }
  return { field: J, step: M };
}

export function eigenvalues(matrix: Matrix) {
  const [a, b] = matrix[0], [c, d] = matrix[1];
  const center = (a + d) / 2;
  const discriminant = ((a - d) / 2) ** 2 + b * c;
  if (discriminant >= 0) {
    const v = Math.sqrt(discriminant);
    return [{ re: center + v, im: 0 }, { re: center - v, im: 0 }];
  }
  const v = Math.sqrt(-discriminant);
  return [{ re: center, im: v }, { re: center, im: -v }];
}

export function trajectory(start: Point, method: Method, rate: number, gamma: number, steps: number) {
  const points: Point[] = [[...start]];
  let escaped = false;
  for (let i = 0; i < steps; i++) {
    const next = update(points[points.length - 1], method, rate, gamma);
    if (!next.every(Number.isFinite) || Math.max(Math.abs(next[0]), Math.abs(next[1])) > 1000) {
      escaped = true;
      break;
    }
    points.push(next);
  }
  return { points, escaped };
}
