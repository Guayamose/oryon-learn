/*
  Pérdida 2D de juguete para la figura de SAM (m06-l24), sin dependencias.
  L(w) = d₂ (1 − exp(−‖w − B‖² / 2s₂²)) − d₁ exp(−‖w − A‖² / 2s₁²):
  un cuenco ancho centrado en B (mínimo plano, L = 0, curvatura 0.9) con un agujero estrecho y algo más profundo en A
  (mínimo afilado, L ≈ −0.043, curvatura ≈ 20).
*/
import { makeRng } from './eos';

export type P2 = [number, number];
export const A: P2 = [-0.9, 0.5];
export const B: P2 = [0.8, -0.4];
const D1 = 0.8;
const S1 = 0.2;
const D2 = 0.9;
const S2 = 1.0;
export const ETA = 0.05;
export const STEPS = 1500;

export function loss(x: number, y: number): number {
  const a = (x - A[0]) ** 2 + (y - A[1]) ** 2;
  const b = (x - B[0]) ** 2 + (y - B[1]) ** 2;
  return D2 * (1 - Math.exp(-b / (2 * S2 * S2))) - D1 * Math.exp(-a / (2 * S1 * S1));
}

export function grad(x: number, y: number): P2 {
  const ea = D1 * Math.exp(-((x - A[0]) ** 2 + (y - A[1]) ** 2) / (2 * S1 * S1)) / (S1 * S1);
  const eb = D2 * Math.exp(-((x - B[0]) ** 2 + (y - B[1]) ** 2) / (2 * S2 * S2)) / (S2 * S2);
  return [ea * (x - A[0]) + eb * (x - B[0]), ea * (y - A[1]) + eb * (y - B[1])];
}

/** Mayor autovalor del Hessiano por diferencias centradas del gradiente. */
export function lamMax(x: number, y: number): number {
  const h = 1e-5;
  const gx1 = grad(x + h, y);
  const gx0 = grad(x - h, y);
  const gy1 = grad(x, y + h);
  const gy0 = grad(x, y - h);
  const a = (gx1[0] - gx0[0]) / (2 * h);
  const b = ((gx1[1] - gx0[1]) / (2 * h) + (gy1[0] - gy0[0]) / (2 * h)) / 2;
  const d = (gy1[1] - gy0[1]) / (2 * h);
  return (a + d) / 2 + Math.sqrt(((a - d) / 2) ** 2 + b * b);
}

/** Máximo de L en la bola cerrada de radio ρ alrededor de w (muestreo en anillos) y el punto donde se alcanza. */
export function ballMax(x: number, y: number, rho: number, nAng = 48, nRad = 3): { val: number; at: P2 } {
  let best = loss(x, y);
  let at: P2 = [x, y];
  for (let r = 1; r <= nRad; r++) {
    const rr = (rho * r) / nRad;
    for (let k = 0; k < nAng; k++) {
      const t = (2 * Math.PI * k) / nAng;
      const px = x + rr * Math.cos(t);
      const py = y + rr * Math.sin(t);
      const v = loss(px, py);
      if (v > best) {
        best = v;
        at = [px, py];
      }
    }
  }
  return { val: best, at };
}

/** Trayectoria de SGD (ρ = 0) o SAM (ρ > 0) con ruido gaussiano de varianza σ² en cada gradiente (el mismo ξ en las dos evaluaciones de SAM, como con un mismo minilote). */
export function trajectory(w0: P2, rho: number, sigma: number, seed: number, steps = STEPS): P2[] {
  const r = makeRng(seed);
  let x = w0[0];
  let y = w0[1];
  const out: P2[] = [[x, y]];
  for (let k = 0; k < steps; k++) {
    const nx = sigma * r.normal();
    const ny = sigma * r.normal();
    let g = grad(x, y);
    if (rho > 0) {
      const gx = g[0] + nx;
      const gy = g[1] + ny;
      const n = Math.hypot(gx, gy) || 1;
      g = grad(x + (rho * gx) / n, y + (rho * gy) / n);
    }
    x -= ETA * (g[0] + nx);
    y -= ETA * (g[1] + ny);
    if (!Number.isFinite(x) || Math.abs(x) > 50) break;
    out.push([x, y]);
  }
  return out;
}

export function basin(p: P2): 'A' | 'B' | '?' {
  if (Math.hypot(p[0] - A[0], p[1] - A[1]) < 0.3) return 'A';
  if (Math.hypot(p[0] - B[0], p[1] - B[1]) < 0.6) return 'B';
  return '?';
}
