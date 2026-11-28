import type { Kind } from './lib';
export const KIND_LABEL_EN: Record<Kind, string> = { min: 'minimum', max: 'maximum', saddle: 'saddle', degenerate: 'degenerate' };
export const FAMILY_LABEL_EN: Record<string, string> = { himmelblau: 'Himmelblau', rosenbrock: 'Rosenbrock', monkey: 'Monkey saddle', quartic: 'x⁴ + y²', cubic: 'x³ + y²', peano: 'Peano', quad: 'Quadratic' };
export const FAMILY_TRUTH_EN: Record<string, string> = {
  monkey: 'It is a degenerate saddle: along each ray $f = r^3\\cos 3\\theta$, which changes sign six times around the origin (three hills and three valleys). It is not an extremum, but the zero Hessian cannot tell us that.',
  quartic: 'There is a global minimum: $x^4 + y^2 \\ge 0$, with equality only at the origin. It is strict although the Hessian $\\mathrm{diag}(0, 2)$ is only semidefinite.',
  cubic: 'There is neither a minimum nor a maximum: on the $x$-axis, $f = x^3$ changes sign at the origin. It has exactly the same gradient and Hessian there as $x^4 + y^2$.',
  peano: 'The origin is not a local minimum, although it is one along every line through it. Between $y = x^2$ and $y = 3x^2$ the function is negative arbitrarily close to the origin (for example, $f(x, 2x^2) = -x^4$).',
};
