import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Segment,
  InfiniteLine,
  Polygon,
  Slider,
  Segmented,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  LiveTex,
  Player,
  useStepper,
  useWidth,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { num, tn, px, PlotText } from './lib';
import { oscillatorPresentation } from './oscillator-presentation';

/*
  Interactivo 3 de m03-l16: oscilador amortiguado  x'' + c x' + k x = F cos(ωt)  (masa 1).
  Pregunta: ¿cómo deciden las raíces del polinomio característico λ² + cλ + k lo que hace el sistema?
  Se integra con RK4 (ni la ecuación ni la solución exacta se usan para dibujar x(t)). El lector mueve c y k, y ve a la vez
  la masa con su muelle y su amortiguador, x(t) con su envolvente e^{−ct/2}, el plano de fases (x, x') y las raíces
  en el plano complejo con su lugar geométrico al variar c: dos complejas (subamortiguado), una doble (crítico, en c = 2√k)
  o dos reales (sobreamortiguado). En modo forzado aparece la amplitud estacionaria F/√((k − ω²)² + c²ω²) y la resonancia.
*/

const T = 20;
const NSTEP = 2000;
const FRAMES = 200;
const F0 = 1;

interface Roots {
  kind: 'complex' | 'double' | 'real';
  re1: number;
  im1: number;
  re2: number;
  im2: number;
}

function roots(c: number, k: number): Roots {
  const disc = c * c - 4 * k;
  if (Math.abs(disc) < 1e-9) return { kind: 'double', re1: -c / 2, im1: 0, re2: -c / 2, im2: 0 };
  if (disc < 0) {
    const w = Math.sqrt(-disc) / 2;
    return { kind: 'complex', re1: -c / 2, im1: w, re2: -c / 2, im2: -w };
  }
  const s = Math.sqrt(disc);
  const q = -(c + s) / 2; // raíz de mayor módulo sin cancelación (c ≥ 0)
  const r1 = q;
  const r2 = Math.abs(q) > 1e-300 ? k / q : -c / 2 + s / 2;
  return { kind: 'real', re1: Math.max(r1, r2), im1: 0, re2: Math.min(r1, r2), im2: 0 };
}

export default function DampedOscillator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [c, setC] = useState(0.8);
  const [k, setK] = useState(4);
  const [x0, setX0] = useState(1);
  const [v0, setV0] = useState(0);
  const [mode, setMode] = useState<'free' | 'forced'>('free');
  const [omega, setOmega] = useState(1.5);
  const stepper = useStepper(FRAMES + 1, { interval: 45, startAtEnd: true });
  const [stripRef, stripW] = useWidth<HTMLDivElement>(560, 220);
  const forced = mode === 'forced';

  const sim = useMemo(() => {
    const dt = T / NSTEP;
    const xs: number[] = [x0];
    const vs: number[] = [v0];
    // sistema [x, v]: x' = v, v' = −c v − k x + F cos(ω t)
    let x = x0;
    let v = v0;
    for (let i = 0; i < NSTEP; i++) {
      const t = i * dt;
      // RK4 para el sistema de dos ecuaciones escrito a mano
      const f = (tt: number, xx: number, vv: number): [number, number] => [vv, -c * vv - k * xx + (forced ? F0 * Math.cos(omega * tt) : 0)];
      const [a1, b1] = f(t, x, v);
      const [a2, b2] = f(t + dt / 2, x + (dt / 2) * a1, v + (dt / 2) * b1);
      const [a3, b3] = f(t + dt / 2, x + (dt / 2) * a2, v + (dt / 2) * b2);
      const [a4, b4] = f(t + dt, x + dt * a3, v + dt * b3);
      x += (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      v += (dt / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
      xs.push(x);
      vs.push(v);
    }
    return { xs, vs };
  }, [c, k, x0, v0, forced, omega]);

  const r = roots(c, k);
  const disc = c * c - 4 * k;
  const zeta = c / (2 * Math.sqrt(k));
  const decay = -Math.max(r.re1, r.re2);
  const wd = r.kind === 'complex' ? r.im1 : 0;
  const response = oscillatorPresentation(c, k, omega, F0);

  const frame = Math.min(FRAMES, stepper.step);
  const idx = (frame * NSTEP) / FRAMES;
  const xNow = sim.xs[idx];
  const vNow = sim.vs[idx];

  const xMaxAbs = Math.max(0.5, ...sim.xs.map(Math.abs));
  const vMaxAbs = Math.max(0.5, ...sim.vs.map(Math.abs));
  const ym = Math.ceil(xMaxAbs * 11) / 10;
  const vm = Math.ceil(vMaxAbs * 11) / 10;

  const timePts: Vec2[] = [];
  for (let i = 0; i <= NSTEP; i += 5) timePts.push([(T * i) / NSTEP, sim.xs[i]]);
  const phaseAll: Vec2[] = [];
  const phaseNow: Vec2[] = [];
  for (let i = 0; i <= NSTEP; i += 5) {
    phaseAll.push([sim.xs[i], sim.vs[i]]);
    if (i <= idx) phaseNow.push([sim.xs[i], sim.vs[i]]);
  }
  phaseNow.push([xNow, vNow]);

  // envolvente de la solución libre subamortiguada
  const amp = r.kind === 'complex' ? Math.hypot(x0, (v0 + (c / 2) * x0) / wd) : 0;
  const env: Vec2[] = [];
  const envN: Vec2[] = [];
  if (!forced && r.kind === 'complex' && c > 0.02) {
    for (let i = 0; i <= 100; i++) {
      const t = (T * i) / 100;
      env.push([t, amp * Math.exp((-c / 2) * t)]);
      envN.push([t, -amp * Math.exp((-c / 2) * t)]);
    }
  }

  // lugar geométrico de las raíces al variar c (k fija)
  const locus = useMemo(() => {
    const a: Vec2[] = [];
    const b: Vec2[] = [];
    for (let i = 0; i <= 120; i++) {
      const cc = (6 * i) / 120;
      const rr = roots(cc, k);
      a.push([rr.re1, rr.im1]);
      b.push([rr.re2, rr.im2]);
    }
    return { a, b };
  }, [k]);

  const regime = c === 0 ? (en ? 'undamped' : 'sin amortiguamiento') : r.kind === 'complex' ? (en ? 'underdamped' : 'subamortiguado') : r.kind === 'double' ? (en ? 'critical' : 'crítico') : (en ? 'overdamped' : 'sobreamortiguado');
  const tone = r.kind === 'complex' ? ('info' as const) : r.kind === 'double' ? ('good' as const) : ('warn' as const);
  const rootTex =
    r.kind === 'complex'
      ? `\\lambda = ${tn(r.re1, 2)} \\pm ${tn(r.im1, 2)}\\,i`
      : r.kind === 'double'
        ? `\\lambda = ${tn(r.re1, 2)}\\ \\text{(doble)}`
        : `\\lambda_1 = ${tn(r.re1, 2)},\\ \\lambda_2 = ${tn(r.re2, 2)}`;
  const note =
    c === 0
      ? '**Sin amortiguamiento**: la parte libre oscila con amplitud constante. En modo forzado no hay atracción a un régimen estacionario.'
      : r.kind === 'complex'
      ? '**Raíces complejas conjugadas**: la parte libre oscila con frecuencia $\\omega_d = \\sqrt{k - c^2/4}$ y su envolvente decae como $e^{-ct/2}$.'
      : r.kind === 'double'
        ? '**Raíz doble** ($c = 2\\sqrt{k}$): $x = (A + Bt)e^{\\lambda t}$. Es la caída más rápida sin oscilar.'
        : '**Dos raíces reales negativas**: no oscila (cruza el cero a lo sumo una vez) y la raíz lenta $\\lambda_1$ domina; aumentar $c$ la hace más lenta.';

  // pantalla de la masa
  const sw = Math.max(220, stripW);
  const wall = 14;
  const base = sw * 0.5;
  const scale = (sw * 0.3) / ym;
  const massC = base + xNow * scale;
  const massL = massC - 20;
  const springPts: string[] = [];
  const turns = 12;
  const sx0 = wall;
  const sx1 = massL;
  for (let i = 0; i <= turns; i++) {
    const xx = sx0 + ((sx1 - sx0) * i) / turns;
    const yy = i === 0 || i === turns ? 20 : 20 + (i % 2 === 0 ? -7 : 7);
    springPts.push(`${px(xx)},${yy}`);
  }
  const piston = Math.max(24, Math.min(52, massL - 22));

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setC(0.8);
        setK(4);
        setX0(1);
        setV0(0);
        setMode('free');
        setOmega(1.5);
        stepper.setPlaying(false);
        stepper.setStep(FRAMES);
      }}
      hint={en ? "Move $c$ and watch the roots reach the real axis. “Critical” sets $c = 2\\sqrt{k}$ where the roots merge. In forced mode, look for resonance." : "Mueve $c$ y mira las raíces llegar al eje real. Con «Crítico» llegas a $c = 2\\sqrt{k}$ y las raíces se funden. En modo forzado, busca la resonancia."}
      controls={
        <>
          <Slider label={en ? "Damping $c$" : "Amortiguamiento $c$"} value={c} min={0} max={6} step={0.02} onChange={setC} format={(v) => num(v, 2)} color={ROLE.e1} />
          <Slider label={en ? "Stiffness $k$" : "Rigidez $k$"} value={k} min={0.5} max={9} step={0.1} onChange={setK} format={(v) => num(v, 1)} color={ROLE.u} />
          <Button onClick={() => setC(2 * Math.sqrt(k))}>{en ? 'Critical: c = 2√k' : 'Crítico: c = 2√k'}</Button>
          <Slider label={en ? "Initial position $x(0)$" : "Posición inicial $x(0)$"} value={x0} min={-1.5} max={1.5} step={0.05} onChange={setX0} format={(v) => num(v, 2)} />
          <Slider label={en ? "Initial velocity $x'(0)$" : "Velocidad inicial $x'(0)$"} value={v0} min={-3} max={3} step={0.1} onChange={setV0} format={(v) => num(v, 1)} />
          <Segmented
            label={en ? "External force" : "Fuerza externa"}
            value={mode}
            options={[
              { value: 'free' as const, label: en ? 'free' : 'libre' },
              { value: 'forced' as const, label: en ? 'forced' : 'forzado' },
            ]}
            onChange={setMode}
          />
          {forced && <Slider label={en ? "Frequency $\\omega$ of $F\\cos\\omega t$" : "Frecuencia $\\omega$ de $F\\cos\\omega t$"} value={omega} min={0.2} max={4} step={0.02} onChange={setOmega} format={(v) => num(v, 2)} color={ROLE.e2} />}
          <Player locale={locale} stepper={stepper} label={(s) => `t = ${num((T * s) / FRAMES, 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Regime" : "Régimen"} value={regime} emphasis />
          <Readout label={en ? "Discriminant $c^2 - 4k$" : "Discriminante $c^2 - 4k$"} value={num(disc, 2)} />
          <LiveTex tex={rootTex} />
          <Readout label={en ? "Damping ratio $\\zeta = c/(2\\sqrt{k})$" : "Razón de amortiguamiento $\\zeta = c/(2\\sqrt{k})$"} value={num(zeta, 2)} />
          <Readout label={en ? "Decay rate $-\\max\\operatorname{Re}\\lambda$" : "Tasa de decaimiento $-\\max\\operatorname{Re}\\lambda$"} value={num(decay, 3)} />
          {r.kind === 'complex' && <Readout label={en ? "Frequency $\\omega_d$" : "Frecuencia $\\omega_d$"} value={num(wd, 3)} />}
          {forced && response.kind === 'damped' && <Readout label={en ? "Steady-state amplitude $A(\\omega)$" : "Amplitud estacionaria $A(\\omega)$"} value={num(response.amplitude, 3)} />}
          {forced && response.kind === 'undamped-off-resonance' && <Readout label={en ? "Particular-solution amplitude" : "Amplitud de una solución particular"} value={num(response.amplitude, 3)} />}
          {forced && response.kind === 'undamped-resonance' && <Readout label={en ? "Undamped resonance" : "Resonancia sin amortiguamiento"} value={en ? 'unbounded growth' : 'crecimiento no acotado'} />}
          {forced && response.kind === 'damped' && <Readout label={en ? "Resonance at $\\omega_r$" : "Resonancia en $\\omega_r$"} value={response.resonanceFrequency === null ? (en ? 'no peak' : 'no hay pico') : `${num(response.resonanceFrequency, 2)}, ${en ? 'peak' : 'pico'} ${num(response.peakAmplitude!, 2)}`} />}
          {forced && c === 0 && <Readout label={en ? "Natural frequency $\\sqrt{k}$" : "Frecuencia natural $\\sqrt{k}$"} value={num(response.resonanceFrequency!, 2)} />}
          <Callout tone={tone}>
            <RichText text={en ? (c === 0 ? '**Undamped**: the free component oscillates with constant amplitude. In forced mode there is no attraction to a steady state.' : r.kind === 'complex' ? '**Complex conjugate roots**: the free component oscillates with frequency $\\omega_d = \\sqrt{k - c^2/4}$ and its envelope decays as $e^{-ct/2}$.' : r.kind === 'double' ? '**Double root** ($c = 2\\sqrt{k}$): $x = (A + Bt)e^{\\lambda t}$. This is the fastest decay without oscillation.' : '**Two negative real roots**: no oscillation (at most one zero crossing), and the slow root $\\lambda_1$ dominates; increasing $c$ makes it slower.') : note} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        <div ref={stripRef} style={{ minWidth: 0 }}>
          <svg width={sw} height={64} viewBox={`0 0 ${sw} 64`} role="img" aria-label={en ? "Mass attached to a spring and damper" : "Masa unida a un muelle y a un amortiguador"} style={{ display: 'block', maxWidth: '100%' }}>
            <line x1={wall} y1={6} x2={wall} y2={58} stroke="var(--ink-2)" strokeWidth={3} strokeLinecap="round" />
            <polyline points={springPts.join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeLinejoin="round" />
            <rect x={wall} y={40} width={44} height={12} rx={2} fill="none" stroke={ROLE.e1} strokeWidth={1.8} />
            <line x1={piston} y1={42} x2={piston} y2={50} stroke={ROLE.e1} strokeWidth={3} />
            <line x1={piston} y1={46} x2={px(massL)} y2={46} stroke={ROLE.e1} strokeWidth={1.8} />
            <line x1={px(base)} y1={4} x2={px(base)} y2={60} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
            <rect x={px(massL)} y={8} width={40} height={48} rx={5} fill={ROLE.u} opacity={0.92} />
            <text x={px(massC)} y={36} textAnchor="middle" style={{ fill: 'var(--viz-surface)', fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 700 }}>
              m = 1
            </text>
          </svg>
        </div>
        <Plot x={[0, T]} y={[-ym, ym]} equal={false} aspect={narrow ? 0.62 : 0.36} grid={false} xLabel="t" yLabel="x" margin={{ left: 32, bottom: 26, top: 8, right: 12 }} ariaLabel={en ? "Position versus time" : "Posición en función del tiempo"}>
          {env.length > 0 && <Curve points={env} color="var(--ink-3)" width={1.5} dashed />}
          {envN.length > 0 && <Curve points={envN} color="var(--ink-3)" width={1.5} dashed />}
          {forced && response.kind === 'damped' && <InfiniteLine point={[0, response.amplitude]} direction={[1, 0]} color={ROLE.e2} width={1.5} dashed />}
          {forced && response.kind === 'damped' && <InfiniteLine point={[0, -response.amplitude]} direction={[1, 0]} color={ROLE.e2} width={1.5} dashed />}
          <Curve points={timePts} color={ROLE.u} width={2.6} />
          <Segment from={[(T * frame) / FRAMES, -ym]} to={[(T * frame) / FRAMES, ym]} color="var(--ink-3)" width={1} />
          <PointMark at={[(T * frame) / FRAMES, xNow]} color={ROLE.w} r={5.5} />
        </Plot>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <Plot x={[-ym, ym]} y={[-vm, vm]} equal={false} aspect={narrow ? 0.8 : 0.9} grid={false} xLabel="x" yLabel="x'" margin={{ left: 32, bottom: 26, top: 8, right: 12 }} ariaLabel={en ? "Phase plane" : "Plano de fases"}>
              <Curve points={phaseAll} color={ROLE.u} width={1.4} opacity={0.3} />
              <Curve points={phaseNow} color={ROLE.u} width={2.6} />
              <PointMark at={[xNow, vNow]} color={ROLE.w} r={5.5} />
              <PointMark at={[0, 0]} color="var(--ink-2)" r={3.5} />
            </Plot>
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', lineHeight: 1.4 }}>
              <RichText
                text={
                  forced
                    ? c === 0 ? (en ? "Phase plane $(x, x')$: without damping there is no attraction to a steady-state ellipse; at resonance the response grows without bound." : "Plano de fases $(x, x')$: sin amortiguamiento no hay atracción a una elipse estacionaria; en resonancia la respuesta crece sin cota.") : en ? "Phase plane $(x, x')$: with forcing and $c > 0$, the trajectory approaches the steady-state ellipse, not the origin." : "Plano de fases $(x, x')$: con la fuerza y $c > 0$, la trayectoria se aproxima a la elipse del régimen estacionario, no al origen."
                    : c === 0 ? (en ? "Phase plane $(x, x')$: a closed orbit, or equilibrium for zero initial state, without decay." : "Plano de fases $(x, x')$: órbita cerrada, o equilibrio con estado inicial nulo, sin decaimiento.") : en ? "Phase plane $(x, x')$: a spiral toward the origin for complex roots, approach without rotations for real roots." : "Plano de fases $(x, x')$: espiral hacia el origen si hay raíces complejas, entrada sin giros si son reales."
                }
              />
            </p>
          </div>
          <div style={{ minWidth: 0 }}>
            <Plot x={[-6.4, 1]} y={[-3.7, 3.7]} equal={false} aspect={narrow ? 0.8 : 0.9} grid={false} xLabel="Re λ" yLabel="Im λ" margin={{ left: 32, bottom: 26, top: 8, right: 12 }} ariaLabel={en ? "Characteristic polynomial roots in the complex plane" : "Raíces del polinomio característico en el plano complejo"}>
              <Polygon
                points={[
                  [-6.4, -3.7],
                  [0, -3.7],
                  [0, 3.7],
                  [-6.4, 3.7],
                ]}
                fill={ROLE.e2}
                fillOpacity={0.07}
              />
              <Curve points={locus.a} color="var(--ink-3)" width={1.4} dashed />
              <Curve points={locus.b} color="var(--ink-3)" width={1.4} dashed />
              <PointMark at={[-Math.sqrt(k), 0]} color="var(--ink-2)" r={5} hollow />
              <PointMark at={[r.re1, r.im1]} color={ROLE.w} r={6} />
              {(r.kind !== 'double') && <PointMark at={[r.re2, r.im2]} color={ROLE.w} r={6} />}
              <PlotText at={[-Math.sqrt(k), 0]} anchor="middle" offset={[0, -14]} style={{ fontSize: 11 }}>
                c = 2√k
              </PlotText>
              <PlotText at={[-6.3, 3.3]} anchor="start" style={{ fontSize: 11 }}>
                {en ? 'stable half-plane' : 'semiplano estable'}
              </PlotText>
            </Plot>
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', lineHeight: 1.4 }}>
              <RichText text={en ? "Roots of $\\lambda^2 + c\\lambda + k$. The dashed curve traces them as $c$ varies with fixed $k$; the circle marks the critical point." : "Raíces de $\\lambda^2 + c\\lambda + k$. La curva discontinua es su recorrido al variar $c$ con $k$ fija; el círculo, el punto crítico."} />
            </p>
          </div>
        </div>
        <Legend
          items={[
            { label: '$x(t)$ (RK4)', color: ROLE.u, kind: 'line' },
            { label: en ? 'current time' : 'instante actual', color: ROLE.w, kind: 'dot' },
            ...(env.length ? [{ label: en ? 'envelope $\\pm A e^{-ct/2}$' : 'envolvente $\\pm A e^{-ct/2}$', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
            ...(forced && c > 0 ? [{ label: en ? 'steady-state amplitude $\\pm A(\\omega)$' : 'amplitud estacionaria $\\pm A(\\omega)$', color: ROLE.e2, kind: 'dash' as const }] : []),
            { label: en ? 'damper' : 'amortiguador', color: ROLE.e1, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
