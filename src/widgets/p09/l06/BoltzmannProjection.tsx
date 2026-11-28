import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, Segment, Slider, Segmented, Readout, Callout, Legend, RichText, useNarrow } from '@/widgets/kit';
import { fx, logSumExp } from './lib';

/*
  Interactivo 1 de p09-l06: la mejora suave de la política como proyección.
  Pregunta: si el crítico Q(a) es fijo, ¿qué política maximiza E[Q] + αH y qué consigue una gaussiana?
  El lector cambia la temperatura y la altura del pico izquierdo. Ve la densidad de Boltzmann exp(Q/α)/Z (el óptimo
  sin restricciones) y la mejor gaussiana alcanzable por ascenso de gradiente desde una orilla. La diferencia entre la
  cota α log Z y el objetivo de la gaussiana es exactamente α·KL(π ‖ p_Q).
  Todo es analítico: Q es suma de dos campanas y un término cuadrático, y E_N[Q] tiene forma cerrada.
*/

const PEAKS = [
  { c: 1.2, w: 0.35 }, // pico derecho, altura 1
  { c: -1.3, w: 0.6 }, // pico izquierdo, altura h
];
const CURV = 0.05;

const qFun = (a: number, h: number) =>
  Math.exp(-((a - PEAKS[0].c) ** 2) / (2 * PEAKS[0].w ** 2)) + h * Math.exp(-((a - PEAKS[1].c) ** 2) / (2 * PEAKS[1].w ** 2)) - CURV * a * a;

/** E[Q(A)] con A ~ N(m, s²), en forma cerrada. */
function expectedQ(m: number, s: number, h: number) {
  const bump = (c: number, w: number) => (w / Math.sqrt(w * w + s * s)) * Math.exp(-((m - c) ** 2) / (2 * (w * w + s * s)));
  return bump(PEAKS[0].c, PEAKS[0].w) + h * bump(PEAKS[1].c, PEAKS[1].w) - CURV * (m * m + s * s);
}
const gaussEntropy = (s: number) => 0.5 * Math.log(2 * Math.PI * Math.E * s * s);
const objective = (m: number, s: number, h: number, alpha: number) => expectedQ(m, s, h) + alpha * gaussEntropy(s);

/** Ascenso de gradiente con búsqueda lineal en (m, log s): converge al óptimo local de la cuenca de partida. */
function fitGaussian(m0: number, h: number, alpha: number) {
  let m = m0;
  let l = Math.log(0.4);
  let J = objective(m, Math.exp(l), h, alpha);
  const e = 1e-5;
  for (let it = 0; it < 400; it++) {
    const gm = (objective(m + e, Math.exp(l), h, alpha) - objective(m - e, Math.exp(l), h, alpha)) / (2 * e);
    const gl = (objective(m, Math.exp(l + e), h, alpha) - objective(m, Math.exp(l - e), h, alpha)) / (2 * e);
    let t = 0.5;
    let improved = false;
    while (t > 1e-7) {
      const mn = m + t * gm;
      const ln = Math.min(LOG_S_MAX, Math.max(-4, l + t * gl));
      const Jn = objective(mn, Math.exp(ln), h, alpha);
      if (Jn > J) {
        m = mn;
        l = ln;
        J = Jn;
        improved = true;
        break;
      }
      t /= 2;
    }
    if (!improved || Math.hypot(gm, gl) < 1e-9) break;
  }
  return { m, s: Math.exp(l), J };
}

const GRID = Array.from({ length: 3201 }, (_, i) => -8 + (16 * i) / 3200);
// Rejilla ancha para log Z: con α grande, e^{Q/α} decae como una gaussiana de desviación √(10 α) ≈ 5.6 y una
// rejilla en ±8 perdería masa (la cota saldría por debajo del objetivo de la gaussiana, con KL «negativa»).
const Z_GRID = Array.from({ length: 32001 }, (_, i) => -80 + (160 * i) / 32000);
const LOG_S_MAX = 2.5;

export default function BoltzmannProjection({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logAlpha, setLogAlpha] = useState(Math.log10(0.3));
  const [h, setH] = useState(0.9);
  const [mode, setMode] = useState<'fit' | 'manual'>('fit');
  const [start, setStart] = useState<'right' | 'left'>('right');
  const [mm, setMm] = useState(0);
  const [ms, setMs] = useState(1);
  const narrow = useNarrow();
  const alpha = 10 ** logAlpha;

  const logZ = useMemo(() => {
    const dx = Z_GRID[1] - Z_GRID[0];
    return logSumExp(Z_GRID.map((a) => qFun(a, h) / alpha)) + Math.log(dx);
  }, [h, alpha]);
  const fits = useMemo(() => ({ right: fitGaussian(PEAKS[0].c, h, alpha), left: fitGaussian(PEAKS[1].c, h, alpha) }), [h, alpha]);

  const pol = mode === 'fit' ? fits[start] : { m: mm, s: ms, J: objective(mm, ms, h, alpha) };
  const other = fits[start === 'right' ? 'left' : 'right'];
  const EQ = expectedQ(pol.m, pol.s, h);
  const H = gaussEntropy(pol.s);
  const bound = alpha * logZ;
  const gap = bound - pol.J;
  const boltz = (a: number) => Math.exp(qFun(a, h) / alpha - logZ);
  const gauss = (a: number) => Math.exp(-0.5 * ((a - pol.m) / pol.s) ** 2) / (pol.s * Math.sqrt(2 * Math.PI));
  const yTop = useMemo(() => {
    let mx = 0;
    for (const a of GRID) if (Math.abs(a) <= 3) mx = Math.max(mx, boltz(a), gauss(a));
    return Math.min(4, mx * 1.12);
  }, [h, alpha, pol.m, pol.s]); // eslint-disable-line react-hooks/exhaustive-deps
  const twoBasins = Math.abs(fits.right.m - fits.left.m) > 0.3;
  const peakName = pol.m > 0.1 ? (en ? "right" : "derecho") : pol.m < -0.1 ? (en ? "left" : "izquierdo") : (en ? "between the peaks" : "entre los dos");

  const reset = () => {
    setLogAlpha(Math.log10(0.3));
    setH(0.9);
    setMode('fit');
    setStart('right');
    setMm(0);
    setMs(1);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Lower α until the Gaussian selects one peak, then raise it until the Gaussian covers both. Try the other starting peak and compare the fit." : "Baja α hasta que la gaussiana elija un pico y súbelo hasta que los cubra. Cambia de orilla de partida: ¿llegan al mismo sitio?"}
      controls={
        <>
          <Slider label={en ? "Temperature α" : "Temperatura α"} value={logAlpha} min={-1.7} max={0.5} step={0.01} onChange={setLogAlpha} format={(v) => fx(10 ** v, 3)} />
          <Slider label={en ? "Height of left peak h" : "Altura del pico izquierdo h"} value={h} min={0} max={1.5} step={0.01} onChange={setH} format={(v) => fx(v, 2)} />
          <Segmented label={en ? "Gaussian policy" : "Política gaussiana"} value={mode} options={[{ value: 'fit', label: (en ? "Fitted" : "Ajustada") }, { value: 'manual', label: 'Manual' }]} onChange={setMode} />
          {mode === 'fit' ? (
            <Segmented label={en ? "Starting peak" : "Empieza en el pico"} value={start} options={[{ value: 'right', label: (en ? "Right" : "Derecho") }, { value: 'left', label: (en ? "Left" : "Izquierdo") }]} onChange={setStart} />
          ) : (
            <>
              <Slider label={en ? "Mean m" : "Media m"} value={mm} min={-3} max={3} step={0.01} onChange={setMm} format={(v) => fx(v, 2)} color="var(--viz-2)" />
              <Slider label={en ? "Standard deviation s" : "Desviación s"} value={ms} min={0.05} max={2} step={0.01} onChange={setMs} format={(v) => fx(v, 2)} color="var(--viz-2)" />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="$\E_\pi[Q]$" value={fx(EQ, 3)} />
          <Readout label="$\alpha\,\Ent(\pi)$" value={fx(alpha * H, 3)} />
          <Readout label={en ? "Objective $J(\\pi)=\\E_\\pi[Q]+\\alpha\\Ent(\\pi)$" : "Objetivo $J(\\pi)=\\E_\\pi[Q]+\\alpha\\Ent(\\pi)$"} value={fx(pol.J, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Bound $\\alpha\\log Z$ (Boltzmann)" : "Cota $\\alpha\\log Z$ (Boltzmann)"} value={fx(bound, 3)} color="var(--viz-1)" />
          <Readout label={en ? "Gap $\\alpha\\,\\KL(\\pi\\,\\|\\,p_Q)$" : "Hueco $\\alpha\\,\\KL(\\pi\\,\\|\\,p_Q)$"} value={fx(gap, 4)} />
          {mode === 'fit' && <Readout label={en ? "Peak covered by the Gaussian" : "Pico que cubre la gaussiana"} value={peakName} />}
          {mode === 'fit' && twoBasins && (
            <Callout tone={other.J > pol.J + 1e-4 ? 'warn' : 'info'}>
              <RichText
                text={`${en ? 'From the other peak the fit ends at' : 'Desde la otra orilla el ajuste acaba en'} $m = ${fx(other.m, 2)}$ ${en ? 'with' : 'con'} $J = ${fx(other.J, 3)}$. ${
                  other.J > pol.J + 1e-4 ? (en ? "The other fit is better, so this fit is stuck at a local optimum." : "Es mejor: este ajuste está atascado en un óptimo local.") : (en ? "This is the better of the two local optima." : "Este es el mejor de los dos óptimos locales.")
                }`}
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={en ? "Fixed critic $Q(a)$" : "Crítico fijo $Q(a)$"} />
      </div>
      <Plot x={[-3, 3]} y={[-0.55, 1.65]} equal={false} height={narrow ? 130 : 150} grid="major" xStep={1} yStep={0.5} ticks ariaLabel={en ? "Q-function with two peaks over a continuous action" : "Función Q de una acción continua con dos picos"}>
        <FunctionGraph f={(a) => qFun(a, h)} color="var(--ink-2)" width={2.25} />
        <Segment from={[pol.m, -0.55]} to={[pol.m, 1.65]} color="var(--viz-2)" width={1.25} dashed opacity={0.8} />
      </Plot>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.25rem' }}>
        <RichText text={en ? "Densities over action $a$" : "Densidades sobre la acción $a$"} />
      </div>
      <Plot x={[-3, 3]} y={[0, yTop]} equal={false} height={narrow ? 170 : 210} grid="major" xStep={1} ticks ariaLabel={en ? "Boltzmann density and fitted Gaussian" : "Densidad de Boltzmann y gaussiana ajustada"}>
        <Region f={boltz} a={-3} b={3} color="var(--viz-1)" opacity={0.18} samples={400} />
        <FunctionGraph f={boltz} color="var(--viz-1)" width={2} samples={600} />
        <FunctionGraph f={gauss} color="var(--viz-2)" width={2.75} samples={600} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "Boltzmann $p_Q \\propto e^{Q/\\alpha}$: unconstrained optimum" : "Boltzmann $p_Q \\propto e^{Q/\\alpha}$: óptimo sin restricciones"), color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "Gaussian $\\pi = \\Normal(m, s^2)$" : "gaussiana $\\pi = \\Normal(m, s^2)$"), color: 'var(--viz-2)', kind: 'line' },
            { label: '$Q(a)$', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
