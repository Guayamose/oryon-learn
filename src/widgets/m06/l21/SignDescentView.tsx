import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Polygon,
  Parametric,
  Slider,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  Player,
  useStepper,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, PlotText, bowlH, clamp, fmtSig, runBowl, type BowlParams } from './lib';

/*
  Interactivo 3 de m06-l21: Adam visto como signo.
  Pregunta: ¿qué dirección toma de verdad Adam, y por qué se mueve en diagonal?
  A la izquierda, un cuenco alargado f(θ) = ½ θᵀHθ (girable) con SGD, signSGD y Adam. A la derecha, la nube de las
  actualizaciones normalizadas de Adam, u_t = −Δθ_t/η, dentro de la bola unidad de ℓ∞. Al bajar β1, β2 y el ruido,
  la nube colapsa sobre las cuatro esquinas (±1, ±1): el paso de Adam tiende a η·sign(g).
*/

const T = 160;
const SEED = 5;
const START: Vec2 = [-2, 1.1];
const DEF = { beta1: 0.9, beta2: 0.999, sigma: 0.5, logK: 2, rot: 0, logEta: Math.log10(0.06), sgdFrac: 0.5 };

export default function SignDescentView({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [beta1, setBeta1] = useState(DEF.beta1);
  const [beta2, setBeta2] = useState(DEF.beta2);
  const [sigma, setSigma] = useState(DEF.sigma);
  const [logK, setLogK] = useState(DEF.logK);
  const [rot, setRot] = useState(DEF.rot);
  const [logEta, setLogEta] = useState(DEF.logEta);
  const [sgdFrac, setSgdFrac] = useState(DEF.sgdFrac);
  const narrow = useNarrow();

  const kappa = Math.pow(10, logK);
  const etaA = Math.pow(10, logEta);
  const P: BowlParams = { kappa, rot, sigma, beta1, beta2, etaAdam: etaA, etaSgd: (sgdFrac * 2) / kappa, T, seed: SEED, start: START };

  const runs = useMemo(
    () => ({ sgd: runBowl('sgd', P), sign: runBowl('sign', P), adam: runBowl('adam', P) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kappa, rot, sigma, beta1, beta2, etaA, sgdFrac],
  );

  const stepper = useStepper(T + 1, { interval: 45, startAtEnd: true });
  const k = stepper.step;

  const reset = () => {
    setBeta1(DEF.beta1);
    setBeta2(DEF.beta2);
    setSigma(DEF.sigma);
    setLogK(DEF.logK);
    setRot(DEF.rot);
    setLogEta(DEF.logEta);
    setSgdFrac(DEF.sgdFrac);
    stepper.setPlaying(false);
    stepper.setStep(T);
  };
  const toLimit = () => {
    setBeta1(0);
    setBeta2(0);
    setSigma(0);
  };

  const H = bowlH(kappa, rot);
  const f = (x: number, y: number) => 0.5 * (x * (H[0][0] * x + H[0][1] * y) + y * (H[1][0] * x + H[1][1] * y));
  const levels = useMemo(() => [0.01, 0.05, 0.15, 0.35, 0.7, 1.2, 2, 3.2, 5], []);

  const clip = (p: Vec2): Vec2 => [clamp(p[0], -9, 9), clamp(p[1], -9, 9)];
  const path = (pts: Vec2[]) => pts.slice(0, k + 1).map(clip);

  // estadísticas de las actualizaciones de Adam hasta el paso k
  const uk = runs.adam.u.slice(0, Math.max(1, k));
  const cosk = runs.adam.cosSign.slice(0, Math.max(1, k));
  const meanCos = cosk.reduce((a, b) => a + b, 0) / cosk.length;
  const nearCorner = uk.filter((u) => Math.max(Math.abs(Math.abs(u[0]) - 1), Math.abs(Math.abs(u[1]) - 1)) < 0.05).length / uk.length;
  const meanInf = uk.reduce((a, u) => a + Math.max(Math.abs(u[0]), Math.abs(u[1])), 0) / uk.length;

  const limit = beta1 === 0 && beta2 === 0 && sigma === 0;
  const statusEn = limit
    ? { tone: 'good' as const, text: 'With $\\beta_1 = \\beta_2 = 0$ and no noise, $\\hat m_t/\\sqrt{\\hat v_t} = g_t/\\abs{g_t} = \\operatorname{sign}(g_t)$: Adam and signSGD take exactly the same steps. Rotate the bowl: the sign only sees the axes.' }
    : nearCorner > 0.6
      ? { tone: 'good' as const, text: 'Most Adam updates already lie at the corners $(\\pm 1, \\pm 1)$: in this regime Adam is effectively sign descent.' }
      : sigma > 0.25
        ? { tone: 'info' as const, text: 'With noise, $\\hat v$ includes variance and steps shrink in low-signal coordinates: Adam is sign multiplied by an estimated signal-to-noise ratio. Reduce noise and the $\\beta$ values.' }
        : { tone: 'info' as const, text: 'Near the minimum, $\\hat v$ remembers larger past gradients and the step shrinks below 1. Reduce $\\beta_2$ to shorten that memory.' };
  const status = limit
    ? { tone: 'good' as const, text: 'Con $\\beta_1 = \\beta_2 = 0$ y sin ruido, $\\hat m_t/\\sqrt{\\hat v_t} = g_t/\\abs{g_t} = \\operatorname{sign}(g_t)$: Adam y signSGD dan exactamente los mismos pasos. Gira el cuenco: el signo solo mira los ejes.' }
    : nearCorner > 0.6
      ? { tone: 'good' as const, text: 'La mayoría de las actualizaciones de Adam ya están en las esquinas $(\\pm 1, \\pm 1)$: en este régimen Adam es, a todos los efectos, descenso por signo.' }
      : sigma > 0.25
        ? { tone: 'info' as const, text: 'Con ruido, $\\hat v$ incluye la varianza y el paso encoge en las coordenadas con poca señal: Adam es signo multiplicado por una estimación de la razón señal/ruido. Baja el ruido y las $\\beta$.' }
        : { tone: 'info' as const, text: 'Cerca del mínimo, $\\hat v$ recuerda gradientes pasados mayores y el paso se encoge por debajo de 1. Baja $\\beta_2$ para acortar esa memoria.' };

  const sqH = narrow ? 260 : 330;
  const mainH = narrow ? 250 : 340;
  const showCorners: Vec2[] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Lower $\\beta_1$, $\\beta_2$ and noise (or press “Limit”) and watch the Adam step cloud collapse to the corners. Rotate the bowl to see what the sign misses." : "Baja $\\beta_1$, $\\beta_2$ y el ruido (o pulsa «Límite») y mira cómo la nube de pasos de Adam colapsa en las esquinas. Gira el cuenco para ver qué pierde el signo."}
      controls={
        <>
          <Slider label="$\beta_1$" value={beta1} min={0} max={0.99} step={0.01} onChange={setBeta1} format={(v) => num(v, 2)} color={COL.adam} />
          <Slider label="$\beta_2$" value={beta2} min={0} max={0.999} step={0.001} onChange={setBeta2} format={(v) => num(v, 3)} color={COL.adam} />
          <Slider label={en ? "Gradient noise $\\sigma$" : "Ruido del gradiente $\\sigma$"} value={sigma} min={0} max={2} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <Slider label={en ? "Elongation $\\kappa$" : "Alargamiento $\\kappa$"} value={logK} min={0} max={2.5} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />
          <Slider label={en ? "Bowl rotation" : "Giro del cuenco"} value={rot} min={0} max={90} step={1} onChange={setRot} format={(v) => `${num(v, 0)}°`} />
          <Slider label={en ? "Adam and signSGD rate $\\eta$" : "Tasa $\\eta$ de Adam y signSGD"} value={logEta} min={-2} max={-0.5} step={0.01} onChange={setLogEta} format={(v) => fmtSig(Math.pow(10, v), 2)} />
          <Slider label={en ? "SGD rate, in units of $2/\\kappa$" : "Tasa de SGD, en unidades de $2/\\kappa$"} value={sgdFrac} min={0.05} max={1.2} step={0.01} onChange={setSgdFrac} format={(v) => num(v, 2)} color={COL.sgd} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={toLimit} title={en ? "β1 = β2 = 0 with no noise" : "β1 = β2 = 0 y sin ruido"}>
              {en ? 'Limit' : 'Límite'}
            </Button>
            <Button onClick={() => { setBeta1(0.9); setBeta2(0.999); }}>{en ? 'Default β' : 'β por defecto'}</Button>
          </div>
          <Player locale={locale} stepper={stepper} label={() => `${en ? 'step' : 'paso'} ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean cosine with $\\operatorname{sign}(g)$" : "Coseno medio con $\\operatorname{sign}(g)$"} value={num(meanCos, 3)} color={COL.adam} emphasis />
          <Readout label={en ? "Steps at a corner" : "Pasos en una esquina"} value={`${num(100 * nearCorner, 0)} %`} color={COL.adam} emphasis />
          <Readout label={en ? "Mean $\\norm{u_t}_\\infty$" : "Media de $\\norm{u_t}_\\infty$"} value={num(meanInf, 3)} color={COL.adam} />
          <Readout label="$f$, SGD" value={fmtSig(runs.sgd.f[k])} color={COL.sgd} />
          <Readout label="$f$, signSGD" value={fmtSig(runs.sign.f[k])} color={COL.sign} />
          <Readout label="$f$, Adam" value={fmtSig(runs.adam.f[k])} color={COL.adam} />
          <Callout tone={(en ? statusEn : status).tone}>
            <RichText text={(en ? statusEn : status).text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>{en ? 'Trajectories in the bowl' : 'Trayectorias en el cuenco'}</div>
          <Plot x={[-2.3, 2.3]} y={[-1.45, 1.45]} height={mainH} grid={false} ticks={false} ariaLabel={en ? "Bowl contours and trajectories of SGD, signSGD and Adam" : "Curvas de nivel del cuenco y trayectorias de SGD, signSGD y Adam"}>
            <Contours f={f} levels={levels} color="var(--ink-3)" width={0.9} />
            <Curve points={path(runs.sgd.pts)} color={COL.sgd} width={1.6} opacity={0.85} />
            <Curve points={path(runs.adam.pts)} color={COL.adam} width={2.2} opacity={0.9} />
            <Curve points={path(runs.sign.pts)} color={COL.sign} width={1.4} />
            <PointMark at={clip(runs.sgd.pts[k])} color={COL.sgd} r={4} />
            <PointMark at={clip(runs.sign.pts[k])} color={COL.sign} r={4} />
            <PointMark at={clip(runs.adam.pts[k])} color={COL.adam} r={4.5} />
            <PointMark at={[0, 0]} color={COL.truth} r={5} hollow />
            <PointMark at={START} color="var(--ink)" r={3.5} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: 'SGD', color: COL.sgd },
                { label: 'signSGD', color: COL.sign },
                { label: 'Adam', color: COL.adam },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Adam steps, $u_t = -\\Delta\\theta_t/\\eta$" : "Pasos de Adam, $u_t = -\\Delta\\theta_t/\\eta$"} />
          </div>
          <Plot x={[-1.35, 1.35]} y={[-1.35, 1.35]} height={sqH} grid={false} ticks={false} ariaLabel={en ? "Normalized Adam updates inside the infinity-norm unit ball" : "Actualizaciones normalizadas de Adam dentro de la bola unidad de la norma infinito"}>
            <Polygon
              points={[
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
              ]}
              fill="var(--viz-2)"
              fillOpacity={0.05}
              stroke="var(--ink-3)"
              width={1}
            />
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
            {uk.map((u, i) => (
              <PointMark key={`p${i}`} at={[clamp(u[0], -1.3, 1.3), clamp(u[1], -1.3, 1.3)]} color={COL.adam} r={i === uk.length - 1 ? 4.5 : 2.6} />
            ))}
            {showCorners.map((c, i) => (
              <PointMark key={`c${i}`} at={c} color={COL.sign} r={6.5} hollow />
            ))}
            <PlotText at={[0, -1.22]} style={{ fontWeight: 500, fontSize: 11 }}>
              {en ? 'ℓ∞ unit ball' : 'bola unidad de ℓ∞'}
            </PlotText>
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
