import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  usePlot,
  useAnimationFrame,
  useNarrow,
  r2,
  num,
  ROLE,
} from '@/widgets/kit';
import { lmsStream, fitLS } from './lib';

/*
  Interactivo 4 de m11-l02: LMS sobre un flujo de datos.
  Pregunta: ¿qué hace la regla LMS, w ← w + η_t (y_t − wᵀz_t) z_t con z_t = (1, x_t), cuando los ejemplos llegan de
  uno en uno, y qué cambia con la tasa y su calendario?
  Flujo: x_t ~ N(0, 1), y_t = b + a x_t + 0.5 ε_t con (b, a) = (0.5, 1) y, si se activa el cambio, (−0.5, −0.6) desde
  t = 300. Aquí R = E[z zᵀ] = I, así que λ_max(R) = 1 y la cota de la iteración media es η < 2. Se calculan a la vez
  las dos trayectorias (tasa constante η y decreciente η/(1 + η t)) con los mismos datos; la gráfica de abajo
  muestra el error ‖w_t − w_verdad(t)‖ de ambas. Arriba, la recta LMS del calendario elegido, la recta verdadera
  vigente y la de mínimos cuadrados sobre todo lo visto hasta t.
*/

const T = 600;
const CHANGE = 300;
const SIGMA = 0.5;
const R1 = { b: 0.5, a: 1.0 };
const R2 = { b: -0.5, a: -0.6 };
const LOGETA_INIT = Math.log10(0.05);
type Sched = 'const' | 'decay';

interface Traj {
  w: [number, number][];
  err: number[];
  diverged: number | null;
}

function runLMS(xs: number[], ys: number[], truth: (t: number) => { b: number; a: number }, eta: number, sched: Sched): Traj {
  let b = 0;
  let a = 0;
  const w: [number, number][] = [[b, a]];
  const err: number[] = [Math.hypot(b - truth(0).b, a - truth(0).a)];
  let diverged: number | null = null;
  for (let t = 0; t < xs.length; t++) {
    const et = sched === 'const' ? eta : eta / (1 + eta * t);
    const e = ys[t] - b - a * xs[t];
    b += et * e;
    a += et * e * xs[t];
    if (!(Math.abs(a) + Math.abs(b) < 1e6)) {
      diverged = t + 1;
      break;
    }
    w.push([b, a]);
    const tr = truth(t + 1);
    err.push(Math.hypot(b - tr.b, a - tr.a));
  }
  return { w, err, diverged };
}

function Recent({ xs, ys, upto, keep }: { xs: number[]; ys: number[]; upto: number; keep: number }) {
  const { sx, sy } = usePlot();
  const lo = Math.max(0, upto - keep);
  const out = [];
  for (let i = lo; i < upto; i++) {
    const age = (upto - 1 - i) / keep;
    out.push(<circle key={i} cx={r2(sx(xs[i]))} cy={r2(sy(Math.max(-3.4, Math.min(3.9, ys[i]))))} r={i === upto - 1 ? 5 : 3.2} fill={ROLE.u} opacity={r2(i === upto - 1 ? 1 : 0.75 - 0.6 * age)} />);
  }
  return <g>{out}</g>;
}

export default function LmsStream({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const data = useMemo(() => lmsStream(T), []);
  const [logEta, setLogEta] = useState(LOGETA_INIT);
  const [sched, setSched] = useState<Sched>('const');
  const [change, setChange] = useState(true);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const eta = 10 ** logEta;

  const truth = useMemo(() => (k: number) => (change && k > CHANGE ? R2 : R1), [change]);
  const ys = useMemo(() => data.xs.map((x, k) => {
    const r = change && k >= CHANGE ? R2 : R1;
    return r.b + r.a * x + SIGMA * data.eps[k];
  }), [data, change]);
  const runC = useMemo(() => runLMS(data.xs, ys, truth, eta, 'const'), [data, ys, truth, eta]);
  const runD = useMemo(() => runLMS(data.xs, ys, truth, eta, 'decay'), [data, ys, truth, eta]);
  const run = sched === 'const' ? runC : runD;

  useAnimationFrame(
    (_tt, dt) => {
      setT((k) => {
        const nk = Math.min(T, k + Math.max(1, Math.round(dt * 110)));
        if (nk >= T) setPlaying(false);
        return nk;
      });
    },
    playing,
  );

  const k = Math.min(t, run.w.length - 1);
  const [bw, aw] = run.w[k];
  const tr = truth(t);
  const ls = t >= 2 ? fitLS(data.xs.slice(0, t), ys.slice(0, t)) : null;
  // R̂ de lo visto: [[1, x̄], [x̄, mean x²]]
  const seen = data.xs.slice(0, Math.max(1, t));
  const mx = seen.reduce((s, v) => s + v, 0) / seen.length;
  const mxx = seen.reduce((s, v) => s + v * v, 0) / seen.length;
  const lmaxHat = (1 + mxx) / 2 + Math.hypot((1 - mxx) / 2, mx);
  const etaT = sched === 'const' ? eta : eta / (1 + eta * Math.max(0, t - 1));
  const diverged = run.diverged !== null && t >= run.diverged;

  const toSeries = (r: Traj) => r.err.slice(0, Math.min(t, r.err.length - 1) + 1).map((v, i) => [i, Math.max(1e-3, Math.min(1e3, v))] as [number, number]);

  const reset = () => {
    setLogEta(LOGETA_INIT);
    setSched('const');
    setChange(true);
    setT(0);
    setPlaying(true);
  };
  const restart = () => {
    setT(0);
    setPlaying(true);
  };

  const status = diverged
    ? {
        tone: 'warn' as const,
        text:
          eta < 2
            ? (en ? `At step ${run.diverged} coefficients exceed $10^6$, although $\\eta\\,\\lambda_{\\max}(\\mat{R}) = ${num(eta, 2)} < 2$: the bound $2/\\lambda_{\\max}$ applies to the mean iteration, not an individual trajectory.` : `En el paso ${run.diverged} los coeficientes superan $10^6$, aunque $\\eta\\,\\lambda_{\\max}(\\mat{R}) = ${num(eta, 2)} < 2$: la cota $2/\\lambda_{\\max}$ es la de la iteración media, no la de una trayectoria.`)
            : (en ? `At step ${run.diverged} coefficients exceed $10^6$: with $\\eta\\,\\lambda_{\\max}(\\mat{R}) = ${num(eta, 2)} > 2$ even the mean iteration does not converge.` : `En el paso ${run.diverged} los coeficientes superan $10^6$: con $\\eta\\,\\lambda_{\\max}(\\mat{R}) = ${num(eta, 2)} > 2$ ni siquiera la iteración media converge.`),
      }
    : change && t > CHANGE + 40 && sched === 'decay'
      ? { tone: 'warn' as const, text: en ? 'After the change, the decreasing rate is so small that the line barely moves: it stays anchored near least squares on the entire history.' : 'Tras el cambio, la tasa decreciente ya es tan pequeña que la recta apenas se mueve: se queda anclada cerca de la de mínimos cuadrados de toda la historia.' }
      : change && t > CHANGE + 40
        ? { tone: 'good' as const, text: en ? 'With a constant rate the past is forgotten geometrically and the line tracks the new relationship, at the cost of continued oscillation.' : 'Con tasa constante el pasado se olvida a ritmo geométrico y la recta sigue a la relación nueva, al precio de no dejar de oscilar.' }
        : { tone: 'info' as const, text: en ? `Step ${t} of ${T}.` : `Paso ${t} de ${T}.` };

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Adjust the rate and schedule; each change replays the stream from the beginning with the same data.' : 'Ajusta la tasa y su calendario; cada cambio repite el flujo desde el principio con los mismos datos.'}
      controls={
        <>
          <Slider
            label={en ? 'Rate $\\eta$' : 'Tasa $\\eta$'}
            value={logEta}
            min={-2.5}
            max={0.35}
            step={0.01}
            color={ROLE.model}
            format={(v) => num(10 ** v, 10 ** v < 0.1 ? 3 : 2)}
            onChange={(v) => {
              setLogEta(v);
              restart();
            }}
          />
          <Segmented
            label={en ? 'Schedule' : 'Calendario'}
            value={sched}
            onChange={(v) => {
              setSched(v);
              restart();
            }}
            options={[
              { value: 'const', label: en ? 'constant' : 'constante' },
              { value: 'decay', label: '$\\eta/(1 + \\eta t)$' },
            ]}
          />
          <Toggle
            label={en ? 'Change at $t = 300$' : 'Cambio en $t = 300$'}
            checked={change}
            onChange={(v) => {
              setChange(v);
              restart();
            }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => (t >= T ? restart() : setPlaying(!playing))}>
              {playing ? (en ? 'Pause' : 'Pausa') : t >= T ? (en ? 'Replay' : 'Repetir') : (en ? 'Continue' : 'Seguir')}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\eta_t$ and $\\eta_t\\,\\lambda_{\\max}(\\hat{\\mat{R}})$' : '$\\eta_t$ y $\\eta_t\\,\\lambda_{\\max}(\\hat{\\mat{R}})$'} value={`${num(etaT, 4)} ${en ? 'and' : 'y'} ${num(etaT * lmaxHat, 3)}`} />
          <Readout label="LMS $(b, a)$" value={diverged ? (en ? 'over 10⁶' : 'más de 10⁶') :`(${num(bw, 2)}, ${num(aw, 2)})`} color={ROLE.model} emphasis />
          <Readout label={en ? 'current truth' : 'verdad vigente'} value={`(${num(tr.b, 2)}, ${num(tr.a, 2)})`} />
          <Readout label={en ? 'least squares on observed data' : 'MC de lo visto'} value={ls ? `(${num(ls.b, 2)}, ${num(ls.a, 2)})` : '·'} color={ROLE.w} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-3, 3]} y={[-3.5, 4]} equal={false} height={narrow ? 260 : 300} grid="major" xStep={1} yStep={1} ariaLabel={en ? 'Stream points, LMS line, true line, and least-squares line' : 'Puntos del flujo, recta LMS, recta verdadera y recta de mínimos cuadrados'}>
        <Recent xs={data.xs} ys={ys} upto={t} keep={40} />
        <FunctionGraph f={(x) => tr.b + tr.a * x} color="var(--ink-2)" width={1.5} dashed />
        {ls && <FunctionGraph f={(x) => ls.b + ls.a * x} color={ROLE.w} width={1.75} dashed />}
        {!diverged && <FunctionGraph f={(x) => bw + aw * x} color={ROLE.model} width={2.75} />}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'LMS', color: ROLE.model, kind: 'line' },
            { label: en ? 'current true relationship' : 'relación verdadera vigente', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'least squares on all observed data' : 'mínimos cuadrados de todo lo visto', color: ROLE.w, kind: 'dash' },
            { label: en ? 'last 40 points' : 'últimos 40 puntos', color: ROLE.u, kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0 0.25rem' }}>
        <RichText text={en ? 'Error $\\norm{\\vb{w}_t - \\vb{w}_{\\text{verdad}}}$ for both schedules (same data)' : 'Error $\\norm{\\vb{w}_t - \\vb{w}_{\\text{verdad}}}$ con los dos calendarios (mismos datos)'} />
      </div>
      <LineChart
        series={[
          { name: en ? 'constant rate' : 'tasa constante', color: ROLE.model, points: toSeries(runC) },
          { name: en ? 'decreasing rate' : 'tasa decreciente', color: ROLE.e3, points: toSeries(runD) },
        ]}
        height={narrow ? 160 : 180}
        endDots={false}
        marker={change ? CHANGE : undefined}
        x={{ label: en ? 'examples seen t' : 'ejemplos vistos t', domain: [0, T] }}
        y={{ log: true, domain: [1e-3, 1e3] }}
      />
    </Widget>
  );
}
