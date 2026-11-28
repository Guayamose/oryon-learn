import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, sci, nagRun, odeRun, indexAt, fQ, type Restart } from './lib';

/*
  Interactivo 4 de m06-l09: del método a la EDO.
  Pregunta: ¿qué ecuación diferencial describe a Nesterov cuando el paso tiende a cero y por qué oscila?
  Cuadrática 2D con μ = 1/κ y L = 1, desde x₀ = (1, 1). Se superponen el método de Nesterov con pasos s, s/4 y s/16
  (tiempo t = k√s) y la solución de ẍ + (r/t)ẋ + ∇f = 0 integrada con Runge-Kutta. Con r = 3 la energía
  E(t) = t²(f − f*) + 2‖x + (t/2)ẋ − x*‖² no crece. Un conmutador activa el reinicio por función o por gradiente, que
  elimina las ondulaciones. La figura se anima en el tiempo t.
*/

const STEPS = 100;
const X0: Vec2 = [1, 1];
const thin = <T,>(a: T[], max: number) => {
  const st = Math.max(1, Math.ceil(a.length / max));
  return a.filter((_, i) => i % st === 0 || i === a.length - 1);
};

export default function OdeVsDiscrete({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [r, setR] = useState(3);
  const [logS, setLogS] = useState(-1);
  const [logK, setLogK] = useState(1.7);
  const [restart, setRestart] = useState<Restart>('none');
  const stepper = useStepper(STEPS + 1, { interval: 110, startAtEnd: true });
  const narrow = useNarrow();

  const kappa = Math.pow(10, logK);
  const q = useMemo(() => ({ mu: 1 / kappa, L: 1 }), [kappa]);
  const s0 = Math.pow(10, logS);
  const T = Math.min(250, Math.ceil(12.5 * Math.sqrt(kappa)));
  const t = (stepper.step / STEPS) * T;
  const R2 = X0[0] ** 2 + X0[1] ** 2;

  const ode = useMemo(() => odeRun(q, X0, r, T, restart), [q, r, T, restart]);
  const disc = useMemo(() => [s0, s0 / 4, s0 / 16].map((s) => nagRun(q, X0, s, r, T, restart)), [q, s0, r, T, restart]);
  const discColors = [COL.nag, 'var(--viz-6)', 'var(--viz-7)'];

  const floor = 1e-14;
  const toSeries = (ts: number[], fs: number[]) => thin(ts.map((tt, i) => [tt, fs[i]] as [number, number]), 420).filter(([, v]) => v > floor);
  const env = r >= 3 && restart === 'none' ? Array.from({ length: 60 }, (_, i) => 1 + (i * (T - 1)) / 59).map((tt) => [tt, ((r - 1) ** 2 * R2) / (2 * tt * tt)] as [number, number]).filter(([, v]) => v < 3) : [];
  const series = [
    ...disc.map((d, i) => ({ name: i === 0 ? 'Nesterov, s' : i === 1 ? 'Nesterov, s/4' : 'Nesterov, s/16', color: discColors[i], points: toSeries(d.ts, d.fs) })),
    { name: en ? 'ODE' : 'EDO', color: 'var(--ink)', points: toSeries(ode.ts, ode.fs) },
    ...(env.length ? [{ name: en ? 'bound ∝ 1/t²' : 'cota ∝ 1/t²', color: 'var(--ink-3)', points: env, dashed: true }] : []),
  ];

  const iO = indexAt(ode.ts, t);
  const d0 = disc[0];
  const iD = indexAt(d0.ts, t);
  const rises = useMemo(() => {
    let c = 0;
    for (let j = 0; j < iD; j++) if (d0.fs[j + 1] > d0.fs[j] * (1 + 1e-12)) c++;
    return c;
  }, [d0, iD]);
  const E = ode.energy[iO];
  const E0 = ode.energy[0];
  const eMaxRise = useMemo(() => {
    let m = 0;
    for (let j = 0; j < iO; j++) if (Number.isFinite(ode.energy[j + 1]) && Number.isFinite(ode.energy[j])) m = Math.max(m, ode.energy[j + 1] - ode.energy[j]);
    return m / (E0 || 1);
  }, [ode, iO, E0]);

  const levels = [0.004, 0.015, 0.05, 0.12, 0.25, 0.45, 0.7];
  const h = narrow ? 240 : 330;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (restart !== 'none') {
    status = { tone: 'good', text: `With restart, friction becomes large again whenever the ball starts to rise, cutting off oscillation. The ODE restarted ${ode.restarts} times and the method with step $s$, ${disc[0].restarts}.` };
  } else if (r < 3) {
    status = {
      tone: 'warn',
      text:
        r < 2
          ? 'With $r < 2$ the friction $r/t$ is too weak: energy rises (see the readouts) and on this quadratic $f - f^\\star$ decays only as $t^{-r}$, slower than $1/t^2$.'
          : 'With $2 \\le r < 3$ the proof of $1/t^2$ no longer holds for arbitrary convex $f$. In this quadratic, where $\\nabla f(x)^\\top x = 2f$, energy still does not grow: lower $r$ below 2 to see it rise.',
    };
  } else if (Math.abs(r - 3) < 0.05) {
    status = { tone: 'info', text: 'With $r = 3$, Nesterov’s value, the energy $E(t) = t^2(f - f^\\star) + 2\\|x + \\tfrac{t}{2}\\dot x - x^\\star\\|^2$ never increases, which yields $f - f^\\star \\le E(0)/t^2$.' };
  } else {
    status = { tone: 'info', text: 'More initial friction ($r > 3$) gives the same $1/t^2$ rate and smooths the start, but damping $r/t$ keeps decreasing: sooner or later the direction with curvature $\\mu$ becomes underdamped.' };
  }
  } else {
  if (restart !== 'none') {
    status = { tone: 'good', text: `Con reinicio la fricción vuelve a ser enorme cada vez que la bola empieza a subir: se corta la oscilación. La EDO se reinició ${ode.restarts} veces y el método con paso $s$, ${disc[0].restarts}.` };
  } else if (r < 3) {
    status = {
      tone: 'warn',
      text:
        r < 2
          ? 'Con $r < 2$ la fricción $r/t$ es demasiado débil: la energía crece (míralo en las lecturas) y en esta cuadrática $f - f^\\star$ decae solo como $t^{-r}$, más despacio que $1/t^2$.'
          : 'Con $2 \\le r < 3$ la demostración de $1/t^2$ ya no vale para una $f$ convexa cualquiera. En esta cuadrática, donde $\\nabla f(x)^\\top x = 2f$, la energía todavía no crece: baja $r$ de 2 para verla subir.',
    };
  } else if (Math.abs(r - 3) < 0.05) {
    status = { tone: 'info', text: 'Con $r = 3$, el valor de Nesterov, la energía $E(t) = t^2(f - f^\\star) + 2\\|x + \\tfrac{t}{2}\\dot x - x^\\star\\|^2$ no crece nunca, y de ahí sale $f - f^\\star \\le E(0)/t^2$.' };
  } else {
    status = { tone: 'info', text: 'Más fricción inicial ($r > 3$) da la misma tasa $1/t^2$ y suaviza el arranque, pero el amortiguamiento $r/t$ sigue decayendo: tarde o temprano la dirección de curvatura $\\mu$ queda subamortiguada.' };
  }
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setR(3);
        setLogS(-1);
        setLogK(1.7);
        setRestart('none');
        stepper.setPlaying(false);
        stepper.setStep(STEPS);
      }}
      hint={en ? "Set $r = 3$ and reduce the step: Nesterov’s curves approach the ODE. Then enable restart and watch the ripples disappear." : "Pon $r = 3$ y baja el paso: las curvas de Nesterov se pegan a la EDO. Después activa un reinicio y mira desaparecer las ondulaciones de la gráfica."}
      controls={
        <>
          <Slider label={en ? "Friction $r$ (Nesterov: 3)" : "Fricción $r$ (Nesterov: 3)"} value={r} min={1} max={8} step={0.1} onChange={setR} format={(v) => num(v, 1)} color={COL.hb} />
          <Slider label={en ? "Method step $sL$" : "Paso $sL$ del método"} value={logS} min={-2} max={0} step={0.05} onChange={setLogS} format={(v) => num(Math.pow(10, v), 3)} color={COL.nag} />
          <Slider label="$\kappa = L/\mu$" value={logK} min={1} max={2.6} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />
          <Segmented<Restart>
            label={en ? "Adaptive restart" : "Reinicio adaptativo"}
            value={restart}
            onChange={setRestart}
            options={[
              { value: 'none', label: en ? 'None' : 'Ninguno' },
              { value: 'function', label: en ? 'By function' : 'Por función' },
              { value: 'gradient', label: en ? 'By gradient' : 'Por gradiente' },
            ]}
          />
          <Player locale={locale} stepper={stepper} label={() => `t = ${num(t, 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$f(\\vb{x}(t)) - f^\\star$ in the ODE" : "$f(\\vb{x}(t)) - f^\\star$ en la EDO"} value={sci(ode.fs[iO])} color="var(--ink)" emphasis />
          <Readout label={en ? "$f(\\vb{x}_k) - f^\\star$ for the method with step $s$" : "$f(\\vb{x}_k) - f^\\star$ del método con paso $s$"} value={sci(d0.fs[iD])} color={COL.nag} emphasis />
          <Readout label={en ? "Method iterations where $f$ rises" : "Iteraciones del método en que $f$ sube"} value={String(rises)} />
          <Readout label={en ? "$E(t)/E(0)$ in the ODE" : "$E(t)/E(0)$ en la EDO"} value={Number.isFinite(E) ? num(E / E0, 4) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? "Largest increase in $E$ so far" : "Mayor subida de $E$ hasta ahora"} value={Number.isFinite(E) ? (eMaxRise < 1e-7 ? (en ? '0 (no increase)' : '0 (no crece)') : sci(eMaxRise)) : (en ? 'n/a' : 'n/d')} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.55, 1.2]} y={[-1.15, 1.15]} height={h} grid={false} ticks={false} ariaLabel={en ? "ODE and Nesterov trajectories on the contours" : "Trayectorias de la EDO y del método de Nesterov sobre las curvas de nivel"}>
            <Contours f={(x, y) => fQ(q, [x, y])} levels={levels} color="var(--viz-4)" width={1} />
            <Curve points={thin(ode.xs.slice(0, iO + 1), 500)} color="var(--ink)" width={2.25} />
            <Curve points={thin(d0.xs.slice(0, iD + 1), 500)} color={COL.nag} width={1.75} />
            <PointMark at={ode.xs[iO]} color="var(--ink)" r={5.5} />
            <PointMark at={d0.xs[iD]} color={COL.nag} r={4.5} />
            <PointMark at={[0, 0]} color="var(--ink-2)" r={5} hollow />
            <PointMark at={X0} color="var(--ink-3)" r={4} label="x_0" labelOffset={[-14, -12]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={h}
            marker={t}
            series={series}
            x={{ label: en ? 'time t = k√s' : 'tiempo t = k√s', domain: [0, T] }}
            y={{ label: en ? 'f(x) − f* (log scale)' : 'f(x) − f* (escala log)', log: true, domain: [1e-12, 2] }}
          />
        </div>
      </div>
    </Widget>
  );
}
