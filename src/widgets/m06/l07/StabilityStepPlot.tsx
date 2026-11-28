import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Draggable,
  PointMark,
  Polygon,
  InfiniteLine,
  LineChart,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  VIZ,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, fnum, rho, stepsTo } from './lib';

/*
  Interactivo 3 de m06-l07: el mapa de estabilidad del paso.
  Pregunta: dado el espectro de la hessiana, ¿qué paso fijo es mejor, cuál es el límite y cuánto cuesta el mal
  condicionamiento?
  El lector arrastra los autovalores sobre una recta (2 a 4) y un punto sobre la curva ρ(η) = max_i |1 − ηλ_i|. Se ven las
  rectas |1 − ηλ_i| de cada autovalor, su envolvente, el límite 2/L, el paso óptimo 2/(μ + L) y su tasa (κ − 1)/(κ + 1).
  A la derecha, los pasos necesarios para reducir el error por 10⁻⁶ en función de κ, con η = 1/L y con el óptimo.
*/

const LAMS0 = [1, 3, 6, 10];
const ETA0 = 0.15;

export default function StabilityStepPlot({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lams, setLams] = useState<number[]>(LAMS0);
  const [count, setCount] = useState<'2' | '3' | '4'>('4');
  const [eta, setEta] = useState(ETA0);
  const narrow = useNarrow();

  const n = Number(count);
  const act = lams.slice(0, n);
  const mu = Math.min(...act);
  const L = Math.max(...act);
  const kappa = L / mu;
  const etaOpt = 2 / (mu + L);
  const rhoOpt = (kappa - 1) / (kappa + 1);
  const etaMax = 3 / L;
  const rhoEta = rho(eta, act);
  const nEta = stepsTo(rhoEta);
  const nOpt = stepsTo(rhoOpt);
  const nInvL = stepsTo(1 - 1 / kappa);

  const setLam = (i: number, v: number) => setLams((prev) => prev.map((x, j) => (j === i ? v : x)));
  const clampEta = (p: Vec2): Vec2 => {
    const x = Math.max(0, Math.min(etaMax, p[0]));
    return [x, rho(x, act)];
  };

  const kappas = useMemo(() => Array.from({ length: 61 }, (_, i) => 10 ** (i / 20)), []);
  const optSeries = kappas.map((k) => [k, stepsTo((k - 1) / (k + 1)) || 1] as [number, number]);
  const invLSeries = kappas.map((k) => [k, k <= 1 ? 1 : stepsTo(1 - 1 / k)] as [number, number]);

  const unstable = eta >= 2 / L;
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (unstable) {
    tone = 'warn';
    msg = `$\\eta \\ge 2/L = ${fnum(2 / L, 3)}$: the largest eigenvalue gives $\\abs{1 - \\eta L} \\ge 1$ and the error does not contract in that direction.`;
  } else if (Math.abs(eta - etaOpt) < 0.02 * etaOpt) {
    tone = 'good';
    msg = `You are at the optimal step $2/(\\mu + L)$: the mode for $\\mu$ and that for $L$ contract by the same factor $${fnum(rhoOpt, 3)}$, one with sign $+$ and the other with $-$.`;
  } else if (eta < etaOpt) {
    msg = `To the left of the optimum, the slow mode dominates, $1 - \\eta\\mu$. Increasing $\\eta$ improves $\\rho$ up to $2/(\\mu + L) = ${fnum(etaOpt, 3)}$.`;
  } else {
    msg = `To the right of the optimum, the fast mode dominates, $\\eta L - 1$. Increasing $\\eta$ worsens $\\rho$ and from $2/L$ onward the method diverges.`;
  }
  } else {
  if (unstable) {
    tone = 'warn';
    msg = `$\\eta \\ge 2/L = ${fnum(2 / L, 3)}$: el autovalor mayor da $\\abs{1 - \\eta L} \\ge 1$ y el error no se contrae en esa dirección.`;
  } else if (Math.abs(eta - etaOpt) < 0.02 * etaOpt) {
    tone = 'good';
    msg = `Estás en el paso óptimo $2/(\\mu + L)$: el modo de $\\mu$ y el de $L$ se contraen con el mismo factor $${fnum(rhoOpt, 3)}$, uno con signo $+$ y el otro con $-$.`;
  } else if (eta < etaOpt) {
    msg = `A la izquierda del óptimo manda el modo lento, $1 - \\eta\\mu$. Aumentar $\\eta$ mejora $\\rho$ hasta $2/(\\mu + L) = ${fnum(etaOpt, 3)}$.`;
  } else {
    msg = `A la derecha del óptimo manda el modo rápido, $\\eta L - 1$. Aumentar $\\eta$ empeora $\\rho$ y a partir de $2/L$ el método diverge.`;
  }
  }

  const hMain = narrow ? 250 : 300;
  const hStrip = 84;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLams(LAMS0);
        setCount('4');
        setEta(ETA0);
      }}
      hint={en ? "Drag the eigenvalues on the line below and the large point on the thick curve. Bring $\\mu$ closer to $L$ and watch the curve minimum fall to zero." : "Arrastra los autovalores sobre la recta de abajo y el punto grande sobre la curva gruesa. Acerca $\\mu$ a $L$ y observa cómo el mínimo de la curva baja hasta cero."}
      controls={
        <>
          <Segmented<'2' | '3' | '4'>
            label={en ? "Number of eigenvalues" : "Número de autovalores"}
            value={count}
            onChange={setCount}
            options={[
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\mu$ and $L$" : "$\\mu$ y $L$"} value={`${fnum(mu, 3)} ${en ? 'and' : 'y'} ${fnum(L, 3)}`} />
          <Readout label="$\kappa = L/\mu$" value={fnum(kappa, 3)} emphasis />
          <Readout label={en ? "$2/L$ (limit)" : "$2/L$ (límite)"} value={fnum(2 / L, 3)} color="var(--viz-8)" />
          <Readout label={en ? "$2/(\\mu + L)$ (optimum)" : "$2/(\\mu + L)$ (óptimo)"} value={fnum(etaOpt, 3)} color="var(--viz-3)" />
          <Readout label="$(\kappa - 1)/(\kappa + 1)$" value={fnum(rhoOpt, 4)} color="var(--viz-3)" />
          <Readout label={en ? "$\\eta$ and $\\rho(\\eta)$" : "$\\eta$ y $\\rho(\\eta)$"} value={`${fnum(eta, 3)} ${en ? 'and' : 'y'} ${fnum(rhoEta, 4)}`} emphasis />
          <Readout label={en ? "Steps to $\\times 10^{-6}$: with $\\eta$, with $1/L$, optimal" : "Pasos para $\\times 10^{-6}$: con $\\eta$, con $1/L$, óptimo"} value={`${Number.isFinite(nEta) ? nEta : '∞'}, ${Number.isFinite(nInvL) ? nInvL : '∞'}, ${Number.isFinite(nOpt) ? nOpt : '∞'}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot
            x={[0, etaMax]}
            y={[0, 2]}
            equal={false}
            height={hMain}
            grid="major"
            margin={{ left: 34, bottom: 26, top: 8, right: 10 }}
            xLabel={en ? "step η" : "paso η"}
            yLabel="factor ρ"
            ariaLabel={en ? "Contraction factor as a function of step size" : "Factor de contracción en función del paso"}
          >
            <Polygon points={[[2 / L, 0], [etaMax, 0], [etaMax, 2], [2 / L, 2]]} fill="var(--viz-8)" fillOpacity={0.1} />
            <InfiniteLine point={[0, 1]} direction={[1, 0]} color="var(--ink-3)" width={1.2} dashed />
            {act.map((l, i) => (
              <FunctionGraph key={i} f={(e) => Math.abs(1 - e * l)} color={VIZ(i + 1)} width={1.4} opacity={0.75} />
            ))}
            <FunctionGraph f={(e) => rho(e, act)} color="var(--ink)" width={3} />
            <InfiniteLine point={[etaOpt, 0]} direction={[0, 1]} color="var(--viz-3)" width={1.4} dashed />
            <PointMark at={[etaOpt, rhoOpt]} color="var(--viz-3)" r={6} />
            <PlotText at={[2 / L, 1.85]} anchor="start" offset={[5, 0]} style={{ fill: 'var(--viz-8)' }}>2/L</PlotText>
            <PlotText at={[etaOpt, 0.12]} anchor="middle" offset={[0, 0]} style={{ fill: 'var(--viz-3)' }}>2/(μ+L)</PlotText>
            <Draggable value={[eta, rhoEta]} onChange={(p) => setEta(clampEta(p)[0])} constrain={clampEta} color="var(--ink)" r={7} name={en ? "step eta" : "paso eta"} />
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Plot
              x={[0, 12]}
              y={[-1, 1]}
              equal={false}
              height={hStrip}
              grid={false}
              margin={{ left: 34, bottom: 22, top: 4, right: 10 }}
              xStep={2}
              ariaLabel={en ? "Hessian eigenvalues on the real line" : "Autovalores de la hessiana sobre la recta real"}
            >
              <InfiniteLine point={[0, 0]} direction={[1, 0]} color="var(--ink-3)" width={1.5} />
              {act.map((l, i) => (
                <Draggable
                  key={i}
                  value={[l, 0]}
                  onChange={(p) => setLam(i, p[0])}
                  constrain={(p) => [Math.max(0.2, Math.min(12, p[0])), 0]}
                  color={VIZ(i + 1)}
                  r={7}
                  label={`λ${i + 1}`}
                  labelOffset={[0, -17]}
                  name={`${en ? 'eigenvalue' : 'autovalor'} ${i + 1}`}
                />
              ))}
            </Plot>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            series={[
              { name: en ? 'optimal step $2/(\\mu+L)$' : 'paso óptimo $2/(\\mu+L)$', points: optSeries, color: 'var(--viz-3)' },
              { name: en ? 'step $1/L$' : 'paso $1/L$', points: invLSeries, color: 'var(--viz-2)' },
            ]}
            x={{ label: en ? 'condition number κ' : 'número de condición κ', log: true, domain: [1, 1000] }}
            y={{ label: en ? 'steps to ×10⁻⁶ (log)' : 'pasos para ×10⁻⁶ (log)', log: true, domain: [1, 10000] }}
            height={narrow ? 250 : 300}
            marker={Math.min(1000, Math.max(1, kappa))}
            endDots={false}
          />
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? "The vertical line marks your $\\kappa$. Both curves have slope 1 on the log-log scale: cost grows linearly with $\\kappa$." : "La barra vertical marca tu $\\kappa$. Ambas curvas tienen pendiente 1 en escala log-log: el coste crece linealmente con $\\kappa$."} />
          </p>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? '$\\abs{1 - \\eta\\lambda_i}$ for each eigenvalue' : '$\\abs{1 - \\eta\\lambda_i}$ de cada autovalor', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? '$\\rho(\\eta)$ (maximum)' : '$\\rho(\\eta)$ (máximo)', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'optimum' : 'óptimo', color: 'var(--viz-3)', kind: 'dot' },
            { label: en ? 'divergent region ($\\eta > 2/L$)' : 'zona divergente ($\\eta > 2/L$)', color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
