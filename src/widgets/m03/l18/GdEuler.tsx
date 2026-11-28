import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Parametric,
  FunctionGraph,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4Step, PlotText, TrajPath } from './lib';

/*
  Interactivo 3 de m03-l18: el descenso por gradiente como paso de Euler del flujo de gradiente.
  Pregunta: ¿por qué el paso del descenso por gradiente no puede pasar de 2/λ_max?
  En una cuadrática mal condicionada (λ = 1 y 10) se comparan el flujo exacto, muestreado en t = kη, y los iterados
  x_{k+1} = x_k − η∇f(x_k). El panel del factor por paso |1 − ηλ| muestra que la dirección de λ_max es la primera en
  salir del intervalo estable. En el valle no cuadrático la curvatura máxima cambia a lo largo de la trayectoria:
  el umbral 2/λ_max(H(x_k)) se mueve, y con un η grande la dinámica se autoestabiliza alrededor de él.
*/

type Mode = 'quad' | 'valley';
const LAM: [number, number] = [1, 10];
const Q0: Vec2 = [-3.5, 1.2];
const E = 0.1;
const V0: Vec2 = [0.3, 0.5];

const fQuad = (p: Vec2) => 0.5 * (LAM[0] * p[0] * p[0] + LAM[1] * p[1] * p[1]);
const gQuad = (p: Vec2): Vec2 => [LAM[0] * p[0], LAM[1] * p[1]];
const fVal = (p: Vec2) => 0.5 * E * (p[0] - 3) ** 2 + 0.5 * (1 + p[0] * p[0]) * p[1] * p[1];
const gVal = (p: Vec2): Vec2 => [E * (p[0] - 3) + p[0] * p[1] * p[1], (1 + p[0] * p[0]) * p[1]];
/** mayor autovalor del hessiano del valle */
const sharpVal = (p: Vec2) => {
  const a = E + p[1] * p[1];
  const b = 2 * p[0] * p[1];
  const d = 1 + p[0] * p[0];
  return (a + d) / 2 + Math.hypot((a - d) / 2, b);
};

function gdPath(g: (p: Vec2) => Vec2, p0: Vec2, eta: number, K: number): Vec2[] {
  const out: Vec2[] = [p0];
  let p = p0;
  for (let k = 0; k < K; k++) {
    const gr = g(p);
    p = [p[0] - eta * gr[0], p[1] - eta * gr[1]];
    if (!Number.isFinite(p[0]) || Math.abs(p[0]) > 1e6 || Math.abs(p[1]) > 1e6) break;
    out.push(p);
  }
  return out;
}

export default function GdEuler({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('quad');
  const [etaQ, setEtaQ] = useState(0.15);
  const [etaV, setEtaV] = useState(0.25);
  const narrow = useNarrow();
  const quad = mode === 'quad';
  const eta = quad ? etaQ : etaV;
  const K = quad ? 40 : 1500;
  const stepper = useStepper(K + 1, { interval: quad ? 160 : 8, startAtEnd: true });
  const k = Math.min(stepper.step, K);

  const path = useMemo(() => (quad ? gdPath(gQuad, Q0, etaQ, K) : gdPath(gVal, V0, etaV, K)), [quad, etaQ, etaV, K]);
  const shown = path.slice(0, Math.min(k, path.length - 1) + 1);
  const cur = shown[shown.length - 1];

  // flujo de gradiente: exacto en la cuadrática, RK4 fino en el valle
  // redondeado: Math.exp puede diferir en el último bit entre SSR y navegador
  const flowAt = (t: number): Vec2 => [Math.round(Q0[0] * Math.exp(-LAM[0] * t) * 1e7) / 1e7, Math.round(Q0[1] * Math.exp(-LAM[1] * t) * 1e7) / 1e7];
  const flowValley = useMemo(() => {
    const pts: Vec2[] = [V0];
    let p = V0;
    for (let i = 0; i < 6000; i++) {
      p = rk4Step((q) => {
        const g = gVal(q);
        return [-g[0], -g[1]];
      }, p, 0.01);
      if (i % 10 === 9) pts.push(p);
    }
    return pts;
  }, []);

  const levelsQ = useMemo(() => [0.05, 0.25, 0.75, 1.6, 3, 5, 8, 12], []);
  const levelsV = useMemo(() => [0.02, 0.08, 0.2, 0.4, 0.7, 1.1, 1.6, 2.3], []);
  const fQuadXY = useMemo(() => (x: number, y: number) => fQuad([x, y]), []);
  const fValXY = useMemo(() => (x: number, y: number) => fVal([x, y]), []);

  const diverged = path.length < K + 1 || Math.abs(path[path.length - 1][1]) > 50;

  // series para las gráficas
  const lossSeries = useMemo(() => {
    if (quad) {
      const gd: [number, number][] = path.map((p, i) => [i, Math.max(1e-16, fQuad(p))]);
      const fl: [number, number][] = Array.from({ length: K + 1 }, (_, i) => [i, Math.max(1e-16, fQuad(flowAt(i * etaQ)))]);
      return [
        { name: en ? 'gradient descent' : 'descenso por gradiente', points: gd.slice(0, k + 1), color: ROLE.u },
        { name: en ? 'flow at t = kη' : 'flujo en t = kη', points: fl.slice(0, k + 1), color: 'var(--ink-2)', dashed: true },
      ];
    }
    const gd: [number, number][] = path.map((p, i) => [i, Math.max(1e-12, fVal(p))]);
    return [{ name: 'f(x_k)', points: gd.slice(0, k + 1), color: ROLE.u }];
  }, [quad, path, k, etaQ, K]); // eslint-disable-line react-hooks/exhaustive-deps

  const sharpSeries = useMemo(() => {
    if (quad) return null;
    const s: [number, number][] = path.map((p, i) => [i, sharpVal(p)]);
    return [
      { name: 'λmax(H(xₖ))', points: s.slice(0, k + 1), color: ROLE.w },
      { name: '2/η', points: [[0, 2 / etaV], [K, 2 / etaV]] as [number, number][], color: 'var(--ink-2)', dashed: true },
    ];
  }, [quad, path, k, etaV, K]);

  const f1 = Math.abs(1 - eta * LAM[0]);
  const f2 = Math.abs(1 - eta * LAM[1]);
  const status = (() => {
    if (!quad) {
      const s = sharpVal(cur);
      return s * eta > 2
        ? { tone: 'warn' as const, text: `Ahora $\\eta\\,\\lambda_{\\max} = ${num(eta * s)} > 2$: en la cuadrática local este paso sería inestable y la oscilación en $y$ crece. Pero la propia oscilación empuja $x$ hacia zonas más planas.` }
        : { tone: 'good' as const, text: `Ahora $\\eta\\,\\lambda_{\\max} = ${num(eta * s)} < 2$: localmente el paso es estable.` };
    }
    const r = eta * LAM[1];
    if (r < 1) return { tone: 'good' as const, text: `$\\eta\\lambda_{\\max} = ${num(r)} < 1$: los dos factores son positivos y menores que 1. Los iterados bajan sin oscilar y siguen al flujo.` };
    if (r < 2 - 1e-9) return { tone: 'info' as const, text: `$1 < \\eta\\lambda_{\\max} = ${num(r)} < 2$: en la dirección de $\\lambda_{\\max}$ el factor $1 - \\eta\\lambda_{\\max}$ es negativo. Los iterados saltan de un lado al otro del valle, pero convergen.` };
    if (r <= 2 + 1e-9) return { tone: 'warn' as const, text: '$\\eta\\lambda_{\\max} = 2$: el factor vale $-1$ y la componente $y$ rebota para siempre con la misma amplitud.' };
    return { tone: 'warn' as const, text: `$\\eta\\lambda_{\\max} = ${num(r)} > 2$: el factor $\\abs{1 - \\eta\\lambda_{\\max}} = ${num(f2)} > 1$ y los iterados divergen oscilando en la dirección de $\\lambda_{\\max}$, aunque el flujo continuo converge para cualquier tiempo.` };
  })();

  const xd: [number, number] = quad ? [-3.8, 0.6] : [-0.5, 4];
  const yd: [number, number] = quad ? [-1.5, 1.5] : [-1.6, 1.6];
  const clampPts = (pts: Vec2[]) => pts.map((p): Vec2 => [Math.max(-40, Math.min(40, p[0])), Math.max(-40, Math.min(40, p[1]))]);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('quad');
        setEtaQ(0.15);
        setEtaV(0.25);
        stepper.setStep(40);
        stepper.setPlaying(false);
      }}
      hint={quad ? (en ? 'Increase $\\eta$ slowly past $0.1$ and $0.2$. Play to see each step.' : 'Sube $\\eta$ despacio y cruza $\\eta = 0.1$ y $\\eta = 0.2$. Reproduce para ver los pasos uno a uno.') : (en ? 'Compare $\\eta = 0.15$ and $\\eta = 0.25$: inspect $\\lambda_{\\max}$ versus $2/\\eta$.' : 'Compara $\\eta = 0.15$ con $\\eta = 0.25$: mira la gráfica de $\\lambda_{\\max}$ frente a $2/\\eta$.')}
      controls={
        <>
          <Segmented
            label={en ? "Function" : "Función"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              stepper.setPlaying(false);
              stepper.setStep(m === 'quad' ? 40 : 1500);
            }}
            options={[
              { value: 'quad', label: en ? 'Quadratic' : 'Cuadrática' },
              { value: 'valley', label: en ? 'Nonquadratic valley' : 'Valle no cuadrático' },
            ]}
          />
          {quad ? (
            <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={etaQ} min={0.01} max={0.26} step={0.0025} onChange={setEtaQ} format={(v) => num(v, 4)} color={ROLE.u} />
          ) : (
            <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={etaV} min={0.02} max={0.4} step={0.005} onChange={setEtaV} format={(v) => num(v, 3)} color={ROLE.u} />
          )}
          <Player locale={locale} stepper={stepper} label={(s) => `k = ${Math.min(s, K)}`} />
        </>
      }
      readouts={
        quad ? (
          <>
            <Readout label={en ? "$\\eta\\,\\lambda_{\\max}$ (limit: 2)" : "$\\eta\\,\\lambda_{\\max}$ (límite: 2)"} value={num(eta * LAM[1], 3)} emphasis />
            <Readout label={en ? "Factor $\\abs{1 - \\eta\\lambda_1}$ in $x$" : "Factor $\\abs{1 - \\eta\\lambda_1}$ en $x$"} value={num(f1, 3)} color={ROLE.e1} />
            <Readout label={en ? "Factor $\\abs{1 - \\eta\\lambda_2}$ in $y$" : "Factor $\\abs{1 - \\eta\\lambda_2}$ en $y$"} value={num(f2, 3)} color={ROLE.e2} />
            <Readout label={`$f(\\vb{x}_{${k}})$`} value={diverged && k >= path.length - 1 ? 'diverge' : fQuad(cur).toExponential(2).replace('-', '−')} />
            <Callout tone={status.tone}>
              <RichText text={en ? (!quad ? (sharpVal(cur) * eta > 2 ? `Now $\\eta\\,\\lambda_{\\max} = ${num(eta * sharpVal(cur))} > 2$: this step would be unstable in the local quadratic and the $y$ oscillation grows. But the oscillation itself pushes $x$ into flatter regions.` : `Now $\\eta\\,\\lambda_{\\max} = ${num(eta * sharpVal(cur))} < 2$: the step is locally stable.`) : eta * LAM[1] < 1 ? `$\\eta\\lambda_{\\max} = ${num(eta * LAM[1])} < 1$: both factors are positive and less than 1. Iterates descend without oscillating and follow the flow.` : eta * LAM[1] < 2 - 1e-9 ? `$1 < \\eta\\lambda_{\\max} = ${num(eta * LAM[1])} < 2$: along $\\lambda_{\\max}$ the factor $1 - \\eta\\lambda_{\\max}$ is negative. Iterates jump across the valley, but converge.` : eta * LAM[1] <= 2 + 1e-9 ? '$\\eta\\lambda_{\\max} = 2$: the factor is $-1$ and the $y$ component bounces forever at the same amplitude.' : `$\\eta\\lambda_{\\max} = ${num(eta * LAM[1])} > 2$: the factor $\\abs{1 - \\eta\\lambda_{\\max}} = ${num(f2)} > 1$ and iterates diverge while oscillating along $\\lambda_{\\max}$, although continuous flow converges for any time.`) : status.text} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label="$2/\eta$" value={num(2 / eta, 2)} />
            <Readout label={`$\\lambda_{\\max}(\\mat{H}(\\vb{x}_{${k}}))$`} value={num(sharpVal(cur), 2)} color={ROLE.w} emphasis />
            <Readout label={`$f(\\vb{x}_{${k}})$`} value={num(fVal(cur), 4)} />
            <Callout tone={status.tone}>
              <RichText text={en ? (!quad ? (sharpVal(cur) * eta > 2 ? `Now $\\eta\\,\\lambda_{\\max} = ${num(eta * sharpVal(cur))} > 2$: this step would be unstable in the local quadratic and the $y$ oscillation grows. But the oscillation itself pushes $x$ into flatter regions.` : `Now $\\eta\\,\\lambda_{\\max} = ${num(eta * sharpVal(cur))} < 2$: the step is locally stable.`) : eta * LAM[1] < 1 ? `$\\eta\\lambda_{\\max} = ${num(eta * LAM[1])} < 1$: both factors are positive and less than 1. Iterates descend without oscillating and follow the flow.` : eta * LAM[1] < 2 - 1e-9 ? `$1 < \\eta\\lambda_{\\max} = ${num(eta * LAM[1])} < 2$: along $\\lambda_{\\max}$ the factor $1 - \\eta\\lambda_{\\max}$ is negative. Iterates jump across the valley, but converge.` : eta * LAM[1] <= 2 + 1e-9 ? '$\\eta\\lambda_{\\max} = 2$: the factor is $-1$ and the $y$ component bounces forever at the same amplitude.' : `$\\eta\\lambda_{\\max} = ${num(eta * LAM[1])} > 2$: the factor $\\abs{1 - \\eta\\lambda_{\\max}} = ${num(f2)} > 1$ and iterates diverge while oscillating along $\\lambda_{\\max}$, although continuous flow converges for any time.`) : status.text} />
            </Callout>
          </>
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow || !quad ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={xd} y={yd} height={narrow ? 250 : 330} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Contours, gradient flow and gradient-descent iterates" : "Curvas de nivel, flujo de gradiente e iterados del descenso por gradiente"}>
            <g opacity={0.5}>
              <Contours f={quad ? fQuadXY : fValXY} levels={quad ? levelsQ : levelsV} color="var(--ink-3)" width={1} />
            </g>
            {quad ? <Parametric f={flowAt} t={[0, 8]} samples={400} color="var(--ink-2)" width={1.75} /> : <TrajPath points={flowValley} color="var(--ink-2)" width={1.75} head={false} />}
            {quad && shown.map((_, i) => <PointMark key={`f${i}`} at={flowAt(i * eta)} color="var(--ink-2)" r={2.6} hollow />)}
            <TrajPath points={clampPts(shown)} color={ROLE.u} width={1.6} opacity={0.85} head={false} />
            {clampPts(shown).map((p, i) =>
              quad || i >= shown.length - 80 ? <PointMark key={i} at={p} color={ROLE.u} r={i === shown.length - 1 ? 4.5 : 2.6} /> : null,
            )}
            {!quad && <PointMark at={[3, 0]} color="var(--ink)" r={4} hollow />}
            {!quad && (
              <PlotText at={[3, 0]} anchor="start" offset={[8, 16]} style={{ fontSize: 11 }}>
                {en ? 'minimum (λmax = 10)' : 'mínimo (λmax = 10)'}
              </PlotText>
            )}
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'gradient flow' : 'flujo de gradiente', color: 'var(--ink-2)', kind: 'line' },
                ...(quad ? [{ label: en ? 'flow at $t = k\\eta$' : 'flujo en $t = k\\eta$', color: 'var(--ink-2)', kind: 'dot' as const }] : []),
                { label: en ? 'gradient descent' : 'descenso por gradiente', color: ROLE.u, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        {quad && (
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
              <RichText text={en ? "Factor per step $\\abs{1 - \\eta\\lambda}$ versus $\\eta$" : "Factor por paso $\\abs{1 - \\eta\\lambda}$ según $\\eta$"} />
            </div>
            <Plot x={[0, 0.26]} y={[0, 1.7]} equal={false} height={narrow ? 190 : 230} grid="major" xStep={0.05} yStep={0.5} margin={{ left: 28, bottom: 22, top: 8, right: 10 }} ariaLabel={en ? "Contraction factor by direction versus step size" : "Factor de contracción por dirección en función del paso"}>
              <Segment from={[0, 1]} to={[0.26, 1]} color="var(--ink-3)" width={1} dashed />
              <FunctionGraph f={(e) => Math.abs(1 - e * LAM[0])} color={ROLE.e1} width={2} />
              <FunctionGraph f={(e) => Math.abs(1 - e * LAM[1])} color={ROLE.e2} width={2} />
              <Segment from={[eta, 0]} to={[eta, 1.7]} color={ROLE.u} width={1.5} />
              <PointMark at={[eta, f1]} color={ROLE.e1} r={4} />
              <PointMark at={[eta, Math.min(1.7, f2)]} color={ROLE.e2} r={4} />
              <PlotText at={[0.2, 1.55]} anchor="middle" style={{ fontSize: 11 }}>
                2/λmax
              </PlotText>
              <Segment from={[0.2, 0]} to={[0.2, 1.45]} color="var(--ink-2)" width={1} dashed />
              <PlotText at={[0.13, 0.28]} anchor="middle" style={{ fontSize: 11, fill: ROLE.e2 }}>
                λ = 10
              </PlotText>
              <PlotText at={[0.05, 1.1]} anchor="middle" style={{ fontSize: 11, fill: ROLE.e1 }}>
                λ = 1
              </PlotText>
            </Plot>
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow || quad ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.5rem' }}>
        {sharpSeries && (
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' }}>
              <RichText text={en ? "Maximum curvature along the trajectory versus $2/\\eta$" : "Curvatura máxima a lo largo de la trayectoria frente a $2/\\eta$"} />
            </div>
            <LineChart series={sharpSeries} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }} y={{ domain: [0, 14] }} height={170} />
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' }}>
            <RichText text={quad ? (en ? 'Value of $f$ (logarithmic scale)' : 'Valor de $f$ (escala logarítmica)') : (en ? 'Loss $f(\\vb{x}_k)$ (logarithmic scale)' : 'Pérdida $f(\\vb{x}_k)$ (escala logarítmica)')} />
          </div>
          <LineChart series={lossSeries} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }} y={{ log: true }} height={170} />
        </div>
      </div>
    </Widget>
  );
}
