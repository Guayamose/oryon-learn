import { useMemo, useState, type ReactElement } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Contours, Curve, PointMark, usePlot, Slider, Segmented, Readout, Callout, RichText, LineChart, Player, useStepper, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { COL, px, sci, simulateCloud, stationary, stepAt, cloudMatrix, CLOUD_ANGLE, CLOUD_X0 } from './lib';

/*
  Interactivo 1 de m06-l18: la bola de ruido.
  Pregunta: ¿qué región ocupa SGD con paso constante y cómo la encoge un paso decreciente?
  Una nube de N = 300 partículas ejecuta SGD en paralelo sobre F(x) = ½ xᵀAx (autovalores 1 y 1/κ, eje girado)
  con gradiente ruidoso g = A x + ζ, ζ ~ N(0, σ²/B · I). Todas parten del mismo punto. El usuario mueve η, B y κ:
  la nube se estabiliza en una elipse cuya covarianza exacta es v_i = η σ²/(B λ_i (2 − η λ_i)), proporcional a η/B y
  alargada en la dirección de menor curvatura. Con el calendario η/(1 + η μ k) la nube colapsa sobre el óptimo como 1/k.
*/

const T = 300;
const N = 300;
const SIGMA = 1;
const BATCHES = [1, 2, 4, 8, 16, 32, 64, 128];
type Sched = 'const' | 'inv';

/** Elipse de covarianza (nσ) en el sistema de coordenadas de la figura. */
function ellipse(v: number[], nSigma: number): Vec2[] {
  const c = Math.cos(CLOUD_ANGLE);
  const s = Math.sin(CLOUD_ANGLE);
  const pts: Vec2[] = [];
  for (let i = 0; i <= 90; i++) {
    const t = (2 * Math.PI * i) / 90;
    const a = nSigma * Math.sqrt(v[0]) * Math.cos(t);
    const b = nSigma * Math.sqrt(v[1]) * Math.sin(t);
    pts.push([a * c - b * s, a * s + b * c]);
  }
  return pts;
}

function Particles({ pos, k }: { pos: Float32Array; k: number }) {
  const { sx, sy } = usePlot();
  const out: ReactElement[] = [];
  const base = k * N * 2;
  for (let i = 0; i < N; i++) {
    out.push(<circle key={i} cx={px(sx(pos[base + 2 * i]))} cy={px(sy(pos[base + 2 * i + 1]))} r={2.6} fill={COL.sgd} fillOpacity={0.5} />);
  }
  return <g>{out}</g>;
}

export default function NoiseBall({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logEta, setLogEta] = useState(-0.7);
  const [bi, setBi] = useState(2);
  const [logK, setLogK] = useState(1);
  const [sched, setSched] = useState<Sched>('const');
  const stepper = useStepper(T + 1, { interval: 45, startAtEnd: true });
  const narrow = useNarrow();

  const eta = Math.pow(10, logEta);
  const B = BATCHES[bi];
  const kappa = Math.pow(10, logK);
  const k = stepper.step;

  const sims = useMemo(
    () => ({
      const: simulateCloud({ eta, B, kappa, sigma: SIGMA, schedule: 'const', T, N, seed: 11 }),
      inv: simulateCloud({ eta, B, kappa, sigma: SIGMA, schedule: 'inv', T, N, seed: 11 }),
    }),
    [eta, B, kappa],
  );
  const cloud = sims[sched];
  const stat = useMemo(() => stationary(eta, B, kappa, SIGMA), [eta, B, kappa]);
  const [a11, a12, a22] = cloudMatrix(kappa);

  const floor = 1e-4;
  const ceil = 12;
  const clampV = (v: number) => Math.min(ceil, Math.max(floor, v));
  const seriesOf = (m: number[]) => m.map((v, i) => [i, clampV(v)] as [number, number]).filter((_, i) => i % 2 === 0 || i === T);
  const series = [
    { name: en ? 'constant step' : 'paso constante', color: COL.sgd, points: seriesOf(sims.const.msd) },
    { name: en ? 'decreasing step' : 'paso decreciente', color: COL.avg, points: seriesOf(sims.inv.msd) },
    { name: en ? 'theoretical plateau' : 'meseta teórica', color: 'var(--ink-3)', dashed: true, points: [[0, clampV(stat.total)], [T, clampV(stat.total)]] as [number, number][] },
  ];

  const etaK = stepAt(sched, eta, k, 1 / kappa);
  const measured = cloud.msd[k];
  const ell = useMemo(() => ellipse(stat.v, 1.5), [stat]);
  const levels = [0.05, 0.2, 0.5, 1, 1.8, 3, 4.6];
  const h = narrow ? 250 : 340;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (sched === 'inv') {
    status = { tone: 'good', text: en ? 'With $\\eta_k = \\eta/(1 + \\eta\\mu k)$, eventually $1/(\\mu k)$, the cloud closes on the optimum rather than stabilizing, and $\\mathbb{E}\\|\\mathbf{x}_k\\|^2$ eventually falls as $1/k$ (magenta curve). With large $\\kappa$ the step decreases slowly ($\\mu = 1/\\kappa$), delaying convergence.' : 'Con $\\eta_k = \\eta/(1 + \\eta\\mu k)$, que acaba en $1/(\\mu k)$, la nube ya no se estabiliza: se cierra sobre el óptimo, y $\\mathbb{E}\\|\\mathbf{x}_k\\|^2$ termina cayendo como $1/k$ (curva magenta). Con $\\kappa$ grande el paso tarda en bajar ($\\mu = 1/\\kappa$) y la nube tarda en cerrarse: el paso decreciente tiene que esperar.' };
  } else if (eta > 1) {
    status = { tone: 'warn', text: en ? 'With $\\eta > 1/L$ (here $L = 1$), the highest-curvature direction jumps across the valley each step. The method remains stable until $\\eta < 2/L$, but the radius grows superlinearly in $\\eta$.' : 'Con $\\eta > 1/L$ (aquí $L = 1$) la dirección de mayor curvatura salta de un lado al otro del valle en cada paso. El método sigue siendo estable hasta $\\eta < 2/L$, pero el radio crece de forma superlineal en $\\eta$.' };
  } else {
    status = { tone: 'info', text: en ? 'The theoretical plateau is $\\sum_i \\eta\\sigma^2 / (B\\lambda_i (2 - \\eta\\lambda_i))$. For small $\\eta$ it is proportional to $\\eta/B$: doubling the batch or halving the step halves the squared radius. The ellipse stretches along the flat direction ($\\lambda_i = 1/\\kappa$).' : 'La meseta teórica es $\\sum_i \\eta\\sigma^2 / (B\\lambda_i (2 - \\eta\\lambda_i))$. Para $\\eta$ pequeño es proporcional a $\\eta/B$: duplicar el lote o reducir el paso a la mitad reduce a la mitad el radio al cuadrado. La elipse se alarga a lo largo de la dirección plana ($\\lambda_i = 1/\\kappa$).' };
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLogEta(-0.7);
        setBi(2);
        setLogK(1);
        setSched('const');
        stepper.setPlaying(false);
        stepper.setStep(T);
      }}
      hint={en ? "Play to see the cloud leave the start and stabilize. Then reduce $\\eta$ or increase $B$ and compare the radius with the theoretical ellipse." : "Reproduce para ver cómo la nube sale del punto de partida y se estabiliza. Después reduce $\\eta$ o sube $B$ y compara el radio con la elipse teórica."}
      controls={
        <>
          <Slider label={en ? "Step $\\eta$ (with $L = 1$)" : "Paso $\\eta$ (con $L = 1$)"} value={logEta} min={-2} max={0.27} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 3)} color={COL.sgd} />
          <Slider label={en ? "Batch size $B$" : "Tamaño de lote $B$"} value={bi} min={0} max={BATCHES.length - 1} step={1} onChange={setBi} format={(v) => String(BATCHES[v])} color={COL.mini} />
          <Slider label={en ? "Condition number $\\kappa$" : "Número de condición $\\kappa$"} value={logK} min={0} max={2} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />
          <Segmented<Sched>
            label={en ? "Step schedule" : "Calendario del paso"}
            value={sched}
            onChange={setSched}
            options={[
              { value: 'const', label: en ? 'Constant' : 'Constante' },
              { value: 'inv', label: en ? 'Decreasing' : 'Decreciente' },
            ]}
          />
          <Player locale={locale} stepper={stepper} label={() => `k = ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\mathbb{E}\\|\\mathbf{x}_k\\|^2$ measured in cloud" : "$\\mathbb{E}\\|\\mathbf{x}_k\\|^2$ medido en la nube"} value={sci(measured)} color={COL.sgd} emphasis />
          <Readout label={en ? "Theoretical plateau (constant step $\\eta$)" : "Meseta teórica (paso constante $\\eta$)"} value={sci(stat.total)} />
          <Readout label={en ? "Current step $\\eta_k$" : "Paso actual $\\eta_k$"} value={num(etaK, 4)} />
          <Readout label={en ? "Plateau ÷ ($\\eta/B$)" : "Meseta ÷ ($\\eta/B$)"} value={num(stat.total / (eta / B), 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.05fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-3.4, 3.4]} y={[-2.5, 2.5]} height={h} grid={false} ticks={false} ariaLabel={en ? "SGD particle cloud over quadratic contours" : "Nube de partículas de SGD sobre las curvas de nivel de la cuadrática"}>
            <Contours f={(x, y) => 0.5 * (a11 * x * x + 2 * a12 * x * y + a22 * y * y)} levels={levels} color="var(--viz-4)" width={1} />
            <Curve points={ell} color={COL.truth} width={1.75} dashed />
            <Particles pos={cloud.pos} k={k} />
            <PointMark at={[0, 0]} color="var(--ink)" r={5} hollow />
            <PointMark at={CLOUD_X0} color="var(--ink-3)" r={4} label="x_0" labelOffset={[-14, -12]} />
          </Plot>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--ink-3)' }}>{en ? 'Dashed: theoretical covariance ellipse at 1.5 standard deviations (constant step).' : 'Trazos: elipse de covarianza teórica a 1.5 desviaciones típicas (paso constante).'}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart height={h} marker={k} series={series} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, T] }} y={{ label: en ? 'E‖x_k‖² (log scale)' : 'E‖x_k‖² (escala log)', log: true, domain: [floor, ceil] }} />
        </div>
      </div>
    </Widget>
  );
}
