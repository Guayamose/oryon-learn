import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  useThemeTokens,
  useNarrow,
  num,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Surface, Curve3D, Points3D } from '@/widgets/kit/Scene3D';
import { symFrom, useMounted } from './lib';

/*
  Interactivo 3 de m06-l03: cuencos y número de condición.
  Pregunta: ¿qué mide κ = L/μ en una cuadrática f(x) = ½ xᵀAx y por qué no depende de cómo estén girados los ejes?
  El lector estira el cuenco (μ y L son los autovalores de A), lo gira (el ángulo cambia las entradas de A pero no
  su espectro) y lanza descenso por gradiente desde un punto que arrastra. Con κ = 1 el gradiente apunta al mínimo;
  con κ grande zigzaguea. La cuenta de iteraciones es medida, no una fórmula.
*/

type Rule = 'invL' | 'opt' | 'exact';
const RULE_LABEL: Record<Rule, string> = { invL: '$\\eta = 1/L$', opt: '$\\eta = 2/(L+\\mu)$', exact: 'línea exacta' };
const HALF = 2; // ventana [-2, 2]²
const MAXIT = 20000;

type M = [[number, number], [number, number]];
const quad = (A: M, x: number, y: number) => 0.5 * (A[0][0] * x * x + 2 * A[0][1] * x * y + A[1][1] * y * y);

function runGD(A: M, rule: Rule, L: number, mu: number, start: Vec2, steps: number): { path: Vec2[]; iters: number } {
  const f0 = quad(A, start[0], start[1]);
  let x = start[0];
  let y = start[1];
  const path: Vec2[] = [[x, y]];
  let iters = 0;
  const target = 1e-6 * f0;
  while (quad(A, x, y) > target && iters < MAXIT) {
    const gx = A[0][0] * x + A[0][1] * y;
    const gy = A[0][1] * x + A[1][1] * y;
    let eta: number;
    if (rule === 'invL') eta = 1 / L;
    else if (rule === 'opt') eta = 2 / (L + mu);
    else {
      const g2 = gx * gx + gy * gy;
      const gAg = A[0][0] * gx * gx + 2 * A[0][1] * gx * gy + A[1][1] * gy * gy;
      eta = g2 / gAg;
    }
    x -= eta * gx;
    y -= eta * gy;
    iters++;
    if (iters <= steps) path.push([x, y]);
  }
  return { path, iters };
}

export default function ConditionNumberBowl({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mu, setMu] = useState(1);
  const [Lraw, setL] = useState(9);
  const [deg, setDeg] = useState(30);
  const [rule, setRule] = useState<Rule>('invL');
  const [steps, setSteps] = useState(20);
  const [start, setStart] = useState<Vec2>([-1.5, 1.2]);
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const mounted = useMounted();

  const L = Math.max(Lraw, mu);
  const th = (deg * Math.PI) / 180;
  const A = useMemo(() => symFrom(L, mu, th), [L, mu, th]);
  const kappa = L / mu;

  // espectro recalculado a partir de las entradas de A (fórmula 2×2): comprueba que no depende del giro
  const eigCheck = useMemo(() => {
    const tr = A[0][0] + A[1][1];
    const det = A[0][0] * A[1][1] - A[0][1] * A[0][1];
    const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
    return { lmax: tr / 2 + disc, lmin: tr / 2 - disc };
  }, [A]);

  const gd = useMemo(() => runGD(A, rule, L, mu, start, steps), [A, rule, L, mu, start, steps]);

  const fSurf = useCallback((x: number, y: number) => quad(A, x, y), [A]);
  const zs = 2.2 / (L * HALF * HALF); // la esquina (±2, ±2) cae como mucho a z = 2.2
  const zSurf = useCallback((x: number, y: number) => zs * quad(A, x, y), [A, zs]);

  const levels = useMemo(() => [0.04, 0.12, 0.3, 0.6, 1.1, 1.8].map((k) => 0.5 * L * k), [L]);

  const path3: Vec3[] = useMemo(() => gd.path.map(([x, y]) => [x, y, zs * quad(A, x, y) + 0.04] as Vec3), [gd, A, zs]);

  const clampWin = (p: Vec2): Vec2 => [Math.max(-HALF, Math.min(HALF, p[0])), Math.max(-HALF, Math.min(HALF, p[1]))];

  // factor teórico de contracción de f − f* por paso
  const theory = rule === 'invL' ? 1 - 1 / kappa : rule === 'opt' ? ((kappa - 1) / (kappa + 1)) ** 2 : ((kappa - 1) / (kappa + 1)) ** 2;

  const status =
    kappa < 1.05
      ? { tone: 'good' as const, text: en ? 'With $\\kappa = 1$ the contours are circles and the gradient points exactly to the minimum: with $\\eta = 1/L$ you arrive in one step.' : 'Con $\\kappa = 1$ las curvas de nivel son circunferencias y el gradiente apunta exactamente al mínimo: con $\\eta = 1/L$ llegas en un paso.' }
      : kappa > 25
        ? { tone: 'warn' as const, text: en ? 'With large $\\kappa$ the valley is narrow: the gradient points almost perpendicular to the bottom and descent zigzags. The number of steps grows like $\\kappa$.' : 'Con $\\kappa$ grande el valle es estrecho: el gradiente apunta casi perpendicular al fondo y el descenso zigzaguea. El número de pasos crece como $\\kappa$.' }
        : { tone: 'info' as const, text: en ? 'Rotate the bowl: the entries of $\\mat{A}$ change, but its eigenvalues and $\\kappa$ do not. Increase $L$ and watch the valley narrow.' : 'Gira el cuenco: las entradas de $\\mat{A}$ cambian, los autovalores y $\\kappa$ no. Estira $L$ y mira cómo el valle se estrecha.' };

  return (
    <Widget
      onReset={() => {
        setMu(1);
        setL(9);
        setDeg(30);
        setRule('invL');
        setSteps(20);
        setStart([-1.5, 1.2]);
      }}
      hint={en ? String.raw`Change $\mu$ and $L$ to stretch the bowl, rotate it, and drag the gradient-descent starting point across the contours.` : String.raw`Cambia $\mu$ y $L$ para estirar el cuenco, gíralo, y arrastra el punto de partida del descenso por gradiente sobre las curvas de nivel.`}
      controls={
        <>
          <Slider label="$\mu = \lambda_{\min}$" value={mu} min={0.1} max={3} step={0.05} onChange={setMu} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Slider label="$L = \lambda_{\max}$" value={Lraw} min={0.5} max={40} step={0.1} onChange={setL} format={(v) => num(Math.max(v, mu), 1)} color="var(--viz-8)" />
          <Slider label={en ? 'Axis rotation' : 'Giro de los ejes'} value={deg} min={0} max={180} step={1} onChange={setDeg} format={(v) => `${num(v, 0)}°`} />
          <Segmented<Rule>
            label={en ? 'Step' : 'Paso'}
            value={rule}
            onChange={setRule}
            options={(Object.keys(RULE_LABEL) as Rule[]).map((k) => ({ value: k, label: en && k === 'exact' ? 'exact line search' : RULE_LABEL[k] }))}
          />
          <Slider label={en ? 'Steps drawn' : 'Pasos dibujados'} value={steps} min={1} max={80} step={1} onChange={setSteps} format={(v) => num(v, 0)} />
        </>
      }
      readouts={
        <>
          <Readout label="$\kappa = L/\mu$" value={num(kappa, 2)} emphasis />
          <Readout label={en ? String.raw`$\lambda_{\max}(\mat{A}) / \lambda_{\min}(\mat{A})$ from entries` : String.raw`$\lambda_{\max}(\mat{A}) / \lambda_{\min}(\mat{A})$ desde las entradas`} value={num(eigCheck.lmax / eigCheck.lmin, 2)} />
          <Readout label="$\mat{A}$" value={`[${num(A[0][0], 2)}, ${num(A[0][1], 2)}; ${num(A[0][1], 2)}, ${num(A[1][1], 2)}]`} />
          <Readout label={en ? String.raw`Semiaxis ratio $\sqrt{\kappa}$` : String.raw`Razón entre semiejes $\sqrt{\kappa}$`} value={num(Math.sqrt(kappa), 2)} />
          <Readout label={en ? String.raw`Steps until $f \le 10^{-6} f(\vb{x}_0)$` : String.raw`Pasos hasta $f \le 10^{-6} f(\vb{x}_0)$`} value={gd.iters >= MAXIT ? `> ${MAXIT}` : String(gd.iters)} emphasis />
          <Readout label={en ? String.raw`Theoretical factor per step for $f - f^\star$` : String.raw`Factor teórico por paso de $f - f^\star$`} value={num(theory, 4)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {mounted ? (
            <Scene3D height={narrow ? 280 : 340} extent={2} camera={[4.6, -5.4, 4.2]} ariaLabel={en ? 'Surface z equals one half x transpose A x, with gradient descent trajectory' : 'Superficie z igual a un medio de x traspuesta A x, con la trayectoria del descenso por gradiente'}>
              <Surface f={zSurf} x={[-HALF, HALF]} y={[-HALF, HALF]} resolution={56} opacity={0.92} />
              <Curve3D points={path3} color={tk.viz[7]} width={3} />
              <Points3D points={path3.slice(0, 1)} color={tk.viz[0]} size={0.09} />
            </Scene3D>
          ) : (
            <div style={{ height: narrow ? 280 : 340 }} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-HALF, HALF]} y={[-HALF, HALF]} height={narrow ? 280 : 340} grid="major" xStep={1} yStep={1} ariaLabel={en ? 'Quadratic contours and gradient descent trajectory' : 'Curvas de nivel de la cuadrática y trayectoria del descenso por gradiente'}>
            <Contours f={fSurf} levels={levels} color="var(--viz-4)" width={1.5} />
            <Curve points={gd.path} color="var(--viz-8)" width={2} />
            <Draggable value={start} onChange={(p) => setStart(clampWin(p))} constrain={clampWin} color="var(--viz-1)" r={7} label="x_0" labelOffset={[0, -16]} name={en ? 'descent starting point' : 'punto de partida del descenso'} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'contours of $f$' : 'curvas de nivel de $f$', color: 'var(--viz-4)', kind: 'line' },
            { label: en ? 'gradient descent' : 'descenso por gradiente', color: 'var(--viz-8)', kind: 'line' },
            { label: en ? 'starting point $\\vb{x}_0$' : 'punto de partida $\\vb{x}_0$', color: 'var(--viz-1)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
