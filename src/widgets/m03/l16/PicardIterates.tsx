import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  InfiniteLine,
  Segmented,
  Slider,
  Readout,
  Legend,
  Callout,
  RichText,
  LiveTex,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { num, tn, sci, PlotText } from './lib';

/*
  Interactivo 2 de m03-l16: iteraciones de Picard.
  Pregunta: ¿qué intervalo garantiza la demostración y qué intervalo hay de verdad?
  Se iteran φ_{k+1}(t) = x₀ + ∫₀ᵗ f(φ_k(s)) ds con aritmética exacta de polinomios (los tres campos son polinómicos en x).
  Para x' = λx las iteraciones son los polinomios de Taylor de e^{λt} y convergen en todo intervalo, mientras que el teorema
  solo garantiza h < 1/|λ|. Para x' = x² y x' = 1 + x² el rectángulo [x₀ − b, x₀ + b] da M y L, y el intervalo garantizado
  es h < mín(b/M, 1/L), muy inferior al intervalo real (hasta la explosión). El lector elige h y b, y ve el error medido
  frente a la cota de Banach q^k/(1 − q)·‖φ₁ − φ₀‖ con q = hL.
*/

type Key = 'lin' | 'sq' | 'tan';
const K = 10;
const MAXDEG = 1100;

interface Prob {
  /** f(x) = c0 + c1 x + c2 x² */
  c: [number, number, number];
  x0: number;
  T: number;
  exact: (t: number, lam: number) => number;
  /** instante de explosión de la solución exacta */
  blow: number;
}

const PROBS: Record<Key, Prob> = {
  lin: { c: [0, 1, 0], x0: 1, T: 2, exact: (t, lam) => Math.exp(lam * t), blow: Infinity },
  sq: { c: [0, 0, 1], x0: 1, T: 1.5, exact: (t) => 1 / (1 - t), blow: 1 },
  tan: { c: [1, 0, 1], x0: 0, T: 1.8, exact: (t) => Math.tan(t), blow: Math.PI / 2 },
};

/** producto de polinomios (coeficientes crecientes) truncado al grado maxDeg */
function pmul(a: number[], b: number[]): number[] {
  const n = Math.min(a.length + b.length - 1, MAXDEG + 1);
  const out = new Array(n).fill(0);
  for (let i = 0; i < a.length; i++) {
    if (a[i] === 0) continue;
    for (let j = 0; j < b.length && i + j < n; j++) out[i + j] += a[i] * b[j];
  }
  return out;
}

/** φ_{k+1} = x₀ + ∫₀ᵗ (c0 + c1 φ_k + c2 φ_k²) ds, exacto en coeficientes */
function picardStep(phi: number[], c: [number, number, number], x0: number): number[] {
  const g = pmul(phi, phi).map((v) => v * c[2]);
  const len = Math.max(g.length, phi.length, 1);
  const integrand = new Array(len).fill(0);
  for (let i = 0; i < len; i++) integrand[i] = (g[i] ?? 0) + c[1] * (phi[i] ?? 0) + (i === 0 ? c[0] : 0);
  const out = new Array(Math.min(len + 1, MAXDEG + 1)).fill(0);
  out[0] = x0;
  for (let i = 0; i < out.length - 1; i++) out[i + 1] = integrand[i] / (i + 1);
  return out;
}

const horner = (p: number[], t: number) => p.reduceRight((acc, ci) => acc * t + ci, 0);

/** M, L y el máximo de h admisible en el rectángulo |x − x₀| ≤ b */
function boxConstants(key: Key, lam: number, b: number) {
  if (key === 'lin') return { M: NaN, L: Math.abs(lam), hmax: 1 / Math.max(Math.abs(lam), 1e-9) };
  const { c, x0 } = PROBS[key];
  const xs = [x0 - b, x0 + b];
  const f = (x: number) => c[0] + c[1] * x + c[2] * x * x;
  const M = Math.max(Math.abs(f(xs[0])), Math.abs(f(xs[1])), x0 - b < 0 && x0 + b > 0 ? Math.abs(f(0)) : 0);
  const L = 2 * Math.max(Math.abs(xs[0]), Math.abs(xs[1]));
  return { M, L, hmax: Math.min(b / M, 1 / L) };
}

function bestBox(key: Key) {
  let best = { b: 0.01, h: 0 };
  for (let b = 0.02; b <= 6; b += 0.02) {
    const { hmax } = boxConstants(key, 1, b);
    if (hmax > best.h) best = { b, h: hmax };
  }
  return best;
}

const SOLID = { lin: 'x\' = \\lambda x,\\ x(0) = 1', sq: 'x\' = x^2,\\ x(0) = 1', tan: 'x\' = 1 + x^2,\\ x(0) = 0' } as const;

export default function PicardIterates({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('sq');
  const [lam, setLam] = useState(1.5);
  const [b, setB] = useState(1);
  const [h, setH] = useState(0.2);
  const stepper = useStepper(K + 1, { interval: 650, startAtEnd: true });
  const k = stepper.step;
  const P = PROBS[key];

  // iterados exactos (coeficientes); para x' = λx el campo es c1 = λ
  const iters = useMemo(() => {
    const c: [number, number, number] = key === 'lin' ? [0, lam, 0] : P.c;
    const out: number[][] = [[P.x0]];
    for (let i = 0; i < K; i++) out.push(picardStep(out[i], c, P.x0));
    return out;
  }, [key, lam, P]);

  const T = key === 'lin' ? 3 / Math.max(Math.abs(lam), 1.5) : P.T;
  const exact = (t: number) => P.exact(t, lam);
  const { M, L, hmax } = boxConstants(key, lam, b);
  const best = useMemo(() => (key === 'lin' ? { b: 0, h: 1 / Math.max(Math.abs(lam), 1e-9) } : bestBox(key)), [key, lam]);
  const hEff = Math.min(h, T);
  const q = hEff * L;
  const guaranteed = key === 'lin' ? q < 1 : hEff * M <= b + 1e-12 && q < 1;
  // medición del error en [0, hEff] y en un intervalo mucho mayor donde la solución aún existe
  const wide = key === 'lin' ? T : 0.9 * P.blow;
  const supErr = (phi: number[], tEnd: number) => {
    let m = 0;
    for (let i = 0; i <= 120; i++) {
      const t = (tEnd * i) / 120;
      m = Math.max(m, Math.abs(horner(phi, t) - exact(t)));
    }
    return m;
  };
  const errNear = iters.map((p) => supErr(p, hEff));
  const errWide = iters.map((p) => supErr(p, wide));
  const f0 = P.c[0] + P.c[1] * P.x0 + P.c[2] * P.x0 * P.x0;
  const first = key === 'lin' ? Math.abs(lam * P.x0) * hEff : Math.abs(f0) * hEff;
  const floor = 1e-12;
  const ptsOf = (e: number[]): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i < e.length; i++) {
      if (!(e[i] > floor)) break;
      out.push([i, Math.min(e[i], 1e3)]);
    }
    return out;
  };
  const bound: [number, number][] = [];
  // la cota de Banach solo vale con las hipótesis del teorema (autoaplicación y contracción)
  if (guaranteed && first > 0) for (let i = 1; i <= K; i++) bound.push([i, Math.min(1e3, (q ** i / (1 - q)) * first)]);

  // ventana del dibujo
  const yMax = key === 'lin' ? (lam > 0 ? Math.min(22, Math.max(2, Math.exp(lam * T) * 1.1)) : 2.5) : key === 'sq' ? 8 : 7;
  const yMin = key === 'lin' ? (lam > 0 ? -0.08 * yMax : -2.5) : -0.5;
  const phiK = iters[k];
  const curveOf = (phi: number[]): Vec2[] => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const t = (T * i) / 240;
      const v = horner(phi, t);
      pts.push([t, Math.abs(v) < 1e6 ? v : NaN]);
    }
    return pts;
  };
  const exactPts = useMemo(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const t = (T * i) / 240;
      const v = exact(t);
      // más allá de la explosión la fórmula sigue dando valores (otra rama), pero ya no es la solución
      pts.push([t, t < P.blow && Number.isFinite(v) && Math.abs(v) < 1e3 ? v : NaN]);
    }
    return pts;
  }, [key, lam, T]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (v: Key) => {
    setKey(v);
    if (v === 'lin') {
      setLam(1.5);
      setH(0.6);
    } else {
      setB(1);
      setH(0.2);
    }
    stepper.setPlaying(false);
    stepper.setStep(K);
  };

  const bandOk = guaranteed;
  const bandColor = bandOk ? ROLE.e2 : ROLE.v;
  // h por debajo de la explosión: más allá no hay solución con la que comparar
  const hMaxSlider = key === 'lin' ? T : Math.min(T, 0.95 * P.blow);
  const taylor = key === 'lin' ? `\\varphi_{${k}}(t) = \\sum_{j=0}^{${k}} \\frac{(${tn(lam, 1)}\\,t)^j}{j!}` : null;

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setKey('sq');
        setLam(1.5);
        setB(1);
        setH(0.2);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={en ? "Play the iterates. Extend $h$ beyond the guaranteed interval and see whether iteration stops converging or only loses its guarantee." : "Reproduce los iterados. Alarga $h$ más allá de lo garantizado y mira si la iteración deja de converger o solo deja de estar garantizada."}
      controls={
        <>
          <Segmented
            label={en ? "Problem" : "Problema"}
            value={key}
            options={[
              { value: 'lin' as Key, label: "x' = λx" },
              { value: 'sq' as Key, label: "x' = x²" },
              { value: 'tan' as Key, label: "x' = 1 + x²" },
            ]}
            onChange={choose}
          />
          {key === 'lin' ? (
            <Slider label={en ? "Lipschitz constant $L = |\\lambda|$ ($\\lambda$)" : "Constante de Lipschitz $L = |\\lambda|$ ($\\lambda$)"} value={lam} min={-3} max={3} step={0.1} onChange={setLam} format={(v) => num(v, 1)} color={ROLE.e1} />
          ) : (
            <Slider label={en ? "Rectangle half-width, $b$" : "Mitad del rectángulo, $b$"} value={b} min={0.1} max={3} step={0.05} onChange={setB} format={(v) => num(v, 2)} color={ROLE.e1} />
          )}
          <Slider label={en ? "Contraction interval $[0, h]$" : "Intervalo $[0, h]$ de la contracción"} value={h} min={0.05} max={hMaxSlider} step={0.01} onChange={setH} format={(v) => num(v, 2)} color={ROLE.e2} />
          <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
          <LiveTex tex={SOLID[key]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Error of $\\varphi_k$ on $[0, h]$" : "Error de $\\varphi_k$ en $[0, h]$"} value={sci(errNear[k], 1)} emphasis />
          <Readout label="$q = hL$" value={num(q, 2)} />
          {key !== 'lin' && <Readout label={en ? "$M$, $L$ in the rectangle" : "$M$, $L$ en el rectángulo"} value={`${num(M, 2)}, ${num(L, 2)}`} />}
          <Readout label={en ? "Maximum guaranteed $h$" : "$h$ máximo garantizado"} value={key === 'lin' ? (Math.abs(lam) < 1e-9 ? '∞' : num(1 / Math.abs(lam), 2)) : num(hmax, 3)} />
          {key !== 'lin' && <Readout label={en ? "Optimum over $b$" : "Óptimo sobre $b$"} value={`${num(best.h, 2)} ${en ? 'with' : 'con'} b = ${num(best.b, 2)}`} />}
          <Readout label={en ? "Actual interval of existence" : "Intervalo real de existencia"} value={Number.isFinite(P.blow) ? `[0, ${num(P.blow, 3)})` : (en ? 'entire real line' : 'toda la recta')} />
          <Callout tone={bandOk ? 'good' : 'warn'}>
            <RichText
              text={
                bandOk
                  ? (en ? 'The assumptions hold ($hM \\le b$ and $hL < 1$): $\\mathcal{T}$ is a contraction and error decreases at least as fast as $q^k$.' : 'Se cumplen las hipótesis ($hM \\le b$ y $hL < 1$): $\\mathcal{T}$ es una contracción y el error cae al menos como $q^k$.')
                  : key === 'lin'
                    ? (en ? '$hL \\ge 1$: the theorem no longer guarantees anything, but iteration still converges (the iterates are Taylor polynomials).' : '$hL \\ge 1$: el teorema ya no garantiza nada, pero la iteración sigue convergiendo (los iterados son polinomios de Taylor).')
                    : (en ? 'Outside the guarantee: either $h > b/M$ (iterates may leave the rectangle) or $hL \\ge 1$ (no contraction). The Banach bound disappears, but watch the error: it keeps falling.' : 'Fuera de lo garantizado: o $h > b/M$ (los iterados pueden salir del rectángulo) o $hL \\ge 1$ (no hay contracción). La cota de Banach desaparece, pero mira el error: sigue bajando.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, T]} y={[yMin, yMax]} equal={false} aspect={narrow ? 0.85 : 0.78} grid={false} xLabel="t" yLabel="x" margin={{ left: 32, bottom: 26, top: 10, right: 12 }} ariaLabel={en ? "Picard iterates and exact solution" : "Iterados de Picard y solución exacta"}>
            <Polygon
              points={[
                [0, yMin],
                [hEff, yMin],
                [hEff, yMax],
                [0, yMax],
              ]}
              fill={bandColor}
              fillOpacity={0.14}
            />
            {Number.isFinite(P.blow) && P.blow < T && <InfiniteLine point={[P.blow, 0]} direction={[0, 1]} color={ROLE.truth} width={1.5} dashed />}
            {iters.slice(0, k).map((p, i) => (
              <Curve key={i} points={curveOf(p)} color={ROLE.u} width={1.4} opacity={0.18 + (0.5 * i) / Math.max(1, k)} />
            ))}
            <Curve points={exactPts} color={ROLE.truth} width={2.2} dashed />
            <Curve points={curveOf(phiK)} color={ROLE.w} width={3} />
            {Number.isFinite(P.blow) && P.blow < T && (
              <PlotText at={[P.blow, yMax * 0.86]} anchor="end" offset={[-12, 0]}>
                {`${en ? 'blow-up' : 'explosión'} t* = ${num(P.blow, 2)}`}
              </PlotText>
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 230 : 280}
            marker={k}
            series={[
              { name: en ? 'error on $[0, h]$' : 'error en $[0, h]$', points: ptsOf(errNear), color: ROLE.w },
              { name: Number.isFinite(P.blow) ? (en ? 'error on $[0, 0.9\\,t^*]$' : 'error en $[0, 0.9\\,t^*]$') : (en ? 'error on $[0, T]$' : 'error en $[0, T]$'), points: ptsOf(errWide), color: ROLE.u },
              ...(bound.length ? [{ name: en ? 'Banach bound $q^k\\|\\varphi_1 - \\varphi_0\\|/(1 - q)$' : 'cota de Banach $q^k\\|\\varphi_1 - \\varphi_0\\|/(1 - q)$', points: bound, color: ROLE.truth, dashed: true }] : []),
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
            y={{ label: en ? 'sup distance to solution' : 'distancia sup a la solución', log: true, domain: [floor, 1e3] }}
          />
        </div>
      </div>
      {taylor && (
        <div style={{ marginTop: '0.4rem' }}>
          <LiveTex tex={taylor} />
        </div>
      )}
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'current iterate $\\varphi_k$' : 'iterado $\\varphi_k$ actual', color: ROLE.w, kind: 'line' },
            { label: en ? 'previous iterates' : 'iterados anteriores', color: ROLE.u, kind: 'line' },
            { label: en ? 'exact solution' : 'solución exacta', color: ROLE.truth, kind: 'dash' },
            { label: bandOk ? (en ? 'guaranteed interval $[0, h]$' : 'intervalo $[0, h]$ garantizado') : (en ? 'requested interval $[0, h]$' : 'intervalo $[0, h]$ pedido'), color: bandColor, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
