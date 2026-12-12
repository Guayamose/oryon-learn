import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, Draggable, PointMark, Segmented, Slider, Readout, Callout, RichText, Legend, Player, useStepper, clamp } from '@/widgets/kit';
import { num, panelTitle, fx, XBAR, cOf, reF, reGrad, reM } from './lib';

/*
  Interactivo 2 de m12-l09: EM como ascenso por coordenadas en F(q, θ).
  Modelo explícito (lib.ts): z_i ~ N(θ, 1), x_i | z_i ~ N(z_i, σ²), con media muestral x̄ = 2 (el EMV es θ* = x̄).
  La familia q_t = p(z | x, t) está indexada por un escalar t y contiene la posterior para cada θ, así que F(t, θ) = L(q_t, θ)
  es una función de dos variables: el paso E maximiza en t (lleva t a θ) y el paso M maximiza en θ (θ = c t + (1 − c) x̄).
  F es cuadrática con hessiano −[[1, −c], [−c, c]], c = σ²/(1 + σ²): EM converge con tasa exacta c.
*/

type Mode = 'partial' | 'grad';
type P = [number, number]; // [θ, t]
const DOM: [number, number] = [-1, 5];
const TOL = 1e-3;
const CAP = 400;
const LEVELS = [-0.01, -0.03, -0.1, -0.25, -0.5, -1, -2, -4, -7, -11, -16, -22];

function emPath(s2: number, p0: P, alpha: number, beta: number): P[] {
  const out: P[] = [p0];
  let [th, t] = p0;
  for (let k = 0; k < CAP; k++) {
    t = t + alpha * (th - t);
    out.push([th, t]);
    th = th + beta * (reM(s2, t) - th);
    out.push([th, t]);
    if (Math.hypot(th - XBAR, t - XBAR) < TOL) break;
  }
  return out;
}
function gradPath(s2: number, p0: P, eta: number): P[] {
  const out: P[] = [p0];
  let [th, t] = p0;
  for (let k = 0; k < CAP; k++) {
    const g = reGrad(s2, t, th);
    th += eta * g.dth;
    t += eta * g.dt;
    if (!Number.isFinite(th) || Math.abs(th) > 1e6) break;
    out.push([th, t]);
    if (Math.hypot(th - XBAR, t - XBAR) < TOL) break;
  }
  return out;
}

const clampP = (p: P): P => [clamp(p[0], DOM[0], DOM[1]), clamp(p[1], DOM[0], DOM[1])];

export default function FreeEnergyAscent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [s2, setS2] = useState(4);
  const [p0, setP0] = useState<P>([-0.5, 4.5]);
  const [mode, setMode] = useState<Mode>('grad');
  const [alpha, setAlpha] = useState(0.5);
  const [beta, setBeta] = useState(1);
  const [eta, setEta] = useState(0.6);

  const c = cOf(s2);
  const f = useMemo(() => (th: number, t: number) => reF(s2, t, th), [s2]);
  const em = useMemo(() => emPath(s2, p0, 1, 1), [s2, p0]);
  const alt = useMemo(() => (mode === 'grad' ? gradPath(s2, p0, eta) : emPath(s2, p0, alpha, beta)), [mode, s2, p0, eta, alpha, beta]);
  // iteraciones: en EM, un paso E más un paso M; en gradiente, un paso conjunto
  const emIt = (em.length - 1) / 2;
  const altIt = mode === 'grad' ? alt.length - 1 : (alt.length - 1) / 2;
  const altConv = Math.hypot(alt[alt.length - 1][0] - XBAR, alt[alt.length - 1][1] - XBAR) < TOL;

  // un movimiento del reproductor = medio paso de EM; el gradiente avanza un paso conjunto cada dos movimientos
  const total = Math.max(em.length, mode === 'grad' ? 2 * alt.length - 1 : alt.length);
  const st = useStepper(Math.min(total, 401), { interval: 140, startAtEnd: true });
  const showAll = () => {
    st.setPlaying(false);
    st.setStep(100000);
  };
  const step = Math.min(st.step, total - 1);
  const emShown = em.slice(0, Math.min(em.length, step + 1));
  const altShown = alt.slice(0, Math.min(alt.length, mode === 'grad' ? Math.floor(step / 2) + 1 : step + 1));

  // F a lo largo del camino alternativo: ¿baja alguna vez?
  let altDrop = 0;
  for (let i = 1; i < alt.length; i++) altDrop = Math.min(altDrop, f(alt[i][0], alt[i][1]) - f(alt[i - 1][0], alt[i - 1][1]));

  const lmax = (1 + c + Math.sqrt((1 - c) ** 2 + 4 * c * c)) / 2;
  const lmin = (1 + c - Math.sqrt((1 - c) ** 2 + 4 * c * c)) / 2;
  const gdBest = (lmax - lmin) / (lmax + lmin);
  const etaMax = 2 / lmax;

  const reset = () => {
    setS2(4);
    setP0([-0.5, 4.5]);
    setMode('grad');
    setAlpha(0.5);
    setBeta(1);
    setEta(0.6);
    showAll();
  };

  const altColor = 'var(--viz-2)';
  const curEm = emShown[emShown.length - 1];
  const curAlt = altShown[altShown.length - 1];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the starting point (θ₀, t₀). Play to see both paths at once. Increase σ² and watch the valley stretch." : "Arrastra el punto de partida (θ₀, t₀). Reproduce para ver los dos caminos a la vez. Sube σ² y mira cómo se alarga el valle."}
      controls={
        <>
          <Slider label={en ? "Observation noise $\\sigma^2$" : "Ruido de observación $\\sigma^2$"} value={s2} min={0.2} max={20} step={0.1} onChange={(v) => { setS2(v); showAll(); }} format={(v) => num(v, 1)} />
          <Segmented
            label={en ? "Compare EM with" : "Comparar EM con"}
            value={mode}
            onChange={(v) => { setMode(v); showAll(); }}
            options={[
              { value: 'grad', label: (en ? 'Joint gradient' : 'Gradiente conjunto') },
              { value: 'partial', label: (en ? 'Partial steps' : 'Pasos parciales') },
            ]}
          />
          {mode === 'grad' ? (
            <Slider label={en ? "Gradient step $\\eta$" : "Paso del gradiente $\\eta$"} value={eta} min={0.05} max={1.4} step={0.01} onChange={(v) => { setEta(v); showAll(); }} format={(v) => num(v, 2)} color={altColor} />
          ) : (
            <>
              <Slider label={en ? "E-step fraction $\\alpha$" : "Fracción del paso E $\\alpha$"} value={alpha} min={0.05} max={1} step={0.01} onChange={(v) => { setAlpha(v); showAll(); }} format={(v) => num(v, 2)} color={altColor} />
              <Slider label={en ? "M-step fraction $\\beta$" : "Fracción del paso M $\\beta$"} value={beta} min={0.05} max={1.9} step={0.01} onChange={(v) => { setBeta(v); showAll(); }} format={(v) => num(v, 2)} color={altColor} />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "EM rate $c = \\sigma^2/(1+\\sigma^2)$" : "Tasa de EM $c = \\sigma^2/(1+\\sigma^2)$"} value={num(c, 3)} emphasis color="var(--viz-1)" />
          <Readout label={en ? "EM iterations to $10^{-3}$" : "Iteraciones de EM hasta $10^{-3}$"} value={String(emIt)} color="var(--viz-1)" />
          <Readout label={mode === 'grad' ? (en ? 'Gradient steps to $10^{-3}$' : 'Pasos del gradiente hasta $10^{-3}$') : (en ? 'Partial iterations to $10^{-3}$' : 'Iteraciones parciales hasta $10^{-3}$')} value={altConv ? String(altIt) : `${en ? "more than" : "más de"} ${CAP}`} color={altColor} />
          {mode === 'grad' && <Readout label={en ? "Best fixed-step gradient rate" : "Mejor tasa del gradiente con paso fijo"} value={`${num(gdBest, 3)} (η = ${num(2 / (lmax + lmin), 2)})`} />}
          <Readout label={`${en ? "Largest decrease in $F$ along" : "Mayor bajada de $F$ en el camino"} ${mode === 'grad' ? (en ? "gradient path" : "del gradiente") : (en ? "partial path" : "parcial")}`} value={num(altDrop, 4)} color={altColor} />
          <Callout tone={altDrop < -1e-12 || !altConv ? 'warn' : 'info'}>
            <RichText
              text={en ? (mode === 'grad' && eta >= etaMax ? 'With η ≥ 2/λmax = ' + num(etaMax, 2) + ', gradient descent can oscillate or fail to converge; above the threshold it can decrease F. EM has no step size to tune.' : mode === 'grad' ? 'Each EM step exactly maximizes one coordinate. Even its best fixed step (rate ' + num(gdBest, 3) + ') cannot match EM’s rate (' + num(c, 3) + ') here.' : beta > 1 && altDrop < -1e-12 ? 'With β > 1 the M-step overshoots and can decrease F: the bound is no longer guaranteed to increase.' : beta > 1 ? 'With β > 1 the M-step overrelaxes and overshoots the maximum in θ, and may be faster while F does not decrease.' : 'A partial E-step moves q toward the posterior without reaching it, and a partial M-step improves θ without maximizing. If neither decreases F, the bound is nondecreasing; convergence needs additional conditions.') : (
                mode === 'grad' && eta >= etaMax
                  ? `Con $\\eta \\ge 2/\\lambda_{\\max} = ${num(etaMax, 2)}$ el gradiente puede oscilar o no converger; por encima del umbral puede bajar $F$. EM no tiene paso que ajustar.`
                  : mode === 'grad'
                    ? `Cada paso de EM es una maximización exacta en una coordenada. El gradiente, ni con su mejor paso fijo (tasa ${num(gdBest, 3)}), alcanza la tasa de EM (${num(c, 3)}) en este problema.`
                    : beta > 1 && altDrop < -1e-12
                      ? 'Con $\\beta > 1$ el paso M se pasa del máximo y llega a bajar $F$: la cota deja de estar garantizada como creciente.'
                      : beta > 1
                        ? 'Con $\\beta > 1$ el paso M sobrerrelaja: se pasa del máximo en $\\theta$, y puede ir más rápido mientras $F$ no baje.'
                        : 'Un paso E parcial acerca $q$ a la posterior sin alcanzarla, y un paso M parcial mejora $\\theta$ sin maximizar. Si ninguno baja $F$, la cota no disminuye; la convergencia necesita hipótesis adicionales.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Contours of $F(q_t, \\theta)$: $\\theta$ horizontally, the index $t$ of $q$ vertically" : "Curvas de nivel de $F(q_t, \\theta)$: $\\theta$ en horizontal, el índice $t$ de $q$ en vertical"} />
      </div>
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
      <Plot x={DOM} y={DOM} equal height={460} margin={{ left: 34, bottom: 30, top: 6, right: 8 }} xLabel={en ? "θ (M-step: horizontal)" : "θ (paso M: horizontal)"} yLabel={en ? "t (E-step: vertical)" : "t (paso E: vertical)"} ariaLabel={en ? "Free-energy contours with EM and alternative trajectories" : "Curvas de nivel de la energía libre con las trayectorias de EM y de la alternativa"}>
        <Contours f={f} levels={LEVELS} color="var(--ink-3)" width={0.9} resolution={110} />
        <Curve points={[[DOM[0], DOM[0]], [DOM[1], DOM[1]]]} color="var(--ink-2)" width={1.3} dashed />
        <Curve points={[[reM(s2, DOM[0]), DOM[0]], [reM(s2, DOM[1]), DOM[1]]]} color="var(--viz-3)" width={1.3} dashed />
        <Curve points={altShown} color={altColor} width={1.8} />
        <Curve points={emShown} color="var(--viz-1)" width={2.2} />
        <PointMark at={[XBAR, XBAR]} color="var(--ink)" r={4} />
        {altShown.length > 1 && <PointMark at={curAlt} color={altColor} r={4.5} />}
        {emShown.length > 1 && <PointMark at={curEm} color="var(--viz-1)" r={4.5} />}
        <Draggable value={p0} onChange={(v) => { setP0(clampP(v as P)); showAll(); }} color="var(--ink-2)" r={7} name={en ? "Starting point" : "Punto de partida"} snap={0.05} />
      </Plot>
      </div>
      <div style={{ margin: '0.45rem 0' }}>
        <Player stepper={st} label={(s) => `${en ? "move" : "movimiento"} ${s}`} />
      </div>
      <Legend
        items={[
          { label: 'EM: vertical (E), horizontal (M)', color: 'var(--viz-1)' },
          { label: mode === 'grad' ? (en ? 'joint gradient' : 'gradiente conjunto') : (en ? 'partial steps' : 'pasos parciales'), color: altColor },
          { label: (en ? '$t = \\theta$: $q$ is the posterior, $F = \\ell(\\theta)$' : '$t = \\theta$: $q$ es la posterior, $F = \\ell(\\theta)$'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? 'maximum of $F$ in $\\theta$ for each $t$ (M-step)' : 'máximo de $F$ en $\\theta$ para cada $t$ (paso M)'), color: 'var(--viz-3)', kind: 'dash' },
        ]}
      />
      <p style={{ ...panelTitle, fontWeight: 500, marginTop: '0.3rem' }}>
        <RichText text={en ? `Starting point $(\\theta_0, t_0) = (${fx(p0[0], 2)}, ${fx(p0[1], 2)})$. The maximum is at $(\\bar x, \\bar x) = (2, 2)$, the MLE.` : `Punto de partida $(\\theta_0, t_0) = (${fx(p0[0], 2)}, ${fx(p0[1], 2)})$. El máximo está en $(\\bar x, \\bar x) = (2, 2)$, el EMV.`} />
      </p>
    </Widget>
  );
}
