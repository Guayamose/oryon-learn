import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  num,
} from '@/widgets/kit';
import { NC_L, NC_DELTA, NC_X0, NC_MINS_1D, ncF, runNonconvex, sci, thin } from './lib';

/*
  Interactivo 1 de m06-l19: la cota de Ghadimi y Lan en directo.
  Pregunta: ¿qué garantiza SGD en una función L-suave no convexa, y cómo depende del paso?
  48 ejecuciones de SGD con ruido de varianza σ² recorren un paisaje separable con muchos mínimos locales. Debajo,
  la media de (1/T) Σ ‖∇f(x_k)‖² frente a T junto a la cota 2Δ/(ηT) + ηLσ²: las dos bajan como 1/T y se aplanan
  en un suelo proporcional a η. El lector descubre el compromiso del paso, el paso óptimo para un horizonte dado y
  que la cota habla de gradientes pequeños, no de mínimos globales.
*/

const K = 2000;
const R = 48;
const SEED = 7;
const LEVELS = [0.3, 0.9, 1.8, 2.8, 3.8, 4.8, 6, 7.5, 9, 11, 13.5, 16.5];
const PATH_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)'];
const LOG_ETA_MAX = Math.log10(1 / NC_L);

export default function NonconvexBound({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logEta, setLogEta] = useState(-1.3);
  const [sigma, setSigma] = useState(1.5);
  const [decay, setDecay] = useState(false);
  const narrow = useNarrow();
  const eta = Math.pow(10, logEta);

  const run = useMemo(() => runNonconvex(eta, sigma, K, R, SEED, decay), [eta, sigma, decay]);

  const bound = (T: number) => 2 * NC_DELTA / (eta * T) + eta * NC_L * sigma * sigma;
  const etaStar = sigma > 0 ? Math.min(1 / NC_L, Math.sqrt((2 * NC_DELTA) / (NC_L * K * sigma * sigma))) : 1 / NC_L;
  const measured = run.avg[K - 1];
  const bK = bound(K);

  const Ts = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i <= 240; i++) out.push(Math.max(1, Math.round(Math.pow(K, i / 240))));
    return Array.from(new Set(out));
  }, []);

  const series = [
    {
      name: en ? 'measured: mean of (1/T) Σ ‖∇f(x_k)‖²' : 'medido: media de (1/T) Σ ‖∇f(x_k)‖²',
      color: 'var(--viz-1)',
      points: Ts.map((T) => [T, run.avg[T - 1]] as [number, number]).filter(([, v]) => v > 0),
    },
    {
      name: en ? 'measured: instantaneous ‖∇f(x_T)‖²' : 'medido: ‖∇f(x_T)‖² instantáneo',
      color: 'var(--viz-4)',
      points: thin(Ts.map((T) => [T, run.inst[T - 1]] as [number, number]).filter(([, v]) => v > 0)),
    },
    ...(!decay
      ? [
          {
            name: en ? 'bound 2Δ/(ηT) + ηLσ²' : 'cota 2Δ/(ηT) + ηLσ²',
            color: 'var(--ink-2)',
            dashed: true,
            points: Ts.map((T) => [T, bound(T)] as [number, number]),
          },
        ]
      : []),
  ];

  const reset = () => {
    setLogEta(-1.3);
    setSigma(1.5);
    setDecay(false);
  };

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (decay) {
    status = {
      tone: 'info',
      text: en ? 'With $\\eta_k = \\eta/\\sqrt{1 + k/50}$ there is no floor: mean $\\norm{\\grad f}^2$ keeps decreasing, more slowly than $1/T$. This is the Robbins–Monro version of the bound.' : 'Con $\\eta_k = \\eta/\\sqrt{1 + k/50}$ no hay suelo: la media de $\\norm{\\grad f}^2$ sigue bajando, más despacio que $1/T$. Es la versión de Robbins y Monro de la misma cota.',
    };
  } else if (sigma === 0) {
    status = { tone: 'info', text: en ? 'Without noise this is gradient descent from lesson 8: the bound is $2\\Delta/(\\eta T)$ and the largest permitted step, $1/L$, is best.' : 'Sin ruido es el descenso por gradiente de la lección 8: la cota es $2\\Delta/(\\eta T)$ y conviene el mayor paso permitido, $1/L$.' };
  } else if (eta > 3 * etaStar) {
    status = { tone: 'warn', text: en ? `The floor $\\eta L\\sigma^2 = ${num(eta * NC_L * sigma * sigma, 3)}$ dominates: further iterations no longer reduce the average gradient at this step size. For $T = ${K}$, use $\\eta^\\star \\approx ${num(etaStar, 4)}$.` : `El suelo $\\eta L\\sigma^2 = ${num(eta * NC_L * sigma * sigma, 3)}$ domina: con este paso, más iteraciones ya no reducen el gradiente medio. Para $T = ${K}$ conviene $\\eta^\\star \\approx ${num(etaStar, 4)}$.` };
  } else if (eta < etaStar / 3) {
    status = { tone: 'warn', text: en ? `The term $2\\Delta/(\\eta T)$ dominates: the step is so small that it has not fallen by $T = ${K}$. The step balancing both terms is $\\eta^\\star \\approx ${num(etaStar, 4)}$.` : `El término $2\\Delta/(\\eta T)$ domina: el paso es tan pequeño que a $T = ${K}$ todavía no ha bajado. El paso que equilibra los dos términos es $\\eta^\\star \\approx ${num(etaStar, 4)}$.` };
  } else {
    status = { tone: 'good', text: en ? 'The step nearly balances both terms in the bound. See where the paths end: a small gradient does not mean a global minimum.' : 'Cerca del paso que equilibra los dos términos de la cota. Mira dónde terminan las trayectorias: gradiente pequeño no significa mínimo global.' };
  }

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move the step and noise. Compare the measured curve to the bound and see where paths end." : "Mueve el paso y el ruido. Compara la curva medida con la cota y mira dónde acaban las trayectorias."}
      controls={
        <>
          <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={logEta} min={-2.7} max={LOG_ETA_MAX} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 4)} color="var(--viz-1)" />
          <Slider label={en ? "Gradient noise $\\sigma$" : "Ruido $\\sigma$ del gradiente"} value={sigma} min={0} max={3} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Toggle label={en ? "Decreasing step" : "Paso decreciente"} checked={decay} onChange={setDecay} />
          <Button onClick={() => { setDecay(false); setLogEta(Math.log10(etaStar)); }} variant="primary" title={en ? "Minimize the bound for T = 2000" : "Minimiza la cota para T = 2000"}>
            {en ? 'Bound-optimal step' : 'Paso óptimo de la cota'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$L$ and $\\Delta = f(\\vb{x}_0) - f^\\star$" : "$L$ y $\\Delta = f(\\vb{x}_0) - f^\\star$"} value={`${num(NC_L, 1)}  ${en ? 'and' : 'y'}  ${num(NC_DELTA, 2)}`} />
          <Readout label={`${en ? 'Measured at' : 'Medido en'} $T = ${K}$`} value={sci(measured)} color="var(--viz-1)" emphasis />
          {!decay && <Readout label={`${en ? 'Bound at' : 'Cota en'} $T = ${K}$`} value={sci(bK)} color="var(--ink-2)" />}
          {!decay && sigma > 0 && <Readout label={en ? "Step minimizing the bound, $\\eta^\\star$" : "Paso que minimiza la cota, $\\eta^\\star$"} value={num(etaStar, 4)} />}
          <Readout label={en ? "Runs in the global minimum basin" : "Ejecuciones en la cuenca del mínimo global"} value={`${Math.round(run.globalFrac * 100)} %`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-10.5, 10.5]} y={[-6.6, 6.6]} height={narrow ? 240 : 420} grid={false} ticks={false} xStep={3} yStep={3} ariaLabel={en ? "Nonconvex landscape contours and SGD paths" : "Curvas de nivel del paisaje no convexo y trayectorias de SGD"}>
          <Contours f={ncF} levels={LEVELS} color="var(--viz-4)" width={1} />
          {NC_MINS_1D.flatMap((u) => NC_MINS_1D.filter((v) => Math.abs(v) < 6.6).map((v) => <PointMark key={`${u},${v}`} at={[u, v]} color="var(--ink-3)" r={2.5} hollow />))}
          {run.paths.map((p, i) => (
            <Curve key={i} points={p} color={PATH_COLORS[i % PATH_COLORS.length]} width={1.3} opacity={0.75} />
          ))}
          {run.finals.map((p, i) => (
            <PointMark key={`f${i}`} at={[Math.max(-10.4, Math.min(10.4, p[0])), Math.max(-6.5, Math.min(6.5, p[1]))]} color="var(--ink)" r={2.2} />
          ))}
          <PointMark at={NC_X0} color="var(--ink)" r={4.5} hollow />
          <PointMark at={[0, 0]} color="var(--ink-2)" r={5} hollow />
        </Plot>
        <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.2rem 0 0.5rem 0.25rem' }}>
          {en ? 'Large circle: start. Filled dots: endpoints of the 48 runs. Small circles: local minima.' : 'Círculo grande: inicio. Puntos llenos: final de las 48 ejecuciones. Círculos pequeños: mínimos locales.'}
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <LineChart
          height={narrow ? 210 : 240}
          series={series}
          x={{ label: en ? 'T (iterations)' : 'T (iteraciones)', log: true, domain: [1, K] }}
          y={{ label: en ? 'squared gradient' : 'gradiente al cuadrado', log: true, domain: [1e-2, 1e3] }}
        />
      </div>
    </Widget>
  );
}
