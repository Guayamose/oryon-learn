import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Arrow,
  Segment,
  Draggable,
  Slider,
  Select,
  Segmented,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  usePlot,
  useAnimationFrame,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import {
  FLOWS,
  MIXES,
  mixDensity,
  mixQuantiles,
  sampleMix,
  vel,
  dvel,
  flowStep,
  flowForward,
  densityAt,
  clamp,
  r2,
  sci,
  type FlowKey,
} from './lib';

/*
  Interactivo 3 de m03-l19: la densidad que arrastra un campo.
  Pregunta: ¿cómo cambia una densidad cuando cada partícula obedece x' = v(x, t)?
  Miles de partículas siguen la EDO; el histograma se compara con la solución de la ecuación de continuidad
  rho_t + (rho v)_x = 0, calculada por características: rho(x, t) = rho0(pie) · exp(-integral de div v).
  La banda inferior colorea el signo de div v: donde es positiva (rojo) la densidad baja; donde es negativa (azul), sube.
*/

const XR = 6;
const TMAX = 3;
const NP = 1800;
const BINS = 48;

function Band({ f, y0, y1, amp }: { f: (x: number) => number; y0: number; y1: number; amp: number }) {
  const { sx, sy } = usePlot();
  const n = 96;
  const w = r2(sx(XR) - sx(-XR));
  const cells = [];
  for (let i = 0; i < n; i++) {
    const x = -XR + ((2 * XR) / n) * (i + 0.5);
    const d = f(x);
    const s = clamp(Math.abs(d) / Math.max(0.2, amp), 0, 1);
    cells.push(
      <rect
        key={i}
        x={r2(sx(-XR) + (w * i) / n)}
        y={r2(sy(y1))}
        width={r2(w / n + 0.6)}
        height={r2(sy(y0) - sy(y1))}
        fill={d >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'}
        opacity={r2(0.12 + 0.7 * s)}
      />,
    );
  }
  return <g>{cells}</g>;
}

function HistBars({ v, w }: { v: { c: number; v: number }[]; w: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {v.map((b, i) => {
        const top = Math.min(b.v, 3);
        return <rect key={i} x={r2(sx(b.c - w / 2) + 0.5)} y={r2(sy(top))} width={Math.max(1, r2(sx(b.c + w / 2) - sx(b.c - w / 2) - 1))} height={Math.max(0, r2(sy(0) - sy(top)))} fill={ROLE.w} opacity={0.4} />;
      })}
    </g>
  );
}

export default function ContinuityParticles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [flow, setFlow] = useState<FlowKey>('sin');
  const [a, setA] = useState(1);
  const [mixKey, setMixKey] = useState<'one' | 'two'>('two');
  const [t, setT] = useState(1.2);
  const [playing, setPlaying] = useState(false);
  const [probe, setProbe] = useState(-0.9);

  const mx = MIXES[mixKey];
  const rho0 = useMemo(() => (x: number) => mixDensity(mx, x), [mx]);

  const x0s = useMemo(() => sampleMix(mx, NP, 3), [mx]);
  const pos = useMemo(() => x0s.map((x) => flowForward(flow, a, x, t, 0.06, mx)), [x0s, flow, a, t, mx]);
  const hist = useMemo(() => {
    const w = (2 * XR) / BINS;
    const cnt = new Array<number>(BINS).fill(0);
    for (const p of pos) if (p > -XR && p < XR) cnt[Math.min(BINS - 1, Math.floor((p + XR) / w))]++;
    return cnt.map((n, i) => ({ c: -XR + (i + 0.5) * w, v: n / (NP * w) }));
  }, [pos]);

  const grid = useMemo(() => Array.from({ length: 241 }, (_, i) => -XR + ((2 * XR) / 240) * i), []);
  const rho = useMemo(() => grid.map((x) => densityAt(flow, a, rho0, x, t, mx)), [grid, flow, a, rho0, t, mx]);
  const rho0Pts: Vec2[] = useMemo(() => grid.map((x) => [x, rho0(x)] as Vec2), [grid, rho0]);
  const rhoPts: Vec2[] = useMemo(() => grid.map((x, i) => [x, rho[i]] as Vec2), [grid, rho]);

  // Masa: regla del trapecio para la integral de rho(., t) con nodos que acompañan al flujo (las imágenes de una
  // malla uniforme de [-10, 10]); así la ventana sigue a la densidad aunque el campo la estire o la concentre mucho.
  const mass = useMemo(() => {
    const n = 400;
    const xs: number[] = [];
    const rs: number[] = [];
    for (let i = 0; i <= n; i++) {
      const x = flowForward(flow, a, -10 + (20 * i) / n, t, 0.03, mx);
      xs.push(x);
      rs.push(densityAt(flow, a, rho0, x, t, mx));
    }
    // trapecio con todos los nodos y con uno de cada dos, combinados por extrapolación de Richardson
    let s1 = 0;
    for (let i = 0; i < n; i++) s1 += 0.5 * (rs[i] + rs[i + 1]) * (xs[i + 1] - xs[i]);
    let s2 = 0;
    for (let i = 0; i < n; i += 2) s2 += 0.5 * (rs[i] + rs[i + 2]) * (xs[i + 2] - xs[i]);
    return (4 * s1 - s2) / 3;
  }, [flow, a, rho0, t, mx]);

  const heatErr = useMemo(() => {
    if (flow !== 'heat') return null;
    const ex = mx.map((c) => ({ ...c, s: Math.sqrt(c.s * c.s + 2 * t) }));
    let m = 0;
    for (let i = 0; i < grid.length; i++) m = Math.max(m, Math.abs(rho[i] - mixDensity(ex, grid[i])));
    return m;
  }, [flow, mx, t, grid, rho]);

  const quant = useMemo(() => mixQuantiles(mx, 31), [mx]);
  const trajs = useMemo(
    () =>
      quant.map((x0) => {
        const pts: Vec2[] = [[x0, 0]];
        let x = x0;
        const n = 60;
        const h = TMAX / n;
        for (let i = 0; i < n; i++) {
          x = flowStep(flow, a, x, i * h, h, mx);
          if (Math.abs(x) > 40) break;
          pts.push([x, (i + 1) * h]);
        }
        return pts;
      }),
    [quant, flow, a, mx],
  );

  useAnimationFrame((_, dt) => {
    setT((v) => {
      const n = v + dt * 0.5;
      return n > TMAX ? 0 : n;
    });
  }, playing);

  const xp = clamp(probe, -XR + 0.3, XR - 0.3);
  const hh = 1e-3;
  const tlo = Math.max(0, t - hh);
  const rp = densityAt(flow, a, rho0, xp, t, mx);
  const rt = (densityAt(flow, a, rho0, xp, t + hh, mx) - densityAt(flow, a, rho0, xp, tlo, mx)) / (t + hh - tlo);
  const flux = (x: number) => densityAt(flow, a, rho0, x, t, mx) * vel(flow, a, x, t, mx);
  const fx = (flux(xp + hh) - flux(xp - hh)) / (2 * hh);
  const resid = rt + fx;
  const vp = vel(flow, a, xp, t, mx);
  const dp = dvel(flow, a, xp, t, mx);

  const ymax = Math.max(0.45, 1.18 * Math.max(...rho, ...rho0Pts.map((p) => p[1])));
  const arrowsX = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

  const reset = () => {
    setFlow('sin');
    setA(1);
    setMixKey('two');
    setT(1.2);
    setPlaying(false);
    setProbe(-0.9);
  };

  const sign = dp > 0.02 ? (en ? 'positive' : 'positiva') : dp < -0.02 ? (en ? 'negative' : 'negativa') : (en ? 'zero' : 'nula');
  const heatNote = 'Con $v = -\\partial_x\\log\\rho$ las partículas son deterministas y, aun así, su densidad sigue la ecuación del calor: es el flujo de probabilidad de un modelo de difusión. La divergencia $\\operatorname{div} v = -\\partial_x^2 \\log\\rho$ es positiva donde $\\log\\rho$ es cóncava (en los picos: se vacían) y negativa donde es convexa (en el valle entre picos: las partículas confluyen y se llena).';
  const note =
    flow === 'heat'
      ? heatNote
      : dp > 0.02
      ? `En la sonda $\\operatorname{div} v = ${num(dp, 2)} > 0$: el campo se abre y la densidad de la partícula que pasa por ahí decrece a razón $-\\rho\\operatorname{div} v = ${num(-rp * dp, 3)}$.`
      : dp < -0.02
        ? `En la sonda $\\operatorname{div} v = ${num(dp, 2)} < 0$: el campo se cierra y la densidad de la partícula que pasa por ahí crece a razón $-\\rho\\operatorname{div} v = ${num(-rp * dp, 3)}$.`
        : 'En la sonda $\\operatorname{div} v \\approx 0$: el campo no comprime ni dilata y la densidad se mueve sin cambiar de valor.';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play time and compare the particle histogram with the blue curve. Drag the yellow probe: the continuity equation holds at every point." : "Reproduce el tiempo y compara el histograma de partículas con la curva azul. Arrastra la sonda amarilla: la ecuación de continuidad se cumple en cada punto."}
      controls={
        <>
          <Select label={en ? "Velocity field $v(x, t)$" : "Campo de velocidades $v(x, t)$"} value={flow} options={en ? FLOWS.map((v) => ({ ...v, label: ({ lin: 'Expansion: v = a x', sin: 'Pendulum: v = −a sin x', breath: 'Breathing: v = a x cos 2t', heat: 'Heat flow: v = −∂x log ρ' } as const)[v.value] })) : FLOWS} onChange={setFlow} />
          <Slider label={en ? "Strength $a$" : "Intensidad $a$"} value={a} min={-1.5} max={1.5} step={0.05} onChange={setA} format={(v) => num(v, 2)} color={ROLE.e1} disabled={flow === 'heat'} />
          <Segmented<'one' | 'two'>
            label={en ? "Initial density" : "Densidad inicial"}
            value={mixKey}
            onChange={setMixKey}
            options={[
              { value: 'two', label: en ? 'Two peaks' : 'Dos picos' },
              { value: 'one', label: en ? 'One peak' : 'Un pico' },
            ]}
          />
          <Slider label={en ? "Time $t$" : "Tiempo $t$"} value={t} min={0} max={TMAX} step={0.01} onChange={(v) => { setT(v); setPlaying(false); }} format={(v) => num(v, 2)} color={ROLE.u} />
          <Button variant="primary" onClick={() => setPlaying((p) => !p)}>
            {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Play' : 'Reproducir')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Mass $\\int \\rho\\,\\dd x$ (conserved)' : 'Masa $\\int \\rho\\,\\dd x$ (se conserva)')} value={num(mass, 4)} emphasis />
          <Readout label={(en ? 'Probe: $\\rho(x_0, t)$' : 'Sonda: $\\rho(x_0, t)$')} value={num(rp, 4)} color="var(--viz-4)" />
          <Readout label={(en ? 'Probe: velocity $v$' : 'Sonda: velocidad $v$')} value={num(vp, 3)} />
          <Readout label={(en ? 'Probe: $\\operatorname{div} v$' : 'Sonda: $\\operatorname{div} v$')} value={`${num(dp, 3)} (${sign})`} />
          <Readout label={'$\\partial_t \\rho$'} value={num(rt, 4)} />
          <Readout label={'$\\partial_x(\\rho v)$'} value={num(fx, 4)} />
          <Readout label={'$\\partial_t \\rho + \\partial_x(\\rho v)$'} value={sci(Math.abs(resid), 1)} emphasis />
          {heatErr !== null && <Readout label={(en ? '$\\max\\lvert\\rho - G_t * \\rho_0\\rvert$ (exact heat)' : '$\\max\\lvert\\rho - G_t * \\rho_0\\rvert$ (calor exacto)')} value={sci(heatErr, 1)} />}
          <Callout tone="info">
            <RichText text={en ? (flow === 'heat' ? 'With $v = -\\partial_x\\log\\rho$ the particles are deterministic, yet their density follows the heat equation: this is the probability flow of a diffusion model. Divergence $\\operatorname{div} v = -\\partial_x^2 \\log\\rho$ is positive where $\\log\\rho$ is concave (peaks empty) and negative where it is convex (particles meet and fill the valley between peaks).' : dp > 0.02 ? `At the probe $\\operatorname{div} v = ${num(dp, 2)} > 0$: the field expands and density of the particle passing there decreases at rate $-\\rho\\operatorname{div} v = ${num(-rp * dp, 3)}$.` : dp < -0.02 ? `At the probe $\\operatorname{div} v = ${num(dp, 2)} < 0$: the field contracts and density of the particle passing there increases at rate $-\\rho\\operatorname{div} v = ${num(-rp * dp, 3)}$.` : 'At the probe $\\operatorname{div} v \\approx 0$: the field neither compresses nor expands and density moves without changing value.') : note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-XR, XR]} y={[0, TMAX]} equal={false} height={190} xStep={2} yStep={1} xLabel="x" yLabel="t" margin={{ left: 44, bottom: 34, right: 12, top: 8 }} ariaLabel={en ? "Particle trajectories" : "Trayectorias de las partículas"}>
        {trajs.map((pts, i) => (
          <Curve key={i} points={pts} color={ROLE.u} width={1.3} opacity={0.6} />
        ))}
        <Segment from={[-XR, t]} to={[XR, t]} color="var(--ink)" width={1.4} dashed opacity={0.6} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Plot x={[-XR, XR]} y={[0, ymax]} equal={false} height={210} xStep={2} yStep={0.1} xLabel="x" yLabel={en ? "density" : "densidad"} margin={{ left: 44, bottom: 34, right: 12, top: 8 }} ariaLabel={en ? "Particle density" : "Densidad de las partículas"}>
          <HistBars v={hist} w={(2 * XR) / BINS} />
          <Curve points={rho0Pts} color="var(--ink-3)" width={1.6} dashed />
          <Curve points={rhoPts} color={ROLE.u} width={3} />
          <Segment from={[xp, 0]} to={[xp, rp]} color="var(--viz-4)" width={1.5} dashed />
          <Draggable value={[xp, rp]} onChange={(p) => setProbe(clamp(p[0], -XR + 0.3, XR - 0.3))} color="var(--viz-4)" r={6} name={en ? "Probe x0" : "Sonda x0"} />
        </Plot>
        <Plot x={[-XR, XR]} y={[-1, 1]} equal={false} height={44} grid={false} axes={false} ticks={false} margin={{ left: 44, bottom: 2, right: 12, top: 2 }} ariaLabel={en ? "Velocity field and its divergence" : "Campo de velocidades y su divergencia"}>
          <Band f={(x) => dvel(flow, a, x, t, mx)} y0={-1} y1={1} amp={Math.abs(a)} />
          {arrowsX.map((x) => {
            const v = vel(flow, a, x, t, mx);
            return Math.abs(v) > 0.04 ? <Arrow key={x} from={[x, 0]} to={[x + 0.85 * Math.tanh(v / 1.3), 0]} color="var(--ink)" width={1.7} headSize={6} /> : null;
          })}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'trajectories evenly spaced in mass' : 'trayectorias equiespaciadas en masa', color: ROLE.u, kind: 'line' },
            { label: '$\\rho_0$', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? '$\\rho(\\cdot, t)$ from the continuity equation' : '$\\rho(\\cdot, t)$ de la ecuación de continuidad', color: ROLE.u, kind: 'line' },
            { label: en ? 'histogram of 1800 particles' : 'histograma de 1800 partículas', color: ROLE.w, kind: 'area' },
            { label: en ? 'red: $\\operatorname{div} v > 0$ (expands)' : 'rojo: $\\operatorname{div} v > 0$ (dilata)', color: 'var(--div-pos)', kind: 'area' },
            { label: en ? 'blue: $\\operatorname{div} v < 0$ (compresses)' : 'azul: $\\operatorname{div} v < 0$ (comprime)', color: 'var(--div-neg)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
