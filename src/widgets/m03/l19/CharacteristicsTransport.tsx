import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Draggable,
  Segment,
  Slider,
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
  r2,
  DEFAULT_PROF,
  u0f,
  footLinear,
  charLinear,
  breakTime,
  HopfLax,
  shockPath,
  PlotText,
  clamp,
  type Prof,
} from './lib';

/*
  Interactivo 2 de m03-l19: características y choques.
  Pregunta: ¿por qué el valor de u no cambia a lo largo de unas curvas, y qué ocurre cuando esas curvas se cruzan?
  Arriba, el plano (x, t) con las características; abajo, el perfil u(x, t). Cada punto de la gráfica lleva su valor
  sobre una característica. Para c(x) las curvas no se cruzan jamás (unicidad de la EDO); para Burgers, c = u,
  sí lo hacen, y desde t* la solución clásica es multivaluada. La curva azul de Burgers es la solución de entropía
  (fórmula de Hopf y Lax), con el choque en magenta.
*/

type Eq = 'const' | 'lin' | 'burgers';
const TMAX = 3.5;
const X0 = -5;
const X1 = 8;
const N_CH = 41;

export default function CharacteristicsTransport({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [eq, setEq] = useState<Eq>('const');
  const [c0, setC0] = useState(1);
  const [a, setA] = useState(-0.35);
  const [prof, setProf] = useState<Prof>(DEFAULT_PROF);
  const [t, setT] = useState(1.2);
  const [playing, setPlaying] = useState(false);

  const isB = eq === 'burgers';
  const cEff = eq === 'const' ? c0 : eq === 'lin' ? c0 : 0;
  const aEff = eq === 'lin' ? a : 0;

  const hl = useMemo(() => (isB ? new HopfLax(prof) : null), [isB, prof]);
  const tStar = useMemo(() => (isB ? breakTime(prof) : Infinity), [isB, prof]);
  const shock = useMemo(() => (hl ? shockPath(prof, hl, tStar, TMAX) : []), [hl, prof, tStar]);

  useAnimationFrame((_, dt) => {
    setT((v) => {
      const n = v + dt * 0.45;
      return n > TMAX ? 0 : n;
    });
  }, playing);

  const amp = Math.max(0.3, Math.abs(prof.b1.A), Math.abs(prof.b2.A));
  const starts = useMemo(() => Array.from({ length: N_CH }, (_, i) => -4.5 + (9 * i) / (N_CH - 1)), []);

  const posAt = (x0: number, tt: number) => (isB ? x0 + u0f(prof, x0) * tt : charLinear(x0, tt, cEff, aEff));
  const chars = useMemo(
    () =>
      starts.map((x0) => {
        const u = u0f(prof, x0);
        const pts: Vec2[] = [];
        if (isB) {
          pts.push([x0, 0], [x0 + u * TMAX, TMAX]);
        } else {
          for (let k = 0; k <= 28; k++) {
            const tt = (TMAX * k) / 28;
            const x = charLinear(x0, tt, cEff, aEff);
            if (Math.abs(x) > 40) break;
            pts.push([x, tt]);
          }
        }
        return { x0, u, pts };
      }),
    [starts, prof, isB, cEff, aEff],
  );

  const grid = useMemo(() => Array.from({ length: 261 }, (_, i) => X0 + ((X1 - X0) * i) / 260), []);
  const sol: Vec2[] = useMemo(() => {
    if (isB && hl) return grid.map((x) => [x, hl.at(x, t)] as Vec2);
    return grid.map((x) => [x, u0f(prof, footLinear(x, t, cEff, aEff))] as Vec2);
  }, [grid, isB, hl, prof, t, cEff, aEff]);
  const classical: Vec2[] = useMemo(() => {
    if (!isB) return [];
    const out: Vec2[] = [];
    for (let i = 0; i <= 500; i++) {
      const x0 = -6 + (14 * i) / 500;
      out.push([x0 + u0f(prof, x0) * t, u0f(prof, x0)]);
    }
    return out;
  }, [isB, prof, t]);
  const init: Vec2[] = useMemo(() => grid.map((x) => [x, u0f(prof, x)] as Vec2), [grid, prof]);

  const M0 = (prof.b1.A + prof.b2.A) * prof.w * Math.sqrt(Math.PI);
  const area = eq === 'lin' ? M0 * Math.exp(aEff * t) : M0;
  const umax = Math.max(...sol.map((p) => p[1]));
  const umin = Math.min(...sol.map((p) => p[1]));
  const crossed = isB && t > tStar;
  const yTop = Math.max(1.4, amp * 1.35);
  const yBot = Math.min(-0.25, -amp * 0.6 - 0.1);

  const col = (u: number) => (u < 0 ? ROLE.e3 : ROLE.u);
  const shown = chars.filter((_, i) => i % 2 === 0);

  const reset = () => {
    setEq('const');
    setC0(1);
    setA(-0.35);
    setProf(DEFAULT_PROF);
    setT(1.2);
    setPlaying(false);
  };

  const note = isB
    ? crossed
      ? `Desde $t_* = ${num(tStar, 2)}$ las características se cruzan: la curva discontinua (solución clásica) se pliega y toma tres valores a la vez. La solución de entropía, en azul, salta en el choque.`
      : `Hasta $t_* = ${Number.isFinite(tStar) ? num(tStar, 2) : '\\infty'}$ las rectas no se tocan y la solución clásica es única. Sube $t$ y mira cómo la parte alta, que va detrás y corre más, alcanza a la parte baja que tiene delante.`
    : eq === 'lin'
      ? 'Con $c(x) = c_0 + a x$ las características son curvas que nunca se cruzan (unicidad del problema de valor inicial). El valor sigue constante a lo largo de cada una, pero el pulso se estira o se comprime, y el área $\\int u\\,\\dd x$ cambia en $e^{at}$.'
      : 'Con $c$ constante, el perfil viaja rígido: $u(x, t) = u_0(x - c\\,t)$. Todas las características son rectas paralelas.';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the points in the lower graph to shape the initial profile. Change equation and increase $t$ until something fails." : "Arrastra los puntos de la gráfica inferior para modelar el perfil inicial. Cambia de ecuación y sube $t$ hasta que algo falle."}
      controls={
        <>
          <Segmented<Eq>
            label={en ? "Equation" : "Ecuación"}
            value={eq}
            onChange={setEq}
            options={[
              { value: 'const', label: en ? 'constant $c$' : '$c$ constante' },
              { value: 'lin', label: '$c(x) = c_0 + ax$' },
              { value: 'burgers', label: 'Burgers' },
            ]}
          />
          <Slider label={en ? "Time $t$" : "Tiempo $t$"} value={t} min={0} max={TMAX} step={0.01} onChange={(v) => { setT(v); setPlaying(false); }} format={(v) => num(v, 2)} color={ROLE.u} />
          <Button variant="primary" onClick={() => setPlaying((p) => !p)}>
            {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Play' : 'Reproducir')}
          </Button>
          <Slider label={en ? "Velocity $c_0$" : "Velocidad $c_0$"} value={c0} min={-1.5} max={1.5} step={0.05} onChange={setC0} format={(v) => num(v, 2)} disabled={isB} color={ROLE.e1} />
          <Slider label={en ? "Slope $a$ in $c(x)$" : "Pendiente $a$ en $c(x)$"} value={a} min={-0.8} max={0.8} step={0.01} onChange={setA} format={(v) => num(v, 2)} disabled={eq !== 'lin'} color={ROLE.e2} />
          <Slider label={en ? "Pulse width" : "Anchura de los pulsos"} value={prof.w} min={0.4} max={1.3} step={0.01} onChange={(w) => setProf((p) => ({ ...p, w }))} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Time $t$" : "Tiempo $t$"} value={num(t, 2)} />
          <Readout label={(en ? 'First crossing $t_* = -1/\\min u_0\'$' : 'Primer cruce $t_* = -1/\\min u_0\'$')} value={isB ? (Number.isFinite(tStar) ? num(tStar, 2) : (en ? 'none' : 'no hay')) : (en ? 'does not exist' : 'no existe')} emphasis={isB} />
          <Readout label={(en ? 'Values of $u$: maximum / minimum' : 'Valores de $u$: máximo / mínimo')} value={`${num(umax, 2)} / ${num(umin, 2)}`} />
          <Readout label={(en ? 'Area $\\int u\\,\\dd x$' : 'Área $\\int u\\,\\dd x$')} value={num(area, 3)} />
          <Callout tone={crossed ? 'warn' : 'info'}>
            <RichText text={en ? (isB ? crossed ? `From $t_* = ${num(tStar, 2)}$ the characteristics cross: the dashed curve (classical solution) folds and takes three values at once. The entropy solution, in blue, jumps at the shock.` : `Until $t_* = ${Number.isFinite(tStar) ? num(tStar, 2) : '\\infty'}$ the lines do not touch and the classical solution is unique. Increase $t$ and watch the faster upper part behind catch the lower part in front.` : eq === 'lin' ? 'With $c(x) = c_0 + a x$ the characteristics are curves that never cross (uniqueness of the initial-value problem). The value stays constant along each, but the pulse stretches or compresses and area $\\int u\\,\\dd x$ changes by $e^{at}$.' : 'With constant $c$ the profile travels rigidly: $u(x, t) = u_0(x - c\\,t)$. All characteristics are parallel lines.') : note} />
          </Callout>
        </>
      }
    >
      <Plot x={[X0, X1]} y={[0, TMAX]} equal={false} height={210} xStep={1} yStep={1} xLabel="x" yLabel="t" margin={{ left: 44, bottom: 34, right: 12, top: 10 }} ariaLabel={en ? "Characteristics in the spacetime plane" : "Características en el plano espacio tiempo"}>
        {chars.map((c, i) => {
          const f = clamp(Math.abs(c.u) / amp, 0, 1);
          return <Curve key={i} points={c.pts} color={col(c.u)} width={Math.round((1 + 1.6 * f) * 100) / 100} opacity={Math.round((0.15 + 0.85 * f) * 100) / 100} />;
        })}
        {isB && Number.isFinite(tStar) && tStar < TMAX && <Segment from={[X0, tStar]} to={[X1, tStar]} color="var(--ink-3)" width={1} dashed />}
        {isB && Number.isFinite(tStar) && tStar < TMAX && <PlotText at={[X0, tStar]} anchor="start" offset={[6, -9]}>{'t*'}</PlotText>}
        {isB && shock.map((tr, i) => (tr.length > 1 ? <Curve key={i} points={tr} color={ROLE.w} width={3.2} /> : null))}
        <Segment from={[X0, t]} to={[X1, t]} color="var(--ink)" width={1.4} dashed opacity={0.6} />
        <DotsOnPlane pts={shown.map((c) => [posAt(c.x0, t), t] as Vec2)} colors={shown.map((c) => col(c.u))} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Plot x={[X0, X1]} y={[yBot, yTop]} equal={false} height={210} xStep={1} yStep={0.5} xLabel="x" yLabel="u(x, t)" margin={{ left: 44, bottom: 34, right: 12, top: 10 }} ariaLabel={en ? "Solution profile at time t" : "Perfil de la solución en el instante t"}>
          <Curve points={init} color="var(--ink-3)" width={1.6} dashed />
          {isB && crossed && <Curve points={classical} color={ROLE.v} width={1.8} dashed />}
          <Curve points={sol} color={ROLE.u} width={3} />
          <DotsOnPlane
            pts={shown.map((c) => [posAt(c.x0, t), c.u] as Vec2)}
            colors={shown.map((c) => col(c.u))}
          />
          <Draggable value={[prof.b1.m, prof.b1.A]} onChange={(p) => setProf((q) => ({ ...q, b1: { m: clamp(p[0], -4.2, 4.2), A: clamp(p[1], -0.6, 1.5) } }))} color={ROLE.e1} r={6} name={en ? "Pulse 1" : "Pulso 1"} />
          <Draggable value={[prof.b2.m, prof.b2.A]} onChange={(p) => setProf((q) => ({ ...q, b2: { m: clamp(p[0], -4.2, 4.2), A: clamp(p[1], -0.6, 1.5) } }))} color={ROLE.e2} r={6} name={en ? "Pulse 2" : "Pulso 2"} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'characteristics $x_0 \\mapsto x(t)$ (darker where $|u_0|$ is greater; purple if $u_0 < 0$)' : 'características $x_0 \\mapsto x(t)$ (más oscuras donde $|u_0|$ es mayor; violeta si $u_0 < 0$)', color: ROLE.u, kind: 'line' },
            { label: en ? '$u_0$ (initial profile)' : '$u_0$ (perfil inicial)', color: 'var(--ink-3)', kind: 'dash' },
            { label: '$u(\\cdot, t)$', color: ROLE.u, kind: 'line' },
            { label: en ? 'multivalued classical solution' : 'solución clásica multivaluada', color: ROLE.v, kind: 'dash' },
            { label: en ? 'shock' : 'choque', color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

function DotsOnPlane({ pts, colors }: { pts: Vec2[]; colors: string[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => {
        if (p[0] < X0 - 0.2 || p[0] > X1 + 0.2) return null;
        return <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={3.4} fill={colors[i]} stroke="var(--viz-surface)" strokeWidth={1.2} />;
      })}
    </g>
  );
}
