import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  InfiniteLine,
  Segment,
  Curve,
  PointMark,
  Label,
  Slider,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  Toggle,
  ControlGroup,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { useMounted, useElementWidth, eigSym2, tx, circlePts } from './lib';

/*
  Rayleigh sobre el círculo.
  Pregunta: ¿dónde alcanza R(x) = xᵀAx / xᵀx su máximo y su mínimo, y cuánto valen?
  El lector recorre el círculo unidad con x. Se dibujan Ax, su parte radial R(x)·x y su parte tangencial
  Ax − R(x)x (proporcional al gradiente de R sobre la esfera), el gráfico polar {R(θ)·x(θ)} y la curva R(θ).
  La parte tangencial se anula exactamente en las rectas propias, donde R vale λ₁ (máximo) o λ₂ (mínimo).
*/

const DEF = { a: 1.5, b: 1.2, c: -0.5, t: 0.25 };

/**
 * Interactivo de m02-l12: el cociente de Rayleigh como media ponderada de los autovalores, sus extremos en los
 * autovectores y el residuo Ax − R(x)x que hace de gradiente.
 */
export default function RayleighCirculo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(DEF.a);
  const [b, setB] = useState(DEF.b);
  const [c, setC] = useState(DEF.c);
  const [t, setT] = useState(DEF.t);
  const [polar, setPolar] = useState(true);
  const [ref, w] = useElementWidth<HTMLDivElement>(560);
  const narrow = w < 470;

  const e = eigSym2(a, b, c);
  const R = (th: number) => {
    const u = Math.cos(th);
    const v = Math.sin(th);
    return a * u * u + 2 * b * u * v + c * v * v;
  };
  const x: Vec2 = [Math.cos(t), Math.sin(t)];
  const Ax: Vec2 = [a * x[0] + b * x[1], b * x[0] + c * x[1]];
  const Rx = R(t);
  const radial: Vec2 = [Rx * x[0], Rx * x[1]];
  const resid: Vec2 = [Ax[0] - radial[0], Ax[1] - radial[1]];
  const nres = Math.hypot(resid[0], resid[1]);
  const w1 = (e.q1[0] * x[0] + e.q1[1] * x[1]) ** 2;
  const w2 = 1 - w1;
  const ext = Math.max(1.7, 1.15 * Math.max(Math.abs(e.l1), Math.abs(e.l2)));

  // gráfico polar {R(θ) x(θ)}: tramos positivos y negativos por separado (NaN corta el trazo)
  const polarPts = useMemo(() => {
    const pos: Vec2[] = [];
    const neg: Vec2[] = [];
    const N = 360;
    for (let i = 0; i <= N; i++) {
      const th = (2 * Math.PI * i) / N;
      const r = a * Math.cos(th) ** 2 + 2 * b * Math.cos(th) * Math.sin(th) + c * Math.sin(th) ** 2;
      const p: Vec2 = [r * Math.cos(th), r * Math.sin(th)];
      pos.push(r >= 0 ? p : [NaN, NaN]);
      neg.push(r < 0 ? p : [NaN, NaN]);
    }
    return { pos, neg };
  }, [a, b, c]);

  // curva R(θ) para θ en [0°, 180°]
  const curve = useMemo(() => Array.from({ length: 181 }, (_, i) => [i, R((i * Math.PI) / 180)] as Vec2), [a, b, c]); // eslint-disable-line react-hooks/exhaustive-deps
  const deg1 = (((e.phi * 180) / Math.PI) % 180 + 180) % 180;
  const deg2 = (deg1 + 90) % 180;
  const tdeg = (((t * 180) / Math.PI) % 180 + 180) % 180;
  const ylo = Math.min(e.l2, 0) - 0.35;
  const yhi = Math.max(e.l1, 0) + 0.45;
  const atEig = nres < 0.03;
  const which = atEig ? (w1 > 0.5 ? 1 : 2) : 0;

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag $\\vb{x}$ around the circle. The violet arrow is the part of $\\mat{A}\\vb{x}$ that does not point in the direction of $\\vb{x}$: it vanishes at the eigenvectors." : "Arrastra $\\vb{x}$ por el círculo. La flecha violeta es la parte de $\\mat{A}\\vb{x}$ que no apunta en la dirección de $\\vb{x}$: se anula justo en los autovectores."}
      onReset={() => {
        setA(DEF.a);
        setB(DEF.b);
        setC(DEF.c);
        setT(DEF.t);
        setPolar(true);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Entries of the symmetric matrix" : "Entradas de la matriz simétrica"}>
            <Slider label="$a$" value={a} min={-2} max={2.5} step={0.05} onChange={setA} />
            <Slider label="$b$" value={b} min={-2} max={2} step={0.05} onChange={setB} />
            <Slider label="$c$" value={c} min={-2} max={2.5} step={0.05} onChange={setC} />
          </ControlGroup>
          <Slider label={en ? "Angle of $\\vb{x}$" : "Ángulo de $\\vb{x}$"} value={tdeg} min={0} max={179.5} step={0.5} onChange={(v) => setT((v * Math.PI) / 180)} format={(v) => `${v.toFixed(1)}°`} color="var(--viz-5)" />
          <Toggle label={en ? "Polar plot of $R$" : "Gráfico polar de $R$"} checked={polar} onChange={setPolar} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`R(\\vb{x}) = ${tx(e.l1)}\\cdot \\underbrace{${tx(w1, 3)}}_{(\\vb{q}_1\\T\\vb{x})^2} ${e.l2 < 0 ? '-' : '+'} ${tx(Math.abs(e.l2))}\\cdot \\underbrace{${tx(w2, 3)}}_{(\\vb{q}_2\\T\\vb{x})^2}`} />
          <Readout label="$R(\vb{x}) = \vb{x}\T\mat{A}\vb{x}$" value={fmt(Rx, 3)} color="var(--ink-2)" emphasis />
          <Readout label="$\lambda_1 = \max R$" value={fmt(e.l1, 3)} color="var(--viz-2)" />
          <Readout label="$\lambda_2 = \min R$" value={fmt(e.l2, 3)} color="var(--viz-3)" />
          <Readout label="$\norm{\mat{A}\vb{x} - R(\vb{x})\vb{x}}$" value={fmt(nres, 3)} color="var(--viz-7)" />
          {atEig ? (
            <Callout tone="good">
              <RichText text={(en ? `$\\vb{x}$ is an eigenvector: $\\mat{A}\\vb{x} = R(\\vb{x})\\,\\vb{x}$ and $R = \\lambda_${which}$, the ${which === 1 ? 'maximum' : 'minimum'}.` : `$\\vb{x}$ es autovector: $\\mat{A}\\vb{x} = R(\\vb{x})\\,\\vb{x}$ y $R = \\lambda_${which}$, el ${which === 1 ? 'máximo' : 'mínimo'}.`)} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "$R(\\vb{x})$ is an average of $\\lambda_1$ and $\\lambda_2$ with weights summing to 1: it never leaves $[\\lambda_2, \\lambda_1]$." : "$R(\\vb{x})$ es una media de $\\lambda_1$ y $\\lambda_2$ con pesos que suman 1: nunca sale de $[\\lambda_2, \\lambda_1]$."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend
            items={[
              { label: '$\\mat{A}\\vb{x}$', color: 'var(--viz-5)', kind: 'arrow' },
              { label: (en ? 'radial part $R(\\vb{x})\\,\\vb{x}$' : 'parte radial $R(\\vb{x})\\,\\vb{x}$'), color: 'var(--ink-2)', kind: 'arrow' },
              { label: '$\\mat{A}\\vb{x} - R(\\vb{x})\\vb{x}$', color: 'var(--viz-7)', kind: 'arrow' },
              ...(polar
                ? [
                    { label: 'polar $R > 0$', color: 'var(--div-pos)', kind: 'line' as const },
                    { label: 'polar $R < 0$', color: 'var(--div-neg)', kind: 'line' as const },
                  ]
                : []),
            ]}
          />
        </div>
        <Plot x={[-ext, ext]} y={[-ext, ext]} height={narrow ? 320 : 380} grid="major" ticks={!narrow} ariaLabel={en ? "Unit circle, vector x, Ax, and polar plot of the Rayleigh quotient" : "Círculo unidad, vector x, Ax y gráfico polar del cociente de Rayleigh"}>
          <Curve points={circlePts(1, 160)} color="var(--ink-3)" width={1.2} dashed />
          <InfiniteLine point={[0, 0]} direction={e.q1} color="var(--viz-2)" width={1.6} dashed />
          <InfiniteLine point={[0, 0]} direction={e.q2} color="var(--viz-3)" width={1.6} dashed />
          {polar && <Curve points={polarPts.pos} color="var(--div-pos)" width={2} opacity={0.85} />}
          {polar && <Curve points={polarPts.neg} color="var(--div-neg)" width={2} opacity={0.85} />}
          {polar && <PointMark at={radial} r={4.5} color="var(--ink-2)" />}
          <Segment from={[0, 0]} to={x} color="var(--ink-3)" width={1} />
          {Math.abs(Rx) > 0.04 && <Arrow to={radial} color="var(--ink-2)" width={2.2} headSize={8} />}
          {nres > 0.04 && <Arrow from={radial} to={Ax} color="var(--viz-7)" width={2.2} headSize={8} />}
          <Arrow to={Ax} color="var(--viz-5)" width={2.6} label="\mat{A}\vb{x}" labelOffset={[8, -18]} />
          <Draggable
            value={x}
            onChange={(p) => setT(Math.atan2(p[1], p[0]))}
            constrain={(p) => {
              const n = Math.hypot(p[0], p[1]) || 1;
              return [p[0] / n, p[1] / n];
            }}
            color="var(--ink)"
            r={6}
            label="\vb{x}"
            labelOffset={[10, 8]}
            name={en ? "unit vector x" : "vector unitario x"}
          />
        </Plot>
        <div style={{ marginTop: 8, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center' }}>
          <RichText text={en ? "$R$ over half a turn ($R(-\\vb{x}) = R(\\vb{x})$, so $0°$ to $180°$ is enough):" : "$R$ a lo largo de media vuelta ($R(-\\vb{x}) = R(\\vb{x})$, así que basta con $0°$ a $180°$):"} />
        </div>
        <Plot
          x={[0, 180]}
          y={[ylo, yhi]}
          equal={false}
          height={narrow ? 170 : 190}
          xStep={45}
          yStep={yhi - ylo > 4 ? 1 : 0.5}
          grid="major"
          margin={{ left: 34, bottom: 22, right: 10, top: 8 }}
          ariaLabel={en ? "Rayleigh quotient as a function of angle" : "Cociente de Rayleigh en función del ángulo"}
        >
          <Segment from={[0, e.l1]} to={[180, e.l1]} color="var(--viz-2)" width={1.4} dashed />
          <Segment from={[0, e.l2]} to={[180, e.l2]} color="var(--viz-3)" width={1.4} dashed />
          <Segment from={[deg1, ylo]} to={[deg1, yhi]} color="var(--viz-2)" width={1} opacity={0.5} />
          <Segment from={[deg2, ylo]} to={[deg2, yhi]} color="var(--viz-3)" width={1} opacity={0.5} />
          <Curve points={curve} color="var(--ink-2)" width={2.2} />
          <PointMark at={[tdeg, Rx]} r={5} color="var(--ink-2)" />
          <Label at={[180, e.l1]} tex="\lambda_1" offset={[-22, -18]} size={12} />
          <Label at={[180, e.l2]} tex="\lambda_2" offset={[-22, 4]} size={12} />
        </Plot>
      </div>
    </Widget>
  );
}
